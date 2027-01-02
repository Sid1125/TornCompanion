import {chainStatus} from "./chain-status";
import {body,num,rec,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
import {buildDashboardSnapshot,formatDuration} from "./dashboard";
import {secondsUntilBarFull} from "./intelligence";
import type {JumpGuide} from "./jump-guide";
import type {CompanionAction} from "./action-queue";
import type {MarketPriceSummary} from "./market";
const MIN=60_000,HOUR=60*MIN;
export const TRAVEL_REFERENCE="https://wiki.torn.com/wiki/Traveling";
/** Published standard one-way durations and standard fees, checked Jan 2 2027.
 * Estimate conservatively using twice the published fee. Do not infer perks,
 * foreign inventory, waiting time, sale execution or a personal flight price. */
export const STANDARD_TRIPS:Readonly<Record<string,{minutes:number;fee:number}>>={
 Mexico:{minutes:24,fee:6500},"Cayman Islands":{minutes:33,fee:10000},Canada:{minutes:39,fee:9000},Hawaii:{minutes:127,fee:11000},
 "United Kingdom":{minutes:151,fee:18000},Argentina:{minutes:158,fee:21000},Switzerland:{minutes:166,fee:27000},Japan:{minutes:213,fee:32000},
 China:{minutes:229,fee:35000},"United Arab Emirates":{minutes:257,fee:32000},"South Africa":{minutes:282,fee:40000}
};
export interface SpendingCapacity {wallet?:number;reserved?:number;available?:number;reason:string}
export function spendingCapacity(core:Sections,jump:JumpGuide,now:number,cashFloor=0):SpendingCapacity{
 const floor=Number.isSafeInteger(cashFloor)&&cashFloor>0?cashFloor:0;
 const wallet=fresh(core.money,now,6*MIN)?num(rec(rec(body(core.money))?.money)?.wallet):undefined;
 if(wallet===undefined||wallet<0)return {reason:"Recent wallet unavailable."};
 if(jump.stage==="paused"||jump.stage==="complete"||jump.stage==="review"||jump.stage==="train"&&jump.ready)return {wallet,reserved:floor,available:Math.max(0,wallet-floor),reason:floor?"Personal wallet reserve retained.":"No pending quoted jump purchases."};
 if(jump.cost!==undefined&&Number.isFinite(jump.cost)&&jump.cost>=0){
  return {wallet,reserved:jump.cost+floor,available:Math.max(0,wallet-jump.cost-floor),reason:"Reserve the quoted pending Happy Jump purchases."+(floor?" Personal wallet reserve retained.":"")};
 }
 return {wallet,reason:"Pending jump budget cannot be verified; spendable cash beyond that goal is unknown."};
}
export function tripConflicts(core:Sections,jump:JumpGuide,queue:CompanionAction[],minutes:number,now:number):string[]{
 const warnings:string[]=[];
 const end=now+minutes*MIN;
 const b=core.bars,snap=buildDashboardSnapshot(undefined,fresh(b,now,95_000)?body(b):undefined,undefined);
 const energy=snap.bars.energy,chain=chainStatus(core,now);
 if(chain.state==="active"&&chain.until<=end)warnings.push("Own faction chain timer overlaps the trip; check faction commitments.");
 if(energy&&energy.current>energy.maximum)warnings.push("Stacked energy is reserved for training; travel may delay the jump.");
 if(jump.ready)warnings.push("Happy Jump is ready; travel may interrupt the current window.");
 else if(jump.forecast&&jump.forecast.earliest<=end)warnings.push("Your estimated jump window overlaps the trip.");
 if(fresh(b,now,95_000))for(const k of ["energy","nerve"] as const){
  const x=snap.bars[k];if(!x||x.current>x.maximum||!x.increment||!x.interval)continue;
  const full=secondsUntilBarFull({...x,increment:x.increment,interval:x.interval});
  if(full!==undefined&&now+Math.max(0,full*1000-(now-b.updatedAt))<=end)warnings.push(k[0].toUpperCase()+k.slice(1)+" may reach its cap during this trip.");
 }
 for(const a of queue)if(a.when!==undefined&&a.when>now&&a.when<=end&&/^(education|mission|organized|bank|stock|status):|^bank$/.test(a.id))
  warnings.push(a.title+" falls within the estimated trip.");
 return [...new Set(warnings)];
}
/** In-flight scheduled duration from own fresh API timestamps; not a
 * completed trip or proof that the same method will be available next trip. */
export function observedFlight(core:Sections,now:number){
 const t=fresh(core.travel,now,2*MIN)?rec(rec(body(core.travel))?.travel):undefined;
 const depart=num(t?.departed_at),arrive=num(t?.arrival_at),left=num(t?.time_left);
 if(!t||typeof t.destination!=="string"||typeof t.method!=="string"||!["Standard","Airstrip","Business","Business Class","Private","Private Jet"].includes(t.method)||depart===undefined||arrive===undefined||left===undefined||left<=0||depart*1000>now+5000||arrive<=depart||arrive-depart>24*3600||arrive*1000<now)return;
 return {destination:t.destination,method:t.method,minutes:(arrive-depart)/60,departAt:depart*1000,arrivalAt:arrive*1000};
}
export interface TravelScenario {itemId:number;name:string;destination:string;roundTripMinutes:number;flightAllowance:number;quantity:number;buyPrice:number;listingPrice:number;cost:number;net:number;perHour:number;quoteAt:number;quoteQuantity:number;breakEven:number;stressNet:number;stressPerHour:number;warnings:string[]}
export function travelScenarios(core:Sections,extra:Sections,jump:JumpGuide,queue:CompanionAction[],now:number,cashFloor=0,spendingOverride?:SpendingCapacity):{rows:TravelScenario[];reason:string;capacity?:number;spending:SpendingCapacity}{
 const spending=spendingOverride??spendingCapacity(core,jump,now,cashFloor),t=fresh(core.travel,now,2*MIN)?rec(rec(body(core.travel))?.travel):undefined,status=fresh(core.basic,now,6*MIN)?rec(rec(rec(body(core.basic))?.profile)?.status):undefined;
 const result=(reason:string,capacity?:number,rows:TravelScenario[]=[])=>({rows,reason,capacity,spending});
 if(t?.destination!=="Torn"||t.time_left!==0||status?.state!=="Okay")return result("Start-of-trip scenarios require recent available-in-Torn status.");
 if(spending.available===undefined)return result(spending.reason);
 const travel=fresh(extra.travelinventory,now,15*MIN)?rec(rec(body(extra.travelinventory))?.travelinventory):undefined,slots=travel?.inventory;
 const capacity=Array.isArray(slots)&&slots.length>0&&slots.every(s=>rec(s)&&Object.hasOwn(rec(s)!,"item"))?slots.filter(s=>rec(s)?.item===null).length:undefined;
 if(capacity===undefined||capacity<=0)return result(capacity===0?"No observed free travel slots.":"Free travel slots unavailable.",capacity);
 if(!fresh(extra.itemCatalogue,now,48*HOUR))return result("Item catalogue unavailable or stale.",capacity);
 const cat=rec(body(extra.itemCatalogue))?.items;if(!Array.isArray(cat))return result("Item catalogue schema unavailable.",capacity);
 const rows:TravelScenario[]=[];
 for(const raw of cat){
  const item=rec(raw),id=num(item?.id),val=rec(item?.value);
  if(!id||typeof item?.name!=="string"||item.is_tradable!==true||!["Flower","Plushie"].includes(String(item.type))||!Array.isArray(val?.shops))continue;
  const r=extra["quote:"+id];if(!fresh(r,now,30*MIN))continue;
  const quote=body(r) as MarketPriceSummary,at=quote?.cacheTimestamp===undefined?undefined:quote.cacheTimestamp*1000,price=quote?.lowestListingPrice;
  if(!at||at>now+5000||now-at>75*MIN||price===undefined||price<=0||!quote.lowestListingQuantity)continue;
  for(const rawShop of val.shops){
   const shop=rec(rawShop),destination=shop?.country,buy=num(shop?.buy_price);
   if(typeof destination!=="string"||!Object.hasOwn(STANDARD_TRIPS,destination)||!buy||buy<=0)continue;
   const ref=STANDARD_TRIPS[destination],flightAllowance=ref.fee*2;
   const quantity=Math.min(capacity,Math.floor((spending.available-flightAllowance)/buy));
   if(quantity<=0)continue;
   const cost=flightAllowance+quantity*buy,net=Math.floor(quantity*price*.95)-cost,roundTripMinutes=ref.minutes*2;
   if(net<=0)continue;
   rows.push({itemId:id,name:item.name,destination,roundTripMinutes,flightAllowance,quantity,buyPrice:buy,listingPrice:price,cost,net,perHour:net/(roundTripMinutes/60),quoteAt:at,quoteQuantity:quote.lowestListingQuantity!,breakEven:Math.ceil(cost/(quantity*.95)),stressNet:Math.floor(quantity*price*.9*.95)-cost,stressPerHour:(Math.floor(quantity*price*.9*.95)-cost)/(roundTripMinutes/60),warnings:tripConflicts(core,jump,queue,roundTripMinutes,now)});
  }
 }
 rows.sort((a,b)=>a.warnings.length-b.warnings.length||b.stressPerHour-a.stressPerHour||b.perHour-a.perHour);
 return result(rows.length?"Conditional standard-flight comparisons; foreign stock and resale are unverified.":"No wallet-funded positive scenario with recent quoted flower/plushie prices.",capacity,rows.slice(0,6));
}
