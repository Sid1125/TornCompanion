import {describe,it,expect} from "vitest";
import fixture from "../../fixtures/account.json";
import live from "../../fixtures/rc6-live-observations.json";
import {DEFAULT_PROFILE,normalizeProfile} from "../api/goal-profile";
import {trainingDirection,goalProgress,fundingReview} from "../api/goal-intelligence";
import {watchObservations,watchSignals} from "../api/price-watch";
import {deriveActionQueue,primaryAction} from "../api/action-queue";
import {deriveJumpGuide,type JumpGuide} from "../api/jump-guide";
import {spendingCapacity} from "../api/travel-planning";
import {ownedInventoryValues,reservedInventoryIds} from "../api/portfolio-intelligence";
import {moneyAdvice} from "../api/recommendations";
import {reconcileReminders} from "../api/reminders";
import {DEFAULT_SETTINGS} from "../api/account-settings";
import type {Sections} from "../api/account-sync";
const F=fixture.responses as Record<string,any>,now=fixture.fixtureTimestamp*1000;
const ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const paused:JumpGuide={stage:"paused",title:"Paused",detail:"",ready:false,energyTarget:1000,happyTarget:10000,supplies:[],warnings:[],steps:[]};
function base(){
 const core:Sections=Object.fromEntries(["basic","bars","cooldowns","travel","money"].map(k=>[k,ok(structuredClone(F["user/"+k]))]));
 const extra:Sections=Object.fromEntries(["battlestats","gym","skills","stocks","refills"].map(k=>[k,ok(F["user/"+k])]));
 for(const [k,v] of [["itemCatalogue","items"],["stockCatalogue","stocks"],["gymCatalogue","gyms"],["museumCatalogue","museum"]])extra[k]=ok(F["torn/"+v]);
 core.travel=ok({travel:{destination:"Torn",time_left:0}});
 extra["honor:attacking"]=ok({honors:[{...live.soldier,current:2498}]});
 extra["quote:206"]=ok({cacheTimestamp:now/1000,lowestListingPrice:840000,lowestListingQuantity:5});
 return {core,extra};
}
describe("goal-aware priorities and guards",()=>{
 it("derives balanced or specialist direction from actual four stats and unlocked gym modifiers",()=>{
  const {extra}=base();
  expect(trainingDirection(extra,DEFAULT_PROFILE,now)).toMatchObject({stat:"defense",observed:21000,gym:"Fixture Next Gym",modifier:5});
  expect(trainingDirection(extra,{...DEFAULT_PROFILE,training:"dexterity"},now)).toMatchObject({stat:"dexterity",gym:"Fixture Gym",modifier:5.1,current:true});
  extra.battlestats={...ok(F["user/battlestats"]),stale:true};expect(trainingDirection(extra,DEFAULT_PROFILE,now)).toBeUndefined();
 });
 it("never overrides stacked jump or promotes an unaffordable stock goal",()=>{
  const {core,extra}=base(),p=normalizeProfile({focus:"money",cashFloor:100000});
  core.bars=ok({bars:{energy:{current:1000,maximum:100},happy:{current:5025,maximum:5025},nerve:{current:10,maximum:60}}});core.money=ok({money:{wallet:4637,points:260}});
  const jump={...paused,stage:"blocked" as const,energy:1000,title:"Jump blocked",detail:"Missing supplies"};
  const q=deriveActionQueue(core,extra,jump,now,p);expect(primaryAction(q,jump)?.id).toBe("jump");expect(q.some(x=>["energy","refill:energy","goal:stock"].includes(x.id))).toBe(false);
 });
 it("only offers a near merit review when energy is available and not reserved",()=>{
  const {core,extra}=base(),p=normalizeProfile({focus:"merits"});
  core.bars=ok({bars:{energy:{current:100,maximum:150},nerve:{current:0,maximum:60}}});
  expect(deriveActionQueue(core,extra,paused,now,p).find(x=>x.id==="goal:merit")?.reason).toContain("50 energy minimum");
  expect(deriveActionQueue(core,extra,{...paused,stage:"wait"},now,p).some(x=>x.id==="goal:merit")).toBe(false);
  extra["honor:attacking"]={...ok({honors:[live.soldier]}),stale:true};expect(deriveActionQueue(core,extra,paused,now,p).some(x=>x.id==="goal:merit")).toBe(false);
 });
 it("respects a personal wallet floor in the jump, market, stock and legacy money scenarios",()=>{
  const {core,extra}=base();core.money=ok({money:{wallet:53250000,city_bank:null}});
  expect(spendingCapacity(core,paused,now,50_000_000)).toMatchObject({wallet:53250000,available:3250000,reserved:50000000});
  expect(spendingCapacity(core,{...paused,stage:"buy",cost:2_000_000},now,50_000_000)).toMatchObject({available:1250000,reserved:52000000});
  expect(spendingCapacity(core,{...paused,stage:"buy"},now,50_000_000).available).toBeUndefined();
  const rows=moneyAdvice(core,extra,now,paused,50_000_000);
  expect(rows.find(x=>x.id==="sym")?.detail).toContain("cash shortfall");
 });
 it("uses explicit unknown not 0 for unobserved target progress",()=>{
  const {core,extra}=base(),p=normalizeProfile({focus:"money",walletTarget:100000000,statTarget:100000,dailyGymEnergy:200});
  const rows=goalProgress(core,extra,paused,p,now);expect(rows.find(x=>x.id==="stats")).toMatchObject({current:94000,target:100000,complete:false});
  expect(rows.find(x=>x.id==="dailyGym")).toMatchObject({current:undefined,complete:undefined});
  expect(goalProgress({}, {},paused,p,now).find(x=>x.id==="wallet")?.current).toBeUndefined();
 });
 it("protects user-pinned stock and suppresses it from funding review",()=>{
  const {core,extra}=base();const cat=structuredClone(F["torn/items"]);cat.items.push({id:999,name:"Fixture Reviewable",type:"Other",is_tradable:true,value:{market_price:1000,shops:[{country:"Torn",sell_price:500}]}});
  extra.itemCatalogue=ok(cat);extra["inventory:Other"]=ok({inventory:[{id:999,name:"Fixture Reviewable",quantity:4}],schemaRecognised:true,truncated:false});
  expect(ownedInventoryValues(extra,now).find(x=>x.id===999)).toMatchObject({protected:false,shopNet:2000});
  const p=normalizeProfile({focus:"money",keepIds:[999]});expect(ownedInventoryValues(extra,now,p.keepIds).find(x=>x.id===999)).toMatchObject({protected:true,reason:"Personal keep list"});
  expect(fundingReview(core,extra,paused,p,now).items.some(x=>x.id===999)).toBe(false);
  const id=F["user/basic"].profile.id;
  extra.organizedcrime=ok({organizedCrime:{status:"Planning",slots:[{user:{id},item_requirement:{id:999,is_available:true}},{user:{id:id+1},item_requirement:{id:998}}]}});
  expect(reservedInventoryIds(core,extra)).toEqual([999]);
  expect(ownedInventoryValues(extra,now,[],reservedInventoryIds(core,extra)).find(x=>x.id===999)).toMatchObject({protected:true,reason:"Observed own organized-crime requirement"});
  expect(fundingReview(core,extra,paused,DEFAULT_PROFILE,now).items.some(x=>x.id===999)).toBe(false);
  expect(reservedInventoryIds({},extra)).toEqual([]);
 });
});
describe("price watch conditional alerts",()=>{
 it("requires current quote, depth, threshold, budget and availability; tracking alone is silent",()=>{
  const {core,extra}=base(),p=normalizeProfile({watch:[{id:206,buyBelow:900000}]});
  expect(watchObservations(core,extra,paused,p,now)[0]).toMatchObject({state:"ready",price:840000,quantity:5});
  expect(watchSignals(watchObservations(core,extra,paused,p,now),now)[0]).toMatchObject({id:"watch:206",ready:true});
  expect(watchObservations(core,extra,paused,{...p,cashFloor:53250000},now)[0].state).toBe("unfunded");
  expect(watchObservations(core,extra,{...paused,stage:"blocked"},p,now)[0].state).toBe("unfunded");
  expect(watchSignals(watchObservations(core,extra,paused,normalizeProfile({watch:[{id:206}]}),now),now)).toEqual([]);
  extra["quote:206"]={...ok({cacheTimestamp:now/1000,lowestListingPrice:840000,lowestListingQuantity:5}),stale:true};
  expect(watchObservations(core,extra,paused,p,now)[0].state).toBe("unknown");
 });
 it("dedupes below-threshold quotes and rearms after a verified above-threshold observation",()=>{
  const {core,extra}=base(),p=normalizeProfile({watch:[{id:206,buyBelow:900000}]}),signals=watchSignals(watchObservations(core,extra,paused,p,now),now);
  const first=reconcileReminders({},signals,new Set(["watch:206"]),DEFAULT_SETTINGS,now);first["watch:206"].delivered=true;
  expect(reconcileReminders(first,signals,new Set(["watch:206"]),DEFAULT_SETTINGS,now+1000)["watch:206"].delivered).toBe(true);
  extra["quote:206"]=ok({cacheTimestamp:now/1000,lowestListingPrice:940000,lowestListingQuantity:5});
  expect(watchObservations(core,extra,paused,p,now)[0].state).toBe("above");
  expect(reconcileReminders(first,[],new Set(["watch:206"]),DEFAULT_SETTINGS,now)).toEqual({});
 });
});
