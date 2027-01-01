import {describe,it,expect,vi} from "vitest";
import {RequestGovernor,type GovernorState,type CacheEntry,failureFrom} from "../api/request-governor";
import {mergeObserved,safeRead,staleObservations} from "../api/account-sync";
import {inlinePreset,normalizeSettings,INLINE_MODULES} from "../api/account-settings";
const secret="never-echo-fixture-secret",url="https://api.torn.com/v2/user/bars";
function setup(){
 let now=1_800_000_000_000,state:GovernorState|undefined,failBudget=false;
 const cache=new Map<string,CacheEntry>();
 const fetcher=vi.fn<typeof fetch>();
 const governor=new RequestGovernor(secret,{read:async k=>cache.get(k),write:async(k,v)=>{cache.set(k,v);},readBudget:async()=>state,writeBudget:async s=>{if(failBudget)throw Error(secret);state=s;}},()=>55,fetcher,()=>now);
 return {fetcher,advance:(ms:number)=>now+=ms,now:()=>now,failBudget:()=>failBudget=true,read:(id="bars")=>governor.read(id,1000,get=>get(url))};
}
describe("RC8 account reliability",()=>{
 it("classifies non-JSON HTTP 429, respects Retry-After and retains timestamp",async()=>{
  const s=setup();s.fetcher.mockResolvedValueOnce(new Response('{"bars":{}}'));
  const first=await s.read();s.advance(1500);
  s.fetcher.mockResolvedValueOnce(new Response("<html>slow down</html>",{status:429,headers:{"Retry-After":"180"}}));
  const stale=await s.read();expect(stale).toMatchObject({ok:true,stale:true,updatedAt:first.ok?first.updatedAt:0,failure:{kind:"rate-limit",httpStatus:429,retryAt:s.now()+180000}});
  expect(await s.read("money")).toMatchObject({ok:false,failure:{kind:"rate-limit",retryAt:s.now()+180000}});expect(s.fetcher).toHaveBeenCalledTimes(2);
 });
 it("distinguishes maintenance, malformed success and offline without leaking transport details",async()=>{
  const maintenance=setup();maintenance.fetcher.mockResolvedValueOnce(new Response("maintenance",{status:503}));
  expect(await maintenance.read()).toMatchObject({ok:false,failure:{kind:"service",httpStatus:503}});
  expect(await maintenance.read("money")).toMatchObject({ok:false,failure:{kind:"service"}});
  const schema=setup();schema.fetcher.mockResolvedValueOnce(new Response("not JSON"));
  expect(await schema.read()).toMatchObject({ok:false,failure:{kind:"schema"}});
  const offline=setup();offline.fetcher.mockRejectedValueOnce(Error(secret));
  const result=await offline.read();expect(result).toMatchObject({ok:false,failure:{kind:"offline"}});
  expect(JSON.stringify(result)).not.toContain(secret);
 });
 it("treats HTTP unauthorized as a disabled connection even if the body has a different error code",async()=>{
  const s=setup();s.fetcher.mockResolvedValueOnce(new Response('{"error":{"code":16}}',{status:401}));
  expect(await s.read()).toMatchObject({ok:false,errorCode:2,failure:{kind:"key",httpStatus:401}});
  expect(await s.read("other")).toMatchObject({ok:false,errorCode:2});expect(s.fetcher).toHaveBeenCalledTimes(1);
 });
 it("does not send when local budget accounting is unavailable",async()=>{
  const s=setup();s.failBudget();const r=await s.read();
  expect(r).toMatchObject({ok:false,failure:{kind:"storage"}});expect(s.fetcher).not.toHaveBeenCalled();expect(JSON.stringify(r)).not.toContain(secret);
 });
 it("never reuses old private data after permission or key loss",async()=>{
  const s=setup();s.fetcher.mockResolvedValueOnce(new Response('{"bars":{"energy":100}}'));
  const first=await s.read();s.advance(1100);s.fetcher.mockResolvedValueOnce(new Response("missing permission",{status:403}));
  const denied=await s.read();expect(denied).toMatchObject({ok:false,failure:{kind:"permission"}});
  expect(mergeObserved({bars:first},{bars:denied})).toEqual({bars:denied});
  expect(failureFrom(denied)?.kind).toBe("permission");
 });
 it("isolates unexpected optional read errors, labels stale previous data and clears recovered group errors",async()=>{
  const prior={ok:true as const,data:{energy:1000},stale:false,updatedAt:123};
  const r=await safeRead(async()=>{throw Error(secret)});
  expect(r).toMatchObject({ok:false,failure:{kind:"internal"}});expect(JSON.stringify(r)).not.toContain(secret);
  expect(mergeObserved({bars:prior,money:prior,"sync:group:1":r},{bars:r})).toMatchObject({bars:{ok:true,stale:true,updatedAt:123},money:prior});
  expect(mergeObserved({"sync:group:1":r},{bars:prior})["sync:group:1"]).toBeUndefined();
  expect(staleObservations({bars:prior}).bars).toMatchObject({ok:true,stale:true,updatedAt:123});
 });
 it("migrates compatibility preferences without changing account sync controls",()=>{
  const s=normalizeSettings({inlineModules:{gym:false},autoSync:false});
  expect(s.inlineModules?.gym).toBe(false);expect(s.inlineModules?.travel).toBe(true);expect(s.autoSync).toBe(false);
  expect(Object.keys(inlinePreset("all"))).toHaveLength(INLINE_MODULES.length);
  expect(Object.entries(inlinePreset("minimal")).filter(([,v])=>v).map(([k])=>k)).toEqual(["gym","market"]);
 });
});
