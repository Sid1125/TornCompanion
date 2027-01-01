import {describe,it,expect} from "vitest";
import live from "../../fixtures/rc6-live-observations.json";
import fixture from "../../fixtures/account.json";
import {guidedMix} from "../api/guided-mix";
import {deriveJumpGuide} from "../api/jump-guide";
import {deriveActionQueue,primaryAction,syncMode} from "../api/action-queue";
import {derivePlannerTasks} from "../api/life-planner";
import {rankTrackedHonors,moneyAdvice} from "../api/recommendations";
import {stockPayoutCandidates,ownedInventoryValues} from "../api/portfolio-intelligence";
import {DEFAULT_SETTINGS} from "../api/account-settings";
import {deriveSignals,reconcileReminders} from "../api/reminders";
import {sanitizeHistory} from "../shared/history-store";
import type {Sections} from "../api/account-sync";
const now=Date.UTC(2027,0,1,12,1),F=fixture.responses as Record<string,any>;
const ok=(data:unknown,at=now)=>({ok:true as const,data,updatedAt:at,stale:false});
function observation(){
 const core:Sections={basic:ok(F["user/basic"]),bars:ok({bars:{energy:live.energy,happy:live.happy,nerve:{current:0,maximum:60}}}),cooldowns:ok({cooldowns:live.cooldowns}),travel:ok({travel:{destination:"Torn",time_left:0}}),money:ok({money:{wallet:live.wallet,points:260,city_bank:{amount:50e6,profit:4.5e6,until:now/1000+live.bankHours*3600}}})};
 const defs=structuredClone(F["torn/stocks"]);defs.stocks[0].market.price=live.symPrice;
 const oc=structuredClone(F["user/organizedcrime"]);oc.organizedCrime.ready_at=now/1000+live.organizedHours*3600;
 const edu=structuredClone(F["user/education"]);edu.education.current.until=now/1000+live.educationHours*3600;
 const extra:Sections={itemCatalogue:ok({items:[...F["torn/items"].items,...live.candy.map(x=>({id:x.id,name:x.name,type:"Candy",is_tradable:true}))]}),stocks:ok(F["user/stocks"]),stockCatalogue:ok(defs),education:ok(edu),educationCatalogue:ok(F["torn/education"]),organizedcrime:ok(oc),refills:ok({refills:{energy:false,nerve:false}}),museumCatalogue:ok(F["torn/museum"])};
 for(const c of ["Candy","Booster","Drug"])extra["inventory:"+c]=ok({inventory:c==="Candy"?live.candy:[],schemaRecognised:true,truncated:false,timestamp:now/1000});
 extra["quote:197"]=ok({cacheTimestamp:now/1000-76*60,lowestListingPrice:65000,lowestListingQuantity:10});
 return {core,extra};
}
describe("RC6 live account regressions",()=>{
 it("reserves stacked energy, excludes full refills and future events from Now",()=>{
  const {core,extra}=observation(),g=deriveJumpGuide(core,extra,{target:live.jumpTarget},now),q=deriveActionQueue(core,extra,g,now);
  expect(derivePlannerTasks(core,extra,now).some(t=>t.id==="refill:energy")).toBe(false);
  expect(q.some(a=>a.id==="energy"||a.id==="refill:energy")).toBe(false);
  expect(primaryAction(q,g)?.id).toBe("jump");
  for(const id of ["bank","education:completion","organized:ready:10"])expect(q.find(a=>a.id===id)?.phase).toBe("upcoming");
  expect(q.find(a=>a.id==="organized:item:10")?.phase).toBe("blocked");
  expect(deriveSignals(core,extra,DEFAULT_SETTINGS,{},g).some(s=>s.id==="energy"||s.id==="daily"||s.id==="refill:energy")).toBe(false);
 });
 it("never turns the 349 Bon Bons and 8 Lollipops into an infeasible checklist",()=>{
  const {core,extra}=observation(),g=deriveJumpGuide(core,extra,{target:live.jumpTarget},now);
  expect(g.stage).toBe("blocked");expect(g.ready).toBe(false);expect(g.supplies).toEqual([]);expect(g.forecast).toBeUndefined();
  expect(g.blocker).toMatchObject({kind:"capacity",budget:4637,missing:[{name:"Ecstasy",buy:1}]});
  expect(g.blocker?.verifiedGain).toBeLessThan(g.blocker?.requiredHappy??0);
  expect(g.alternative).toMatchObject({ecstasy:false,cost:0,target:6225,minutes:1440});
  const adopted=deriveJumpGuide(core,extra,{target:g.alternative!.target,ecstasy:false},now);
  expect(adopted.supplies.reduce((a,s)=>a+s.needed,0)).toBe(48);
  expect(adopted.cost).toBe(0);
 });
 it("selects a cheaper valid mix using quote depth and capacity; does not overspend",()=>{
  const candy={itemId:1,name:"Candy",happyGain:25,ownedQuantity:349,unitPrice:5,marketQuantity:500,source:"verified-game-reference" as const,category:"candy" as const,cooldownMinutes:30};
  const dvd={...candy,itemId:2,name:"Erotic DVD",happyGain:2500,ownedQuantity:0,unitPrice:2000000,marketQuantity:3,category:"booster" as const,cooldownMinutes:360};
  const plan=guidedMix([candy,dvd],5000,1440,0,4000000);
  expect(plan.feasible).toBe(true);expect(plan.cost).toBe(4000000);expect(plan.boosterCooldownMinutes).toBe(720);
  const blocked=guidedMix([candy,dvd],5000,1440,0,4637);
  expect(blocked.feasible).toBe(false);expect(blocked.gain).toBe(1200);expect(blocked.cost).toBe(0);
 });
 it("does not claim 100% for the incomplete Soldier merit",()=>{
  expect(rankTrackedHonors([live.soldier])[0]).toMatchObject({percent:99,remaining:2,effort:"50 energy minimum (25 per attack; retries excluded)"});
 });
 it("does not rank 274.55m capital as immediate; shows exact wallet shortfall",()=>{
  const {core,extra}=observation(),sym=stockPayoutCandidates(extra,core,now).find(x=>x.name==="SYM");
  expect(sym).toMatchObject({capital:274550000,walletGap:274545363,remainingShares:1000000});
  expect(moneyAdvice(core,extra,now).find(x=>x.id==="sym")?.priority).toBeLessThan(60);
  expect(deriveActionQueue(core,extra,deriveJumpGuide(core,extra,{},now),now).some(x=>x.id==="sym")).toBe(false);
 });
 it("protects collection items and accepts only actual fresh quote/shop sale reviews",()=>{
  const {core,extra}=observation();
  extra["inventory:Collectible"]=ok({schemaRecognised:true,truncated:false,inventory:[{id:503,name:"Fixture Trade Collectible",quantity:3}]});
  expect(ownedInventoryValues(extra,now).find(x=>x.id===503)?.protected).toBe(true);
  expect(deriveActionQueue(core,extra,deriveJumpGuide(core,extra,{},now),now).find(x=>x.id==="sell-review")).toBeUndefined();
 });
 it("describes independent sync controls without contradiction",()=>{
  expect(syncMode(DEFAULT_SETTINGS)).toBe("Automatic · active + jump checks");
  expect(syncMode({...DEFAULT_SETTINGS,jumpMonitoring:false})).toBe("Automatic · active tabs only");
  expect(syncMode({...DEFAULT_SETTINGS,backgroundSync:true})).toBe("Automatic · active + background");
  expect(syncMode({...DEFAULT_SETTINGS,autoSync:false,backgroundSync:true})).toBe("Automatic sync paused");
 });
 it("does not infer ready from offline data or persist fabricated gains/cost",()=>{
  const {core,extra}=observation();core.bars={ok:false,error:"Torn API unreachable"};
  expect(deriveJumpGuide(core,extra,{},now).stage).toBe("syncing");
  const record=sanitizeHistory("jump",{id:"observed-jump:123",createdAt:Date.now(),presetName:"Verified jump",energyBefore:1000,happyBefore:10050,targetHappy:10000,projectedHappy:10050,evidence:"gym-log",verifiedGymEnergy:1000});
  expect(record).toMatchObject({evidence:"gym-log",verifiedGymEnergy:1000,estimatedSpend:undefined});
 });
});
