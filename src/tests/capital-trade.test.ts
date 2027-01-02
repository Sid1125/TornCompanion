import {describe,it,expect} from "vitest";
import fixture from "../../fixtures/account.json";
import {capitalPlan,stockBudget} from "../api/capital-plan";
import {reviewTrade} from "../api/trade-review";
import {normalizeProfile,DEFAULT_PROFILE} from "../api/goal-profile";
import {deriveActionQueue} from "../api/action-queue";
import {watchObservations} from "../api/price-watch";
import {moneyAdvice} from "../api/recommendations";
import type {JumpGuide} from "../api/jump-guide";
import type {Sections} from "../api/account-sync";
const F=fixture.responses as Record<string,any>,now=fixture.fixtureTimestamp*1000;
const ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const paused:JumpGuide={stage:"paused",title:"Paused",detail:"",ready:false,energyTarget:1000,happyTarget:10000,supplies:[],warnings:[],steps:[]};
function base(){
 const core:Sections={basic:ok(F["user/basic"]),travel:ok({travel:{destination:"Torn",time_left:0}}),money:ok(F["user/money"]),bars:ok(F["user/bars"]),cooldowns:ok(F["user/cooldowns"])};
 const extra:Sections={itemCatalogue:ok(F["torn/items"]),museumCatalogue:ok(F["torn/museum"]),stocks:ok(F["user/stocks"]),stockCatalogue:ok(F["torn/stocks"]),"quote:206":ok({lowestListingPrice:840000,lowestListingQuantity:5,cacheTimestamp:now/1000}),"quote:41":ok({lowestListingPrice:10000,lowestListingQuantity:20,cacheTimestamp:now/1000})};
 return {core,extra};
}
describe("one wallet, explicit goal allocation",()=>{
 it("allocates jump and floor before wallet savings, then explicit stock funding without double counting",()=>{
  const {core,extra}=base(),stockId=F["torn/stocks"].stocks.find((x:any)=>x.acronym==="SYM").id;
  const p=normalizeProfile({focus:"money",cashFloor:10_000_000,walletTarget:20_000_000,stockGoal:stockId});
  const jump={...paused,stage:"buy" as const,cost:3_250_000};
  const r=capitalPlan(core,extra,jump,p,now);
  expect(r.base).toMatchObject({wallet:53_250_000,reserved:13_250_000,available:40_000_000});
  expect(r).toMatchObject({walletGoalReserve:10_000_000,walletGoalGap:0,beforeStock:30_000_000,stockReserve:30_000_000,discretionary:{available:0,reserved:53_250_000}});
  expect(stockBudget(r,stockId)).toBe(30_000_000);expect(stockBudget(r,999)).toBe(0);
  expect(r.stockGap).toBe(r.stock!.capital-30_000_000);expect(r.bank?.amount).toBe(50_000_000);
  expect(deriveActionQueue(core,extra,jump,now,p).some(x=>x.id==="goal:stock")).toBe(false);
  expect(watchObservations(core,extra,jump,{...p,watch:[{id:206,buyBelow:900000}]},now)[0].state).toBe("unfunded");
  expect(moneyAdvice(core,extra,now,jump,p.cashFloor,[],p).some(a=>a.id.startsWith("spread:"))).toBe(false);
 });
 it("keeps only the hard reserve when optional goals are switched off; default SYM isn't automatically earmarked",()=>{
  const {core,extra}=base();
  const p=normalizeProfile({cashFloor:1_000_000,walletTarget:40_000_000,stockGoal:999,protectGoals:false});
  expect(capitalPlan(core,extra,paused,p,now).discretionary.available).toBe(52_250_000);
  expect(capitalPlan(core,extra,paused,DEFAULT_PROFILE,now).discretionary.available).toBe(53_250_000);
 });
 it("unknown jump or explicit stock costs suppress spending; low wallet never becomes negative",()=>{
  const {core,extra}=base();
  expect(capitalPlan(core,extra,{...paused,stage:"blocked"},DEFAULT_PROFILE,now).discretionary.available).toBeUndefined();
  expect(capitalPlan(core,extra,paused,normalizeProfile({stockGoal:999}),now).discretionary.available).toBeUndefined();
  core.money=ok({money:{wallet:4637}});
  expect(capitalPlan(core,extra,{...paused,stage:"buy",cost:100_000},normalizeProfile({cashFloor:10000,walletTarget:50000}),now)).toMatchObject({walletGoalReserve:0,walletGoalGap:50000,discretionary:{available:0}});
 });
});
describe("trade break-even and price risk",()=>{
 it("computes same-listing loss and maximum quantity from fresh quote/depth/budget",()=>{
  const {core,extra}=base(),r=reviewTrade(core,extra,paused,DEFAULT_PROFILE,206,now,{source:"market",quantity:2});
  expect(r).toMatchObject({status:"scenario",maxQuantity:5,cost:1680000,fee:84000,netSale:1596000,profit:-84000,breakEven:884211,stressProfit:-243600});
  expect(reviewTrade(core,extra,paused,DEFAULT_PROFILE,206,now,{source:"market",quantity:6}).status).toBe("blocked");
  expect(reviewTrade(core,extra,paused,normalizeProfile({walletTarget:53_250_000}),206,now,{source:"market"})).toMatchObject({status:"blocked",maxQuantity:0});
 });
 it("separates catalogue shop availability and optional resale, rejects stale quotes, hospital and travel",()=>{
  const {core,extra}=base(),r=reviewTrade(core,extra,paused,DEFAULT_PROFILE,41,now,{source:"shop",quantity:2,resale:9000});
  expect(r).toMatchObject({status:"scenario",unitCost:2000,cost:4000,fee:900,netSale:17100,profit:13100,breakEven:2106,stressProfit:11390});
  expect(r.reason).toContain("unverified");
  extra["quote:41"]={...ok({lowestListingPrice:10000,lowestListingQuantity:20,cacheTimestamp:now/1000}),stale:true};
  expect(reviewTrade(core,extra,paused,DEFAULT_PROFILE,41,now,{source:"shop"}).status).toBe("unknown");
  core.travel=ok({travel:{destination:"Mexico",time_left:0}});
  expect(reviewTrade(core,extra,paused,DEFAULT_PROFILE,206,now,{source:"market"}).status).toBe("blocked");
 });
 it("never computes profit on owned items, never suggests protected inventory",()=>{
  const {core,extra}=base();
  extra["inventory:Other"]=ok({inventory:[{id:503,name:"Fixture Trade Collectible",quantity:3}],schemaRecognised:true,truncated:false});
  extra["quote:503"]=ok({lowestListingPrice:1400000,lowestListingQuantity:6,cacheTimestamp:now/1000});
  const p=normalizeProfile({keepIds:[503]});
  expect(reviewTrade(core,extra,paused,p,503,now,{source:"owned"})).toMatchObject({status:"blocked",protectedReason:"Personal keep list"});
  const r=reviewTrade(core,extra,paused,DEFAULT_PROFILE,503,now,{source:"owned"});
  expect(r).toMatchObject({status:"scenario",netSale:1330000});expect(r.profit).toBeUndefined();expect(r.breakEven).toBeUndefined();
 });
});
