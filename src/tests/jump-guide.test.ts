import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/account.json";
import { deriveJumpGuide, jumpPreferences, observedJumpRun, withJumpRun } from "../api/jump-guide";
import type { Sections } from "../api/account-sync";
import { deriveSignals, reconcileReminders } from "../api/reminders";
import { DEFAULT_SETTINGS } from "../api/account-settings";
import { summarizeMarketPrice } from "../api/market";
import { summarizeInventory } from "../api/inventory";

const NOW=Date.UTC(2027,0,1,12,1),MIN=60_000,H=60*MIN;
const f=fixture.responses as Record<string,any>;
const success=(data:unknown,at=NOW)=>({ok:true as const,data,updatedAt:at,stale:false});
function account(energy=1000,happy=5025,drug=0,booster=0){
 const bars=structuredClone(f["user/bars"]);bars.bars.energy.current=energy;bars.bars.happy.current=happy;
 const core:Sections={basic:success(f["user/basic"]),travel:success({...f["user/travel"],travel:{...f["user/travel"].travel,time_left:0,destination:"Torn"}}),money:success(f["user/money"]),bars:success(bars),cooldowns:success({cooldowns:{drug,booster,medical:0}})};
 const extra:Sections={itemCatalogue:success(f["torn/items"]),job:success(f["user/job"]),companies:success(f["torn/companies"])};
 for(const cat of ["Candy","Booster","Drug"]){
   const raw=f["user/inventory?cat="+cat];
   extra["inventory:"+cat]=success({inventory:summarizeInventory(raw),schemaRecognised:true,truncated:false,timestamp:NOW/1000});
 }
 for(const name of Object.keys(f).filter(k=>k.startsWith("market/")))extra["quote:"+name.split("/")[1]]=success({...summarizeMarketPrice(f[name]),cacheTimestamp:NOW/1000});
 return {core,extra};
}
const guide=(a:ReturnType<typeof account>,prefs:unknown={},now=NOW)=>deriveJumpGuide(a.core,a.extra,prefs,now);
const inv=(a:ReturnType<typeof account>,cat:string,rows:unknown[],timestamp=NOW/1000)=>a.extra["inventory:"+cat]=success({inventory:rows,schemaRecognised:true,truncated:false,timestamp});
describe("account-derived guided happy jump",()=>{
 it("defaults to a 1000 energy, 10000 happy jump and respects stored explicit preferences",()=>{
  expect(jumpPreferences(undefined)).toMatchObject({energyTarget:1000,target:10000,ecstasy:true,enabled:true});
  expect(jumpPreferences({target:20000,ecstasy:false,energyTarget:750})).toMatchObject({target:20000,ecstasy:false,energyTarget:750});
 });
 it("is ready to use Ecstasy when energy, pre-happy, cooldowns and inventory are confirmed",()=>{
  const g=guide(account());
  expect(g).toMatchObject({stage:"ecstasy",ready:true,title:"Happy Jump Ready",cost:0});
  expect(g.supplies).toEqual([expect.objectContaining({name:"Ecstasy",owned:1,needed:1,buy:0})]);
  expect(g.steps.map(x=>x.done)).toEqual([true,true,true,false,false]);
 });
 it("forecasts successive successful doses and waits for clear drug cooldown",()=>{
  const a=account(500,5025,1200);
  const g=guide(a);
  expect(g.stage).toBe("wait");expect(g.ready).toBe(false);
  expect(g.forecast?.earliest).toBe(NOW+12*H+20*MIN);
  expect(g.forecast?.latest).toBe(NOW+16*H+20*MIN);
  expect(g.nextCheckAt).toBe(NOW+20*MIN+5000);
 });
 it("does not count future temporary Xanax happy as available",()=>{
  const g=guide(account(500,12000),{target:20000});
  expect(g.stage).toBe("buy");expect(g.supplies.some(x=>x.name==="Erotic DVD")).toBe(true);
 });
 it("detects missing stock and gives an actual estimated purchase before stacking",()=>{
  const g=guide(account(125));expect(g.stage).toBe("buy");expect(g.cost).toBe(840000);
  expect(g.supplies[0]).toMatchObject({name:"Xanax",buy:1,owned:3,needed:4});
  expect(g.ready).toBe(false);
 });
 it("blocks unaffordable preparation and insufficient quote depth instead of assuming a cost",()=>{
  const a=account(125);a.core.money=success({money:{wallet:100}});
  expect(guide(a).title).toBe("Jump supplies not funded");
  a.extra["quote:206"]=success({cacheTimestamp:NOW/1000,lowestListingPrice:840000,lowestListingQuantity:0});
  expect(guide(a).title).toBe("Missing verified drug supply");
 });
 it("requires fresh, complete and timestamped inventory; stale market prices do not count",()=>{
  const a=account();inv(a,"Drug",[],NOW/1000-21*60);
  expect(guide(a).stage).toBe("syncing");
  inv(a,"Drug",[]);a.extra["quote:197"]=success({cacheTimestamp:NOW/1000-76*60,lowestListingPrice:65000,lowestListingQuantity:10});
  expect(guide(a).title).toBe("Missing verified drug supply");
  a.extra["inventory:Candy"]=success({inventory:[],schemaRecognised:true,truncated:true,timestamp:NOW/1000});
  expect(guide(a).stage).toBe("syncing");
 });
 it("does not announce readiness from stale bars or an elapsed but unconfirmed drug cooldown",()=>{
  const a=account(1000,5025,30);
  expect(guide(a,{},NOW+45_000).stage).toBe("wait");
  expect(guide(a,{},NOW+96_000).stage).toBe("syncing");
 });
 it("blocks preparation while overseas or not available",()=>{
  const a=account();a.core.travel=success({travel:{destination:"Japan",time_left:0}});
  expect(guide(a).stage).toBe("blocked");
  a.core.travel=success({travel:{destination:"Torn",time_left:0}});
  a.core.basic=success({profile:{status:{state:"Hospital"}}});
  expect(guide(a).stage).toBe("blocked");
 });
 it("does not require fresh inventory or available drug cooldown once target happiness is observed",()=>{
  const a=account(1000,10050,12600);delete a.extra["inventory:Drug"];
  const g=guide(a);expect(g.stage).toBe("train");expect(g.ready).toBe(true);
  expect(g.url).toBe("https://www.torn.com/gym.php");
 });
 it("does not rely on elevated happy after reset; warns to wait when prep window is too short",()=>{
  const a=account(1000,10050);
  const near=Date.UTC(2027,0,1,12,14,50);
  for(const k of Object.keys(a.core))a.core[k]=success((a.core[k] as any).data,near);
  expect(guide(a,{},near).ready).toBe(false);
  expect(guide(a,{},near+15_000).stage).toBe("syncing");
  const b=account();
  for(const k of Object.keys(b.core))b.core[k]=success((b.core[k] as any).data,near);
  expect(guide(b,{},near).stage).toBe("wait");
 });
 it("waits for sufficient booster room rather than falsely declaring ready",()=>{
  const a=account(1000,5025,0,23*3600);
  const g=guide(a,{target:15000,ecstasy:true});
  expect(g.stage).toBe("wait");expect(g.ready).toBe(false);
  expect(g.forecast!.earliest).toBeGreaterThan(NOW);
 });
 it("uses no Ecstasy when opted out and never assumes manually overridden candy multipliers",()=>{
  const g=guide(account(1000,5025),{ecstasy:false,target:7500,multiplier:10});
  expect(g.supplies.some(x=>x.name==="Ecstasy")).toBe(false);
  expect(g.supplies.some(x=>x.name==="Erotic DVD")).toBe(true);
 });
 it("uses a verified lower-cash quoted supply when inventory is empty and funds permit",()=>{
  const a=account(1000,5025);inv(a,"Candy",[]);inv(a,"Booster",[]);
  const g=guide(a,{target:11000,ecstasy:true});
  expect(g.stage).toBe("buy");expect(g.cost).toBeGreaterThan(0);expect(g.cost).toBeLessThan(4400000);
  expect(g.supplies.every(s=>!s.buy||s.price!==undefined)).toBe(true);
 });
 it("tracks a ready observation and marks completion only after sufficient correlated gym log evidence",()=>{
  const a=account(1000,10050),ready=guide(a);
  const run=observedJumpRun(undefined,ready,a.extra,NOW)!;
  expect(run.status).toBe("active");
  const later=account(0,5000);later.core.bars=success((later.core.bars as any).data,NOW+30_000);
  const result=guide(later,{},NOW+30_000);
  const review=observedJumpRun(run,result,later.extra,NOW+30_000)!;
  expect(review.status).toBe("review");expect(withJumpRun(result,review).ready).toBe(false);
  later.extra.activityToday=success({events:[{kind:"gym",at:NOW-1000,energy:1000},{kind:"gym",at:NOW+20_000,energy:500}]},NOW+30_000);
  expect(observedJumpRun(run,result,later.extra,NOW+30_000)?.status).toBe("review");
  later.extra.activityToday=success({events:[{kind:"gym",at:NOW+20_000,energy:600},{kind:"gym",at:NOW+21_000,energy:400}]},NOW+30_000);
  const complete=observedJumpRun(review,result,later.extra,NOW+30_000)!;
  expect(complete).toMatchObject({status:"complete",gymEnergy:1000});expect(withJumpRun(result,complete).stage).toBe("complete");
 });
 it("generates a deduped reminder and no readiness signal for snoozed/blocked states",()=>{
  const a=account(),g=guide(a);
  const signals=deriveSignals(a.core,a.extra,DEFAULT_SETTINGS,{},g).filter(x=>x.id==="jump");
  expect(signals).toEqual([expect.objectContaining({ready:true,label:"Happy Jump Ready"})]);
  let records=reconcileReminders({},signals,new Set(["jump"]),DEFAULT_SETTINGS,NOW);
  records.jump.delivered=true;
  records=reconcileReminders(records,signals,new Set(["jump"]),DEFAULT_SETTINGS,NOW+1000);
  expect(records.jump.delivered).toBe(true);
  const blocked=guide(account(1000,5025),{enabled:false});
  expect(deriveSignals(a.core,a.extra,DEFAULT_SETTINGS,{},blocked).find(s=>s.id==="jump")).toBeUndefined();
  expect(reconcileReminders(records,signals,new Set(["jump"]),{...DEFAULT_SETTINGS,notifications:false},NOW)).toEqual({});
 });
});
