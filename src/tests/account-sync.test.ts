import { describe, expect, it, vi } from "vitest";
import { RequestGovernor, type CacheEntry, type GovernorState } from "../api/request-governor";
import { AccountSync, body } from "../api/account-sync";
import { DEFAULT_SETTINGS, afterQuietHours } from "../api/account-settings";
import { deriveSignals, reconcileReminders } from "../api/reminders";
import { detailedHonors, rankTrackedHonors, companyModifiers, moneyAdvice } from "../api/recommendations";
import fixture from "../../fixtures/account.json";
import { summarizeFinance } from "../api/finance";
const secret="FixtureOnly12345", responses=fixture.responses as Record<string,unknown>;
function setup(budget=70,overrides:Record<string,unknown>={}){
 let now=fixture.fixtureTimestamp*1000;const storage=new Map<string,CacheEntry>();let state:GovernorState|undefined;
 const fetcher=vi.fn(async (url:string|URL|Request, options?:RequestInit)=>{
  const u=new URL(String(url));expect(u.origin).toBe("https://api.torn.com");expect(u.searchParams.has("key")).toBe(false);
  expect(options?.method).toBe("GET");expect((options?.headers as Record<string,string>).Authorization).toBe("ApiKey "+secret);
  const path=u.pathname.replace(/^\/v2\//,"");const cat=u.searchParams.get("cat");const key=cat&&path!=="torn/items"?path+"?cat="+cat:path;
  let data=overrides[key]??responses[key]??(path==="user/honors"?{honors:[]}:path==="user/inventory"?{inventory:{items:[],timestamp:fixture.fixtureTimestamp},_metadata:{links:{next:null,prev:null}}}: {error:{code:16,error:"Permission denied"}});
  if(typeof data==="function")data=data(u);
  if(path==="user/log"&&!overrides[key]){
    const d=responses[path] as {log:Array<{timestamp:number;details:{id:number}}>;_metadata:unknown};
    const from=Number(u.searchParams.get("from")),to=Number(u.searchParams.get("to")),ids=u.searchParams.get("log")?.split(",").map(Number)??[];
    data={...d,log:d.log.filter(l=>l.timestamp>=from&&l.timestamp<=to&&ids.includes(l.details.id))};
  }
  if(path==="user/personalstats"&&!overrides[key]&&u.searchParams.has("timestamp")){
    const ts=Number(u.searchParams.get("timestamp"));data={personalstats:(responses[path] as {personalstats:Array<{name:string;value:number;timestamp:number}>}).personalstats.map(x=>({...x,timestamp:ts,value:x.value-1}))};
  }
  return new Response(JSON.stringify(data),{status:200});
 });
 const governor=new RequestGovernor(secret,{read:async id=>storage.get(id),write:async(id,e)=>{storage.set(id,e);},readBudget:async()=>state,writeBudget:async s=>{state=s;}},()=>budget,fetcher as typeof fetch,()=>now);
 return {governor,account:new AccountSync(governor,secret,()=>now),fetcher,storage,advance:(ms:number)=>now+=ms,now:()=>now};
}
describe("schema-aware account sync",()=>{
 it("loads account, category inventory, quotes and tracked honors automatically",async()=>{
  const s=setup(),core=await s.account.core(),first=await s.account.extras(true);
  expect(s.fetcher.mock.calls.length).toBeLessThanOrEqual(65);
  expect(first.education.ok).toBe(true);
  // First cold pass reserves primary resources and can defer optional award
  // categories; continue after the rolling window expires.
  s.advance(61_000);const count=s.fetcher.mock.calls.length;
  let extra=await s.account.extras(true);
  expect(s.fetcher.mock.calls.length-count).toBeLessThanOrEqual(65);
  expect(core.bars.ok).toBe(true);expect(extra["inventory:Drug"]).toMatchObject({ok:true,data:{inventory:[{id:206,quantity:3},{id:197,quantity:1}]}});
  expect(extra["quote:206"]).toMatchObject({ok:true,data:{lowestListingPrice:840000,lowestListingQuantity:200}});
  expect(rankTrackedHonors(detailedHonors(extra))[0]).toMatchObject({id:11,percent:92,remaining:8});
  expect(companyModifiers(body(extra.job),body(extra.jobpoints),body(extra.companies))).toMatchObject({confirmed:true,specialGain:1000,points:70,specialCost:10});
  expect(summarizeFinance(body(core.money),body(extra.networth),fixture.fixtureTimestamp*1000)).toMatchObject({cityBankProjectedProfit:4500000,cityBankTimeLeft:86400,stockMarketValue:310000000});
  expect(moneyAdvice(core,extra,s.now()).map(x=>x.id)).toContain("sym");
  expect(s.fetcher.mock.calls.length).toBeLessThanOrEqual(130);
 });
 it("retains cached data on malformed 200 core response",async()=>{
  let valid=true;const s=setup(70,{"user/bars":()=>valid?responses["user/bars"]:{unexpected:true}});
  expect((await s.account.user("bars")).ok).toBe(true);valid=false;s.advance(31000);
  expect(await s.account.user("bars")).toMatchObject({ok:true,stale:true,failure:{kind:"schema"}});
 });
 it("only returns the verified owner's organized crime slot",async()=>{
  const f=structuredClone(responses["user/organizedcrime"]) as any;f.organizedCrime.slots.push({position:"PRIVATE_OTHER",user:{id:12345,name:"PRIVATE_NAME"},item_requirement:{id:55,is_available:true}});
  const s=setup(70,{"user/organizedcrime":f});const result=await s.account.user("organizedcrime");
  expect(result).toMatchObject({ok:true,data:{organizedCrime:{slots:[{position:"Driver",user:{id:987654}}]}}});
  expect(JSON.stringify(result)).not.toContain("PRIVATE_");
 });
 it("crime evidence queries narrowly selected IDs and never sends raw log data to UI or cache",async()=>{
  const s=setup(70,{"torn/logtypes":{logtypes:[{id:9015,title:"Crime success money gain (new)"},{id:9150,title:"Crime fail (new)"},{id:9999,title:"Private unrelated"}]},"user/log":(u:URL)=>{
   expect(u.searchParams.get("log")).toBe("9015,9150");return {log:[{id:"private-id",timestamp:fixture.fixtureTimestamp-1,details:{id:9015,title:"Crime success money gain (new)",category:"Crimes"},data:{crime_action:"burying a broken appliance",outcome:14520,nerve:8,money_gained:3500,other:"PRIVATE_PAYLOAD"}}],_metadata:{links:{prev:null,next:null}}};
  }});
  expect(await s.account.crimeJournal(0)).toMatchObject({ok:true,data:{permitted:2,expected:7,rows:[{attempts:1,success:1},{group:"Disposal",attempts:1}]}});
  expect(JSON.stringify([...s.storage])).not.toMatch(/PRIVATE_PAYLOAD|private-id|broken appliance/);
  const before=s.fetcher.mock.calls.length;await s.account.crimeJournal(0,5,()=>false);expect(s.fetcher.mock.calls.length).toBe(before);
 });
 it("loads only verified personal crime IDs, caches projected counters, and honors opt-out",async()=>{
  const key=structuredClone(responses["key/info"]) as any;key.info.selections.user.push("crimes");
  const defs=[{id:1,name:"Search for Cash",uniqueTarget:5}];
  const s=setup(70,{"key/info":key,"user/1/crimes":{crimes:{nerve_spent:10,skill:5.5,rewards:{money:100,items:["PRIVATE_ITEM"]},attempts:{total:5,success:4,fail:1,critical_fail:0,subcrimes:[]},uniques:[{id:12,rewards:"PRIVATE_REWARD"}],miscellaneous:"PRIVATE_MISC"}},"torn/1/subcrimes":{subcrimes:[{id:11,name:"Search the trash",nerve_cost:2}]}});
  expect(await s.account.crimeStats(77,defs)).toMatchObject({ok:false});expect(s.fetcher).toHaveBeenCalledTimes(0);
  const r=await s.account.crimeStats(1,defs);expect(r).toMatchObject({ok:true,data:{summary:{total:5,nerve:10,cashReward:100,uniqueCount:1,skill:5.5}}});
  expect(JSON.stringify([...s.storage])).not.toMatch(/PRIVATE_ITEM|PRIVATE_REWARD|PRIVATE_MISC/);
  expect(await s.account.crimeStats(1,defs,true)).toMatchObject({ok:true,data:{subcrimes:[{id:11,nerve_cost:2}]}});
  const before=s.fetcher.mock.calls.length;await s.account.crimeStats(1,defs,false,()=>false);expect(s.fetcher.mock.calls.length).toBe(before);
  const limited=setup();expect(await limited.account.crimeStats(1,defs)).toMatchObject({ok:false,errorCode:16});expect(limited.fetcher).toHaveBeenCalledTimes(1);
 });
 it("projects own racing results and does not expose other drivers",async()=>{
  const key=structuredClone(responses["key/info"]) as any;key.info.selections.user.push("races","racingrecords");
  const s=setup(70,{"key/info":key,"user/races":{races:[{id:1,title:"PRIVATE_TITLE",track_id:7,status:"finished",is_official:true,schedule:{start:fixture.fixtureTimestamp-1200},skill_gain:.25,results:[{driver_id:987654,position:2,car_class:"C",has_crashed:false},{driver_id:123,car_item_name:"OTHER_PRIVATE"}]}],_metadata:{links:{next:null}}},"user/racingrecords":{racingrecords:[{track:{id:7,name:"Track"},records:[{car_id:1,car_name:"Car",lap_time:3210}]}]}});
  expect(await s.account.user("races")).toMatchObject({ok:true,data:{sample:[{trackId:7,position:2,skillGain:.25,carClass:"C"}]}});
  expect(await s.account.user("racingrecords")).toMatchObject({ok:true,data:{tracks:[{name:"Track",bestCar:"Car"}]}});
  expect(JSON.stringify([...s.storage])).not.toMatch(/PRIVATE_TITLE|OTHER_PRIVATE|driver_id/);
 });
 it("deduplicates concurrent reads and preserves observation time on cache hits",async()=>{
  const s=setup();const [a,b]=await Promise.all([s.account.user("bars"),s.account.user("bars")]);expect(a).toEqual(b);expect(s.fetcher).toHaveBeenCalledTimes(2);
  s.advance(10000);expect(await s.account.user("bars")).toEqual(a);expect(s.fetcher).toHaveBeenCalledTimes(2);
  s.advance(25000);expect(await s.account.user("bars")).toMatchObject({ok:true,updatedAt:s.now()});expect(s.fetcher).toHaveBeenCalledTimes(3);
 });
 it("enforces rolling budget including quote requests and returns stale data",async()=>{
  const s=setup(2);await s.account.user("bars");s.advance(31000);
  expect(await s.account.user("bars")).toMatchObject({ok:true,stale:true,updatedAt:fixture.fixtureTimestamp*1000});
  expect(s.fetcher).toHaveBeenCalledTimes(2);s.advance(30000);expect(await s.account.user("bars")).toMatchObject({ok:true,stale:false});
 });
 it("backs off on Torn rate limits and never repeats invalid credentials",async()=>{
  const a=setup(70,{"user/bars":{error:{code:5,error:"rate"}}});await a.account.user("bars");await a.account.user("cooldowns");expect(a.fetcher).toHaveBeenCalledTimes(2);
  const b=setup(70,{"key/info":{error:{code:2,error:secret}}});const r=await b.account.core();expect(r.basic).toMatchObject({ok:false,errorCode:2});await b.account.user("bars");expect(b.fetcher).toHaveBeenCalledTimes(1);expect(JSON.stringify(r)).not.toContain(secret);
 });
 it("redacts echoed keys and pagination URLs before storing",async()=>{
  const s=setup(70,{"user/bars":{data:secret,key:secret,next:"https://api.torn.com/v2/user/bars?key="+secret}});
  const r=await s.account.user("bars");expect(JSON.stringify(r)).not.toContain(secret);expect(JSON.stringify([...s.storage])).not.toContain(secret);
 });
 it("skips missing key permissions without requesting the endpoint",async()=>{
  const s=setup(70,{"key/info":{info:{selections:{user:["basic"]}}}});
  expect(await s.account.user("money")).toMatchObject({ok:false,errorCode:16});expect(s.fetcher).toHaveBeenCalledTimes(1);
 });
 it("reconciles stable reminders, preserves snooze and respects off switch",async()=>{
  const s=setup(),core=await s.account.core(),extra=await s.account.extras(true);
  const signals=deriveSignals(core,extra,DEFAULT_SETTINGS);
  const ids=new Set(signals.map(x=>x.id));const first=reconcileReminders({},signals,ids,DEFAULT_SETTINGS,s.now());
  expect(first.drug.dueAt).toBe(s.now()+1200000);expect(first.medical).toBeUndefined();expect(first.sym.delivered).toBe(true);
  first.drug.snoozeUntil=s.now()+1800000;
  const again=reconcileReminders(first,signals,ids,DEFAULT_SETTINGS,s.now()+1000);
  expect(again.drug.dueAt).toBe(first.drug.dueAt);expect(again.drug.snoozeUntil).toBe(first.drug.snoozeUntil);
  expect(reconcileReminders(again,signals,ids,{...DEFAULT_SETTINGS,notifications:false},s.now())).toEqual({});
 });
 it("requests only verified selected log IDs with private headers and keeps only derived fields",async()=>{
  const s=setup(),r=await s.account.journal(0);
  expect(r).toMatchObject({ok:true,data:{complete:true,gymEnergy:150,unknownGymEnergy:0,counts:{gym:2,xanax:1,ecstasy:1,energyRefill:1},ecstasyGymSequences:1}});
  expect(JSON.stringify(r)).not.toContain("THIS_MUST_NOT_LEAVE_LOG_READER");expect(JSON.stringify([...s.storage])).not.toContain("THIS_MUST_NOT_LEAVE_LOG_READER");
  const u=new URL(String(s.fetcher.mock.calls.find(([url])=>String(url).includes("/user/log"))![0]));
  expect(u.searchParams.get("log")?.split(",").map(Number)).toEqual([5301,5302,5303,5304,6501,6502,8001,8002]);
  expect(u.searchParams.get("from")).toBeTruthy();expect(u.searchParams.get("limit")).toBe("100");
  await s.account.journal(0);expect(s.fetcher.mock.calls.filter(([url])=>String(url).includes("/user/log"))).toHaveLength(1);
 });
 it("pages logs by a validated nanostamp, deduplicates and never follows returned URLs",async()=>{
  const raw=responses["user/log"] as {log:Array<any>;_metadata:unknown};
  const nowForTest=fixture.fixtureTimestamp*1000;
  const first=Array.from({length:100},(_,i)=>({...raw.log[2],id:"gym-"+i,timestamp:Math.floor(nowForTest/1000)-5,data:{energy_used:5}}));
  const s=setup(70,{"user/log":(u:URL)=>{
    if(u.searchParams.has("nanostamp")){
      expect(u.searchParams.get("nanostamp")).toBe("1234567890123456789");expect(u.searchParams.has("to")).toBe(false);
      return {log:[first[0],{...first[0],id:"last",data:{energy_used:10}}],_metadata:{links:{prev:null,next:null}}};
    }
    expect(u.searchParams.has("to")).toBe(true);
    return {log:first,_metadata:{links:{prev:"https://untrusted.invalid/pagination?key=secret",next:null},nanostamp:"1234567890123456789"}};
  }});
  const r=await s.account.journal(0);expect(r).toMatchObject({ok:true,data:{pages:2,complete:true,gymEnergy:510,counts:{gym:101}}});
  expect(s.fetcher.mock.calls.filter(([url])=>String(url).includes("/user/log"))).toHaveLength(2);
 });
 it("uses bounded documented historic-stat requests and skips both optional integrations when disabled",async()=>{
  const s=setup(),p=await s.account.historicalProgress(7);expect(p.ok).toBe(true);
  const call=new URL(String(s.fetcher.mock.calls.at(-1)![0]));
  expect(call.searchParams.get("stat")?.split(",")).toHaveLength(10);expect(call.searchParams.get("timestamp")).toBeTruthy();
  const other=setup();await other.account.extras(false,undefined,{activityLogs:false,progressSync:false});
  expect(other.fetcher.mock.calls.some(([url])=>/user\/(log|personalstats)|torn\/logtypes/.test(String(url)))).toBe(false);
 });
 it("bounds separate detail stats and requests own faction contribution only with exact scope",async()=>{
  const permitted=structuredClone(responses["key/info"]) as any;
  permitted.info.user.faction_id=8;permitted.info.selections.faction=["chainreport"];
  const s=setup(70,{"key/info":permitted,"faction/chainreport":{chainreport:{faction_id:8,start:fixture.fixtureTimestamp-120,end:fixture.fixtureTimestamp-1,attackers:[{id:987654,attacks:{total:2,war:1},respect:{total:3.5}},{id:1,name:"PRIVATE_CHAIN"}],non_attackers:[]}}});
  expect(await s.account.historicalProgress(0,5,true)).toMatchObject({ok:true});
  const statURL=new URL(String(s.fetcher.mock.calls.at(-1)![0]));expect(statURL.searchParams.get("stat")?.split(",")).toHaveLength(10);expect(statURL.searchParams.get("stat")).toContain("racingskill");
  expect(await s.account.factionContribution()).toMatchObject({ok:true,data:{contribution:{attacks:2,warAttacks:1,respect:3.5}}});
  expect(JSON.stringify([...s.storage])).not.toContain("PRIVATE_CHAIN");
  const denied=setup();expect(await denied.account.factionContribution()).toMatchObject({ok:false,errorCode:16});
  expect(denied.fetcher.mock.calls.some(([url])=>String(url).includes("faction/chainreport"))).toBe(false);
 });
 it("rotates optional groups so a constrained budget eventually reaches late sections",async()=>{
  const s=setup(12),seen=new Set<string>();let saved:unknown;
  for(let i=0;i<24;i++){
    const restarted=new AccountSync(s.governor,secret,s.now);restarted.restoreSchedule(saved);
    await restarted.core();const r=await restarted.extras(true);saved=restarted.scheduleState();for(const [k,v] of Object.entries(r))if(v.ok&&!v.stale)seen.add(k);
    s.advance(61_000);
  }
  expect([...seen]).toEqual(expect.arrayContaining(["battlestats","progressCurrent","activityToday","honor:attacking","inventory:Flower","inventory:Collectible","quote:206"]));
 });
 it("defers overnight quiet hours",()=>{
  const now=new Date(2027,0,1,23,30).getTime();
  expect(afterQuietHours(now,{...DEFAULT_SETTINGS,quietEnabled:true})).toBe(new Date(2027,0,2,7).getTime());
 });
});
