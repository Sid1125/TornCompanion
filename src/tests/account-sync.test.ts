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
  const data=overrides[key]??responses[key]??(path==="user/honors"?{honors:[]}:path==="user/inventory"?{inventory:{items:[],timestamp:fixture.fixtureTimestamp},_metadata:{links:{next:null,prev:null}}}: {error:{code:16,error:"Permission denied"}});
  return new Response(JSON.stringify(data),{status:200});
 });
 const governor=new RequestGovernor(secret,{read:async id=>storage.get(id),write:async(id,e)=>{storage.set(id,e);},readBudget:async()=>state,writeBudget:async s=>{state=s;}},()=>budget,fetcher as typeof fetch,()=>now);
 return {governor,account:new AccountSync(governor,secret),fetcher,storage,advance:(ms:number)=>now+=ms,now:()=>now};
}
describe("schema-aware account sync",()=>{
 it("loads account, category inventory, quotes and tracked honors automatically",async()=>{
  const s=setup(),core=await s.account.core(),first=await s.account.extras(true);
  expect(s.fetcher.mock.calls.length).toBeLessThanOrEqual(65);
  expect(first.education.ok).toBe(true);
  // First cold pass reserves primary resources and can defer optional award
  // categories; continue after the rolling window expires.
  s.advance(61_000);const count=s.fetcher.mock.calls.length;
  const extra=await s.account.extras(true);
  expect(s.fetcher.mock.calls.length-count).toBeLessThanOrEqual(65);
  expect(core.bars.ok).toBe(true);expect(extra["inventory:Drug"]).toMatchObject({ok:true,data:{inventory:[{id:206,quantity:3},{id:197,quantity:1}]}});
  expect(extra["quote:206"]).toMatchObject({ok:true,data:{lowestListingPrice:840000,lowestListingQuantity:200}});
  expect(rankTrackedHonors(detailedHonors(extra))[0]).toMatchObject({id:11,percent:92,remaining:8});
  expect(companyModifiers(body(extra.job),body(extra.jobpoints),body(extra.companies))).toMatchObject({confirmed:true,specialGain:1000,points:70,specialCost:10});
  expect(summarizeFinance(body(core.money),body(extra.networth),fixture.fixtureTimestamp*1000)).toMatchObject({cityBankProjectedProfit:4500000,cityBankTimeLeft:86400,stockMarketValue:310000000});
  expect(moneyAdvice(core,extra,s.now()).map(x=>x.id)).toContain("sym");
  expect(s.fetcher.mock.calls.length).toBeLessThanOrEqual(130);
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
 it("defers overnight quiet hours",()=>{
  const now=new Date(2027,0,1,23,30).getTime();
  expect(afterQuietHours(now,{...DEFAULT_SETTINGS,quietEnabled:true})).toBe(new Date(2027,0,2,7).getTime());
 });
});
