import {body,rec,num,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
import {capitalPlan} from "./capital-plan";
import {ownedInventoryValues,reservedInventoryIds} from "./portfolio-intelligence";
import type {GoalProfile} from "./goal-profile";
import type {JumpGuide} from "./jump-guide";
import type {MarketPriceSummary} from "./market";

const MAX_UNITS=10000,MIN=60_000;
const integer=(v:unknown):number|undefined=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0?v:undefined;
export type TradeSource="market"|"shop"|"owned";
export interface TradeInput {source:TradeSource;quantity?:number;resale?:number}
export interface TradeReview {
 itemId:number;name?:string;quote?:{price:number;quantity:number;at:number};shopBuy?:number;shopSell?:number;owned?:number;protectedReason?:string;
 source:TradeSource;unitCost?:number;quantity:number;maxQuantity?:number;resale?:number;cost?:number;netSale?:number;fee?:number;profit?:number;breakEven?:number;stressProfit?:number;
 walletAvailable?:number;status:"unknown"|"blocked"|"scenario";reason:string;
}
export function reviewTrade(core:Sections,extra:Sections,jump:JumpGuide,profile:GoalProfile,itemId:number,now:number,input:TradeInput):TradeReview{
 const result:TradeReview={itemId,source:input.source,quantity:input.quantity===undefined?1:input.quantity,status:"unknown",reason:"Recent verified item, quote and quantity required."};
 if(!integer(itemId))return result;
 const cat=fresh(extra.itemCatalogue,now,48*60*MIN)?rec(body(extra.itemCatalogue))?.items:undefined;
 const rows=Array.isArray(cat)?cat.map(rec).filter(r=>r?.id===itemId):[];
 if(rows.length!==1||typeof rows[0]?.name!=="string"||rows[0].is_tradable!==true||rows[0].is_masked===true)return {...result,reason:"Verified tradable, unmasked catalogue item required."};
 const item=rows[0],value=rec(item.value);result.name=item.name as string;
 const section=extra["quote:"+itemId],quote=body(section) as MarketPriceSummary|undefined;
 const at=quote?.cacheTimestamp===undefined?undefined:quote.cacheTimestamp*1000,price=integer(quote?.lowestListingPrice),depth=integer(quote?.lowestListingQuantity);
 if(fresh(section,now,15*MIN)&&at!==undefined&&at<=now&&now-at<=75*MIN&&price&&depth)result.quote={price,quantity:depth,at};
 const shops=Array.isArray(value?.shops)?value.shops.map(rec).filter(s=>s?.country==="Torn"):[];
 const buys=shops.flatMap(s=>integer(s?.buy_price)??[]),sells=shops.flatMap(s=>integer(s?.sell_price)??[]);
 result.shopBuy=buys.length?Math.min(...buys):undefined;result.shopSell=sells.length?Math.max(...sells):undefined;
 const owned=ownedInventoryValues(extra,now,profile.keepIds,reservedInventoryIds(core,extra)).find(r=>r.id===itemId);
 result.owned=owned?.quantity;result.protectedReason=owned?.protected?owned.reason:undefined;
 const availability=capitalPlan(core,extra,jump,profile,now).discretionary;
 result.walletAvailable=availability.available;
 const location=fresh(core.travel,now,2*MIN)?rec(rec(body(core.travel))?.travel):undefined, status=fresh(core.basic,now,6*MIN)?rec(rec(rec(body(core.basic))?.profile)?.status)?.state:undefined;
 if(status!=="Okay"||location?.destination!=="Torn"||location.time_left!==0)return {...result,status:"blocked",reason:"Recent available-in-Torn status required."};
 if(input.source==="owned"){
   if(owned?.protected)return {...result,status:"blocked",reason:"Protected item: "+owned.reason+"."};
   result.maxQuantity=owned?.quantity===undefined?undefined:Math.min(MAX_UNITS,owned.quantity);
 }else{
   const cost=input.source==="market"?result.quote?.price:result.shopBuy;
   result.unitCost=cost;
   if(!cost||availability.available===undefined)return {...result,reason:!cost?"Recent purchase price unavailable.":availability.reason};
   result.maxQuantity=Math.min(MAX_UNITS,Math.floor(availability.available/cost),input.source==="market"?result.quote!.quantity:MAX_UNITS);
 }
 if(result.maxQuantity===undefined)return {...result,reason:"Verified owned quantity unavailable."};
 const qty=integer(result.quantity);
 if(!qty||qty>result.maxQuantity)return {...result,status:"blocked",reason:result.maxQuantity===0?"No units fit the current funding or quantity limits.":"Quantity exceeds the observed limit ("+result.maxQuantity.toLocaleString()+")."};
 const resale=input.resale===undefined?result.quote?.price:integer(input.resale);
 if(!resale||!result.quote)return {...result,reason:"Recent market snapshot and a valid hypothetical resale price required."};
 const gross=resale*qty,cost=result.unitCost===undefined?undefined:result.unitCost*qty;
 if(!Number.isSafeInteger(gross)||cost!==undefined&&!Number.isSafeInteger(cost))return {...result,reason:"Scenario exceeds safe numeric bounds."};
 const fee=Math.ceil(gross/20),netSale=gross-fee;
 result.resale=resale;result.cost=cost;result.fee=fee;result.netSale=netSale;
 if(cost!==undefined){
   result.profit=netSale-cost;
   result.breakEven=Math.ceil(result.unitCost!/0.95);
   const stress=Math.floor(resale*0.9)*qty;result.stressProfit=stress-Math.ceil(stress/20)-cost;
 }
 result.status="scenario";result.reason=input.source==="shop"?"Catalogue shop price only; stock and purchase limits unverified.":input.source==="owned"?"Estimated sale proceeds only; cost basis unavailable.":"Purchase quantity at lowest observed listing; resale is hypothetical.";
 return result;
}
