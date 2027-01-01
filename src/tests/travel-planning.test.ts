import {describe,it,expect} from "vitest";
import {spendingCapacity,travelScenarios,tripConflicts} from "../api/travel-planning";
import type {JumpGuide} from "../api/jump-guide";
import type {Sections} from "../api/account-sync";
const now=Date.UTC(2027,0,1,12,1),ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const paused:JumpGuide={stage:"paused",title:"Paused",detail:"",ready:false,energyTarget:1000,happyTarget:10000,supplies:[],warnings:[],steps:[]};
const base=()=>{
 const core:Sections={money:ok({money:{wallet:100000}}),basic:ok({profile:{status:{state:"Okay"}}}),travel:ok({travel:{destination:"Torn",time_left:0}}),bars:ok({bars:{energy:{current:1000,maximum:100},nerve:{current:5,maximum:60}}})};
 const extra:Sections={travelinventory:ok({travelinventory:{inventory:Array.from({length:6},()=>({item:null}))}}),itemCatalogue:ok({items:[{id:1,name:"Flower fixture",type:"Flower",is_tradable:true,value:{shops:[{country:"Mexico",buy_price:100}]}}]}),"quote:1":ok({cacheTimestamp:now/1000,lowestListingPrice:5000,lowestListingQuantity:100})};
 return {core,extra};
};
describe("conditional travel scenarios",()=>{
 it("bounds quantity by actual slots and available wallet; labels conditional net estimate",()=>{
  const {core,extra}=base(),r=travelScenarios(core,extra,paused,[],now);
  expect(r.rows[0]).toMatchObject({quantity:6,destination:"Mexico",roundTripMinutes:48,flightAllowance:13000,buyPrice:100,listingPrice:5000,cost:13600,net:14900});
  expect(r.rows[0].warnings.join(" ")).toContain("Stacked energy");
  expect(r.reason).toContain("foreign stock and resale are unverified");
  core.money=ok({money:{wallet:4637}});expect(travelScenarios(core,extra,paused,[],now).rows).toEqual([]);
 });
 it("protects jump cash and excludes unknown budgets, stale quotes, and unavailable status",()=>{
  const {core,extra}=base();const jump={...paused,stage:"buy" as const,cost:95000};
  expect(spendingCapacity(core,jump,now)).toMatchObject({wallet:100000,reserved:95000,available:5000});
  expect(travelScenarios(core,extra,jump,[],now).rows).toEqual([]);
  expect(spendingCapacity(core,{...jump,cost:undefined},now).available).toBeUndefined();
  extra["quote:1"]=ok({cacheTimestamp:now/1000-4600,lowestListingPrice:5000,lowestListingQuantity:100});
  expect(travelScenarios(core,extra,paused,[],now).rows).toEqual([]);
  core.basic=ok({profile:{status:{state:"Hospital"}}});
  expect(travelScenarios(core,extra,paused,[],now).reason).toContain("available-in-Torn");
 });
 it("warns when a jump window conflicts with a trip",()=>{
  const {core}=base();expect(tripConflicts(core,{...paused,stage:"wait",forecast:{earliest:now+60_000,latest:now+180_000}},[],48,now).join(" ")).toContain("jump window overlaps");
 });
});
