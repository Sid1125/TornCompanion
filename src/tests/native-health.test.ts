import {describe,it,expect} from "vitest";
import {contextFreshness,coverageSummary} from "../api/native-health";
import {INLINE_MODULES} from "../api/account-settings";
import type {Sections} from "../api/account-sync";
const now=Date.UTC(2027,0,2);
const result=(updatedAt=now,stale=false)=>({ok:true as const,data:{wallet:123456,apiKey:"DO_NOT_DISCLOSE"},updatedAt,stale});
describe("native page diagnostics privacy and freshness",()=>{
 it("has explicit unavailable coverage for all 18 supported pages",()=>{
  for(const kind of INLINE_MODULES){const rows=contextFreshness(kind,{}, {},now);expect(rows.length).toBeGreaterThan(0);expect(rows.every(r=>r.state==="unavailable")).toBe(true);expect(coverageSummary(rows)).toContain("unavailable");}
 });
 it("uses view-specific ages and allowlisted reasons without personal values or raw errors",()=>{
  const core:Sections={bars:result(now-96_000),cooldowns:{ok:false,error:"secret-key 0000000000000000",failure:{kind:"permission"}},money:result()};
  const rows=contextFreshness("gym",core,{battlestats:result(),gym:result(now-100,true)},now);
  expect(rows.find(r=>r.label==="Bars")?.state).toBe("stale");
  expect(rows.find(r=>r.label==="Cooldowns")?.failures).toEqual(["permission"]);
  expect(rows.find(r=>r.label==="Battle stats")?.state).toBe("fresh");
  expect(rows.find(r=>r.label==="Gym unlocks")?.state).toBe("stale");
  const encoded=JSON.stringify(rows);expect(encoded).not.toContain("DO_NOT_DISCLOSE");expect(encoded).not.toContain("secret-key");expect(encoded).not.toContain("123456");
 });
 it("does not confuse a partial awards sync with full coverage; future timestamps are not fresh",()=>{
  const rows=contextFreshness("awards",{},{"honor:attacking":result(),"honor:gym":result(now+500),"medal:level":{ok:false,error:"private error",failure:{kind:"budget"}}},now);
  expect(rows[0]).toMatchObject({state:"partial",fresh:1,total:18});
  expect(rows[1]).toMatchObject({state:"unavailable",fresh:0,total:7,failures:["budget"]});
 });
});
