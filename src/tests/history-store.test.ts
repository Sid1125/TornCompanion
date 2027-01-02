import "fake-indexeddb/auto";
import {describe,it,expect} from "vitest";
import {historyList,historyPut,historyClear,sanitizeHistory,captureHistory} from "../shared/history-store";
import fixture from "../../fixtures/account.json";
const F=fixture.responses as Record<string,unknown>,now=Date.now(),key="FixtureOnly12345";
describe("private account scoped history",()=>{
 it("isolates two account IDs, deduplicates and clears only the selected owner",async()=>{
  const r={id:"test",createdAt:now,presetName:"Plan",energyBefore:1000,happyBefore:5000,targetHappy:10000,projectedHappy:10000,estimatedSpend:0,notes:"key "+key};
  expect(await historyPut(991,"jump",r,key)).toBe(true);
  await historyPut(991,"jump",r,key);
  await historyPut(992,"jump",{...r,notes:"other"},key);
  expect(await historyList(991,"jump")).toHaveLength(1);
  expect(JSON.stringify(await historyList(991,"jump"))).not.toContain(key);
  expect(await historyList(992,"jump")).toHaveLength(1);
  await historyClear(991);
  expect(await historyList(991,"jump")).toEqual([]);
  expect(await historyList(992,"jump")).toHaveLength(1);
 });
 it("rejects incomplete or invalid observations and drops full raw finance payload",()=>{
  expect(sanitizeHistory("training",{id:"x",capturedAt:now,stats:{strength:5}})).toBeUndefined();
  expect(sanitizeHistory("finance",{id:"x",capturedAt:now,networth:{networth:{total:123}},stocks:{secret:key}},key)).toMatchObject({networth:{networth:{total:123}},stocks:undefined});
 });
 it("captures actual worker observation time and deduplicates cached price observations",async()=>{
  const good=(data:unknown)=>({ok:true as const,data,updatedAt:now,stale:false});
  const extra={battlestats:good(F["user/battlestats"]),networth:good(F["user/networth"]),skills:good(F["user/skills"]),"quote:206":good({lowestListingPrice:800000,lowestListingQuantity:2,cacheTimestamp:Math.floor(now/1000)})};
  await captureHistory(993,{},extra);await captureHistory(993,{},extra);
  for(const k of ["training","finance","skill","quote"] as const)expect(await historyList(993,k)).toHaveLength(1);
  expect((await historyList(993,"quote"))[0]).toMatchObject({price:800000,itemId:206});
 });
});

it("archives only a complete previous day, strips raw events and keeps history account-scoped",async()=>{
  const dateStart=Math.floor(now/86400_000)*86400_000-86400_000;
  const journal={id:"previous",capturedAt:now,dateStart,observedThrough:dateStart+86400_000-1000,complete:true,
    coverage:[{kind:"gym",available:true}],counts:{gym:2},gymEnergy:150,unknownGymEnergy:0,ecstasyGymSequences:1,events:[{id:"private-log-id",data:{key}}]};
  expect(sanitizeHistory("activity",{...journal,complete:false})).toBeUndefined();
  expect(await historyPut(994,"activity",journal,key)).toBe(true);
  const records=await historyList(994,"activity");expect(records).toHaveLength(1);expect(records[0]).toMatchObject({gymEnergy:150});
  expect(JSON.stringify(records)).not.toContain("private-log-id");expect(JSON.stringify(records)).not.toContain(key);
  expect(await historyList(995,"activity")).toEqual([]);
  await historyClear(994);expect(await historyList(994,"activity")).toEqual([]);
});

it("stores only allowlisted current crime counters privately, not raw record fields",async()=>{
 const good=(data:unknown)=>({ok:true as const,data,updatedAt:now,stale:false});
 await captureHistory(997,{}, {criminalrecord:good({criminalrecord:{version:"v2",total:100,theft:55,unrelated:"SECRET"}})});
 const records=await historyList(997,"crime");
 expect(records).toHaveLength(1);
 expect(records[0]).toMatchObject({version:"v2",counts:{total:100,theft:55}});
 expect(JSON.stringify(records)).not.toContain("SECRET");
 expect(await historyList(998,"crime")).toEqual([]);
 await historyClear(997);expect(await historyList(997,"crime")).toEqual([]);
});
