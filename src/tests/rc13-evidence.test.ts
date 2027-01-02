import {describe,it,expect} from "vitest";
import {DETAIL_NAMES,compareProgress,summarizeActivity,utcDay} from "../api/activity";
import {pairedTraining,projectOwnChain} from "../api/personal-evidence";
import {travelEntitlement,projectTravelInventory,travelCapacity,lastFlight} from "../api/travel-planning";
import {crimeCatalogue,parseCrimeStats,enhancerEvidence,crimeStatRows,rankCrimeReviews} from "../api/crime-stats";
import {crimePage,summarizeCrime,sanitizeCrimeEvidence,recentCrimeEvidence} from "../api/crime-evidence";
import {redactedDiagnostics} from "../api/diagnostics";
import {DEFAULT_SETTINGS,normalizeSettings} from "../api/account-settings";
import type {Sections} from "../api/account-sync";
const day=86400000,now=Date.UTC(2027,0,2),start=now-day;
const ok=<T>(data:T,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const stats=(value:number,at:number)=>({personalstats:[{name:"strength",value,timestamp:at/1000}]});
describe("RC13 evidence boundaries",()=>{
 it("splits valid documented fields into a second bounded request; never attributes gain to gym logs",()=>{
  expect(DETAIL_NAMES).toHaveLength(10);expect(new Set(DETAIL_NAMES).size).toBe(10);
  const extra={progressDetailCurrent:ok(stats(1100,now)),progressDetail7:ok(stats(1000,start))};
  const activity=summarizeActivity([{sourceId:"one",at:start+1000,kind:"gym",stat:"strength",energy:25}],[{kind:"gym",available:true}],start,now-1000,true,1);
  expect(compareProgress(extra,7,now).find(r=>r.name==="strength")).toMatchObject({change:100});
  expect(pairedTraining(extra,[activity],7,now).find(r=>r.name==="strength")).toMatchObject({change:100,energy:25,coveredDays:1,daysNeeded:1});
  expect(pairedTraining(extra,[{...activity,complete:false}],7,now)[0].energy).toBeUndefined();
  expect(pairedTraining(extra,[{...activity,gymByStat:{}}],7,now)[0].energy).toBeUndefined();
  expect(pairedTraining({...extra,progressDetailCurrent:{...extra.progressDetailCurrent,stale:true}},[activity],7,now)[0].change).toBeUndefined();
  expect(pairedTraining({...extra,progressDetailCurrent:ok(stats(1100,now-1000))},[activity],7,now)[0].energy).toBeUndefined();
 });
 it("projects only matching owner and faction chain counters, not other members",()=>{
  const raw={chainreport:{faction_id:11,start:start/1000,end:now/1000,attackers:[{id:123,attacks:{total:10,war:3,assists:2,retaliations:1,bonuses:99},respect:{total:50.5}},{id:456,name:"PRIVATE",attacks:{total:900}}],non_attackers:[789]}};
  const own=projectOwnChain(raw,123,11,now);
  expect(own).toMatchObject({participation:"reported",attacks:10,warAttacks:3,assists:2,retaliations:1,respect:50.5});
  expect(own?.bonuses).toBeUndefined();expect(JSON.stringify(own)).not.toMatch(/PRIVATE|456|789|900/);
  expect(projectOwnChain(raw,123,12,now)).toBeUndefined();
  expect(projectOwnChain(raw,789,11,now)?.participation).toBe("non-attacker");
  expect(projectOwnChain(raw,999,11,now)?.participation).toBe("unknown");
  expect(projectOwnChain({...raw,chainreport:{...raw.chainreport,non_attackers:[123]}},123,11,now)).toBeUndefined();
 });
 it("verifies actual free flight entitlement rather than extrapolating from last travel",()=>{
  const stockCatalogue=ok({stocks:[{id:12,acronym:"WLT",bonus:{passive:true,requirement:100}}]});
  const stocks=ok({stocks:[{id:12,shares:100}]});
  expect(travelEntitlement({stockCatalogue,stocks},now).method).toBe("Private");
  expect(travelEntitlement({stockCatalogue,stocks:ok({stocks:[{id:12,shares:99}]})},now).method).toBe("Standard");
  expect(travelEntitlement({stockCatalogue,stocks:{...stocks,stale:true}},now).method).toBe("Standard");
  expect(travelEntitlement({property:ok({property:{modifications:["Airstrip"],staff:[{type:"Pilot",amount:1}]}})},now).method).toBe("Airstrip");
  expect(travelEntitlement({job:ok({job:{type:"company",type_id:5,rating:10}}),companies:ok({companies:[{id:5,name:"Lingerie Store"}]})},now).method).toBe("Business");
  const travel=ok({travel:{destination:"Torn",method:"Private",departed_at:now/1000-720,arrival_at:now/1000,time_left:0}});
  expect(lastFlight({travel},now)).toMatchObject({method:"Private",minutes:12});expect(travelEntitlement({travel},now).method).toBe("Standard");
 });
 it("does not expose travel item details; counts actual slots only",()=>{
  const raw={travelinventory:{capacity:{base:5,special:2},inventory:[{item:null},{item:{id:11,uid:"PRIVATE_ITEM_UID",name:"PRIVATE_ITEM_NAME"}}]}};
  const projection=projectTravelInventory(raw);expect(JSON.stringify(projection)).not.toMatch(/PRIVATE|uid|name/);
  expect(travelCapacity({travelinventory:ok(projection)},now)).toEqual({total:2,free:1});
  expect(travelCapacity({travelinventory:{...ok(projection),stale:true}},now).free).toBeUndefined();
  expect(projectTravelInventory({travelinventory:{inventory:[{}]}})).toBeUndefined();
 });
 it("matches only known catalogue unique IDs and distinguishes unknown enhancer ownership",()=>{
  const definition=crimeCatalogue({crimes:[{id:1,name:"Disposal",unique_outcomes_count:2,unique_outcomes_ids:[10,11],enhancer_id:7,enhancer_name:"Tool"}]})![0];
  const raw={crimes:{attempts:{total:5,success:4,fail:1,critical_fail:0},nerve_spent:10,uniques:[{id:10},{id:12},{id:12}]}};
  expect(parseCrimeStats(raw,definition)).toMatchObject({uniqueCount:2,matchedUniqueCount:1});
  expect(parseCrimeStats(raw)).toMatchObject({uniqueCount:2,matchedUniqueCount:undefined});
  const inv=ok({inventory:[],schemaRecognised:true,truncated:false,timestamp:now/1000});
  expect(enhancerEvidence(definition,{"inventory:Enhancer":inv},now)).toEqual({name:"Tool",quantity:0});
  expect(enhancerEvidence(definition,{"inventory:Enhancer":{...inv,stale:true}},now)?.quantity).toBeUndefined();
  expect(enhancerEvidence(definition,{"inventory:Enhancer":ok({...inv.data,truncated:true})},now)?.quantity).toBeUndefined();
 });
 it("ranks current nerve-funded reviews by personal goals without implying eligibility",()=>{
  const extra:Sections={crimeCatalogue:ok({crimes:[{id:1,name:"A"},{id:2,name:"B"}]})};
  for(const [id,success,money] of [[1,28,100],[2,24,600]]){
   extra["crimeStat:"+id]=ok({summary:{total:30,success,fail:30-success,critical:0,nerve:60,cashReward:money,subcrimes:[{id,total:30,success,fail:30-success}]}});
   extra["subcrime:"+id]=ok({subcrimes:[{id,name:"Review "+id,nerve_cost:2}]});
  }
  const rows=crimeStatRows(extra,now,5);
  expect(rankCrimeReviews(rows,"balanced")[0].id).toBe(1);
  expect(rankCrimeReviews(rows,"money")[0].id).toBe(2);
  expect(rankCrimeReviews(rows,"money",true)).toEqual([]);
  expect(rankCrimeReviews(crimeStatRows(extra,now,1),"money")).toEqual([]);
 });
 it("reports observed income and expense separately, excludes missing fields and deduplicates",()=>{
  const types=[{id:9015,title:"crime success money gain (new)",outcome:"success" as const}];
  const log=(id:string,data:object)=>({id,timestamp:start/1000+1,details:{id:9015,title:"Crime success money gain (new)",category:"Crimes"},data:{crime_action:"searching the trash",outcome:1,nerve:2,...data}});
  const raw={log:[log("a",{money_gained:500}),log("b",{money_lost:100}),log("c",{}),log("a",{money_gained:500})],_metadata:{links:{prev:null,next:null}}};
  const result=crimePage(raw,types,start/1000,now/1000);
  const evidence=summarizeCrime(result.events,start,now-1000,true,1,7,0,1);
  expect(evidence.rows[0]).toMatchObject({attempts:3,cashIn:500,cashInSamples:1,cashOut:100,cashOutSamples:1,directCash:400,cashSamples:2,cashForNerve:400,cashNerve:4});
  expect(sanitizeCrimeEvidence(evidence)?.rows[0]).toMatchObject({cashIn:500,cashOut:100});
  expect(recentCrimeEvidence([evidence],now).rows[0]).toMatchObject({cashIn:500,cashOut:100});
 });
 it("redacts arbitrary account, item IDs, failure strings, and invalid version",()=>{
  const report=redactedDiagnostics({used:11,budget:60,blockedUntil:now+1000,core:{bars:{ok:false,failure:{kind:"transport",message:"PRIVATE_KEY"} as any}},extras:{"quote:123456789":{ok:true,stale:true,updatedAt:start},"PRIVATE_ACCOUNT":{ok:false,errorCode:16}}},DEFAULT_SETTINGS,true,now,"SECRET_VERSION",{coreReplyFailed:true,extraReplyFailed:false});
  expect(report).not.toMatch(/PRIVATE|123456789|SECRET|2027/);
  expect(JSON.parse(report)).toMatchObject({version:"unknown",transport:{coreReplyFailed:true},budget:{used:11,limit:60,retryInSeconds:1},sections:{bars:{unavailable:1},quote:{stale:1,oldestAgeMinutes:1440},other:{codes:[16]}}});
  expect(normalizeSettings({theme:"bad",minimalHud:true})).toMatchObject({theme:DEFAULT_SETTINGS.theme,minimalHud:true});
 });
});
