import {describe,it,expect} from "vitest";
import fixture from "../../fixtures/account.json";
import {crimeScope,crimePage,summarizeCrime,sanitizeCrimeEvidence,recentCrimeEvidence} from "../api/crime-evidence";
import {utcStart,activityPage,selectLogTypes,summarizeActivity} from "../api/activity";
import {meritAllocation,meritCost} from "../api/merit-allocation";
import {nativeBadgeModel} from "../api/native-badges";
import {normalizeSettings} from "../api/account-settings";
import {normalizeProfile,DEFAULT_PROFILE,exportProfile,importProfile} from "../api/goal-profile";
import {deriveActionQueue} from "../api/action-queue";
import {deriveJumpGuide,type JumpGuide} from "../api/jump-guide";
import {observedFlight} from "../api/travel-planning";
import {redact} from "../api/request-governor";
import type {Sections} from "../api/account-sync";
const F=fixture.responses as Record<string,any>,now=fixture.fixtureTimestamp*1000,start=utcStart(now);
const ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const types=[{id:9010,title:"Crime success"},{id:9015,title:"Crime success money gain (new)"},{id:9020,title:"Crime success item gain (new)"},{id:9030,title:"Crime success money paid"},{id:9150,title:"Crime fail (new)"},{id:9155,title:"Crime critical fail jail"},{id:9158,title:"Crime critical fail injury"},{id:9999,title:"Private unrelated"}];
const log=(id:number,sourceId:string,data:Record<string,unknown>={})=>({id:sourceId,timestamp:start/1000+90,details:{id,title:types.find(t=>t.id===id)?.title,category:"Crimes"},data:{crime_action:"burying a broken appliance",outcome:14520,nerve:8,unique:"",...data}});
const payload=(events:unknown[])=>({log:events,_metadata:{links:{prev:null,next:null}}});
describe("bounded crime evidence",()=>{
 it("requires exact known title/ID pairs and custom permission scope",()=>{
  expect(crimeScope({logtypes:types},F["key/info"])).toMatchObject({permitted:7,expected:7});
  const k=structuredClone(F["key/info"]);k.info.access.log={custom_permissions:true,available:[{log_ids:[9015,9150,9999]}]};
  expect(crimeScope({logtypes:types},k).types.map(t=>t.id)).toEqual([9015,9150]);
  expect(crimeScope({logtypes:types},{}).permitted).toBe(0);
  expect(crimeScope({logtypes:[{id:9015,title:"Wrong"}]},F["key/info"]).permitted).toBe(0);
 });
 it("counts observed attempts, outcomes, explicit cash and same-row nerve without assuming missing values",()=>{
  const scope=crimeScope({logtypes:types},F["key/info"]);
  const r=crimePage(payload([log(9015,"a",{money_gained:3500,secret:"NOT_STORED"}),log(9150,"b",{nerve:6}),log(9155,"c",{nerve:14,money_lost:100}),log(9020,"d",{nerve:undefined,items_gained:{123:10},crime_action:"burgling a funeral parlor"}),log(9015,"a",{money_gained:3500})]),scope.types,start/1000,now/1000);
  const d=summarizeCrime(r.events,start,now,true,scope.permitted,scope.expected,r.invalid,1);
  expect(d.rows[0]).toMatchObject({attempts:4,success:2,failure:1,critical:1,nerve:28,nerveSamples:3,directCash:3400,cashSamples:2,cashNerve:22,cashForNerve:3400,cashNerveSamples:2});
  expect(d.rows.find(x=>x.group==="Burglary")).toMatchObject({attempts:1,nerveSamples:0,cashSamples:0});
  expect(JSON.stringify(d)).not.toMatch(/NOT_STORED|broken appliance|funeral parlor|14520|sourceId|items_gained/);
  expect(sanitizeCrimeEvidence(d)).toEqual(d);
 });
 it("marks malformed or unrelated records partial, never silently complete",()=>{
  const scope=crimeScope({logtypes:types},F["key/info"]);
  const r=crimePage(payload([log(9015,"a",{outcome:null}),log(9999,"b"),{...log(9150,"c"),details:{id:9150,title:"Crime fail (new)",category:"Other"}}]),scope.types,start/1000,now/1000);
  expect(r.invalid).toBe(3);expect(r.events).toEqual([]);
  expect(summarizeCrime(r.events,start,now,true,7,7,r.invalid,1).complete).toBe(false);
 });
 it("only includes actually observed previous UTC days in rolling sample",()=>{
  const scope=crimeScope({logtypes:types},F["key/info"]),p=crimePage(payload([log(9015,"a",{money_gained:3500})]),scope.types,start/1000,now/1000);
  const old=start-86400000,d=summarizeCrime(p.events,old,old+86399000,true,7,7,0,1);
  expect(recentCrimeEvidence([d,d],now)).toMatchObject({observedDays:1,days:7,allPermitted:false,rows:[{group:"All recognized",attempts:1},{group:"Disposal",attempts:1}]});
 });
});
describe("merit scenarios and preferences",()=>{
 const extra:Sections={merits:ok({merits:{available:7,used:55,upgrades:[{id:1,level:10}]}}),meritCatalogue:ok({merits:[{id:1,name:"Education Length"},{id:2,name:"Bank Interest"},{id:3,name:"Brawn"}]})};
 it("reconciles spent points, uses triangular incremental costs and avoids allocating already maxed merits",()=>{
  expect(meritCost(10)).toBe(55);
  const p=meritAllocation(extra,"money",now);expect(p.available).toBe(7);
  expect(p.options[0]).toMatchObject({name:"Bank Interest",current:0,target:3,totalCost:6});
  expect(p.options.some(x=>x.name==="Education Length")).toBe(false);
  expect(meritAllocation({...extra,merits:ok({merits:{available:7,used:54,upgrades:[{id:1,level:10}]}})},"money",now).options).toEqual([]);
 });
 it("normalizes account-local jump preferences and keeps presentation flags and pins bounded",()=>{
  const p=normalizeProfile({jump:{energyTarget:5000,target:30000,enabled:false,apiKey:"PRIVATE"}});
  expect(p.jump).toMatchObject({energyTarget:1000,target:30000,enabled:false});expect(exportProfile(p)).not.toContain("PRIVATE");
  expect(importProfile(exportProfile(p),DEFAULT_PROFILE)?.jump).toEqual(p.jump);
  expect(normalizeSettings({pinnedLinks:["gym","gym","evil","market"],compactMode:true,nativeBadges:false}).pinnedLinks).toEqual(["gym","market"]);
  expect(normalizeSettings({}).crimeEvidence).toBe(false);
 });
});
const paused:JumpGuide={stage:"paused",title:"Paused",detail:"",ready:false,energyTarget:1000,happyTarget:10000,warnings:[],supplies:[],steps:[]};
function base(){
 const core:Sections=Object.fromEntries(["basic","bars","cooldowns","travel","money"].map(k=>[k,ok(F["user/"+k])]));
 core.travel=ok({travel:{destination:"Torn",time_left:0}});
 const extra:Sections={battlestats:ok(F["user/battlestats"]),gym:ok(F["user/gym"]),gymCatalogue:ok(F["torn/gyms"]),skills:ok(F["user/skills"]),education:ok({education:{complete:[1,2],current:null}}),educationCatalogue:ok(F["torn/education"]),itemCatalogue:ok(F["torn/items"]),"inventory:Drug":ok({inventory:[{id:206,name:"Xanax",quantity:3}],schemaRecognised:true,truncated:false}),"quote:206":ok({cacheTimestamp:now/1000,lowestListingPrice:840000,lowestListingQuantity:5})};
 return {core,extra};
}
describe("action dependencies and inline badge projections",()=>{
 it("blocks education when the same wallet is already reserved for training or stock",()=>{
  const {core,extra}=base();core.money=ok({money:{wallet:5000,points:0}});
  const p=normalizeProfile({cashFloor:5000}),q=deriveActionQueue(core,extra,paused,now,p);
  expect(q.find(x=>x.id==="education:idle")).toMatchObject({phase:"blocked",reason:expect.stringContaining("unreserved cash")});
 });
 it("produces protected inventory, gym stat and verified crime badges only",()=>{
  const {core,extra}=base(),model=(k:Parameters<typeof nativeBadgeModel>[0])=>nativeBadgeModel(k,core,extra,paused,[],now,DEFAULT_PROFILE);
  expect(model("gym")[0]).toMatchObject({label:"Defense",view:"training",text:"Suggested"});
  expect(model("market").find(x=>x.itemId===206)).toMatchObject({detail:expect.stringContaining("3 owned · protected")});
  expect(nativeBadgeModel("gym",core,extra,{...paused,energy:1000},[],now,DEFAULT_PROFILE)).toEqual([]);
  expect(model("crimes").some(x=>x.label==="Racing")).toBe(false);
  extra["quote:206"]={...ok({cacheTimestamp:now/1000,lowestListingPrice:840000,lowestListingQuantity:5}),stale:true};
  expect(model("market").find(x=>x.itemId===206)?.detail).not.toContain("listed");
 });
 it("shows only the personal timestamp-derived scheduled duration, not estimated completed profit",()=>{
  const {core}=base();core.travel=ok({travel:{destination:"Mexico",method:"Airstrip",departed_at:now/1000-60,arrival_at:now/1000+540,time_left:540}});
  expect(observedFlight(core,now)).toMatchObject({method:"Airstrip",minutes:10});
  core.travel=ok({travel:{destination:"Torn",method:"Airstrip",time_left:0}});expect(observedFlight(core,now)).toBeUndefined();
 });
 it("explains missing core data with classified reasons and never asserts readiness",()=>{
  const j=deriveJumpGuide({bars:{ok:false,error:"No permission",errorCode:16}}, {},{},now);
  expect(j).toMatchObject({stage:"syncing",ready:false,detail:expect.stringContaining("Permission unavailable")});
 });
 it("uses exact title-derived stat energy counts, never arbitrary data or inferred gains",()=>{
  const s=selectLogTypes(F["torn/logtypes"],F["key/info"]),p=activityPage(F["user/log"],s.types,start/1000,now/1000);
  const d=summarizeActivity(p.events,s.coverage,start,now,true,1);expect(d.gymByStat?.strength?.energySamples).toBeGreaterThan(0);
  expect(JSON.stringify(d)).not.toContain("THIS_MUST_NOT_LEAVE_LOG_READER");
 });
 it("scrubs credential-shaped object keys as well as values",()=>{
  const key="FixtureOnly12345";expect(JSON.stringify(redact({[key]:"private",nested:{token:key,key,value:key}},key))).not.toContain(key);
 });
});
