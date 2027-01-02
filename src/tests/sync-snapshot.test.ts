import {describe,it,expect,beforeEach} from "vitest";
import "fake-indexeddb/auto";
import {ageSections,enabledExtras,retrySummary,sectionTTL,type SavedSnapshot} from "../api/sync-snapshot";
import {DEFAULT_SETTINGS} from "../api/account-settings";
import {snapshotStore} from "../shared/snapshot-store";
import type {Sections} from "../api/account-sync";
const now=1_000_000;
const ok={ok:true as const,data:{},updatedAt:now,stale:false};
describe("shared worker snapshots",()=>{
 it("keeps old successful observations rather than clearing them",()=>{
  const core:Sections={bars:ok,basic:ok};const s=ageSections(core,now+31_000);
  expect(s.bars).toEqual({...ok,stale:true});expect(s.basic).toEqual(ok);expect(core.bars).toEqual(ok);
  expect(sectionTTL("quote:1")).toBe(900_000);
 });
 it("does not hydrate disabled optional evidence",()=>{
  expect(enabledExtras({activityToday:ok,crimeToday:ok,progressCurrent:ok,bars:ok},{...DEFAULT_SETTINGS,activityLogs:false,progressSync:false,crimeEvidence:false})).toEqual({bars:ok});
 });
 it("separates local budget deferral from real throttling and permissions",()=>{
  const deferred={ok:false as const,error:"budget",failure:{kind:"budget" as const,retryAt:now+3000}},denied={ok:false as const,error:"permission",failure:{kind:"permission" as const,retryAt:now+3600000}};
  expect(retrySummary({bars:deferred},{skills:denied},now,now+5000)).toEqual({queued:1,permissions:1,nextEligibleAt:now+5000});
 });
 it("isolates durable snapshots and removes only the disconnected scope",async()=>{
  await snapshotStore.purge();
  const s:SavedSnapshot={version:1,owner:42,core:{bars:ok},extras:{},lastOptional:now,lastCore:now};
  await snapshotStore.write("alpha",s);await snapshotStore.write("bravo",{...s,owner:43});
  expect((await snapshotStore.read("alpha"))?.owner).toBe(42);
  await snapshotStore.writeBudget({calls:[now],blockedUntil:now+3000,blockedBy:"rate-limit"});
  await snapshotStore.purge("alpha");expect(await snapshotStore.readBudget()).toMatchObject({calls:[now],blockedBy:"rate-limit"});expect(await snapshotStore.read("alpha")).toBeUndefined();expect((await snapshotStore.read("bravo"))?.owner).toBe(43);
 });
});
