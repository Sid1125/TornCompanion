import { body, num, rec, type Sections } from "./account-sync";
import { summarizeInventory } from "./inventory";
import { findVerifiedHappyItem } from "./happy-items";
import type { MarketPriceSummary } from "./market";
import { fresh } from "./life-planner";
export interface InventoryValue {id:number;name:string;category:string;quantity:number;catalogueValue?:number;quotedNet?:number;shopNet?:number;protected:boolean;reason:string;quoteTime?:number}
const tax=.05;
const LIQUID_CATEGORIES=["Flower","Plushie","Artifact","Other"] as const;
const safeCategories=new Set<string>(LIQUID_CATEGORIES);
function catalogueRows(extra:Sections){const rows=rec(body(extra.itemCatalogue))?.items;return Array.isArray(rows)?rows.map(rec):[];}
function museumIds(extra:Sections){
 const sets=rec(body(extra.museumCatalogue))?.museum;
 if(!Array.isArray(sets)||!sets.length||!sets.every(s=>{const items=rec(s)?.items;return Array.isArray(items)&&items.length>0&&items.every(i=>typeof i==="number"&&Number.isSafeInteger(i)&&i>0);}))return undefined;
 return new Set(sets.flatMap(s=>rec(s)!.items as number[]));
}
/** Conservatively reserve an observed own OC requirement, including last-known
 * data during transient failures; never infer another member's requirement. */
export function reservedInventoryIds(core:Sections,extra:Sections):number[]{
 const id=num(rec(rec(body(core.basic))?.profile)?.id),crime=rec(rec(body(extra.organizedcrime))?.organizedCrime);
 if(!id||!Number.isSafeInteger(id)||!["Recruiting","Planning"].includes(String(crime?.status))||!Array.isArray(crime?.slots))return [];
 return [...new Set(crime.slots.flatMap(raw=>{
   const slot=rec(raw),need=num(rec(slot?.item_requirement)?.id);
   return num(rec(slot?.user)?.id)===id&&need!==undefined&&Number.isSafeInteger(need)&&need>0?[need]:[];
 }))];
}
export function ownedInventoryValues(extra:Sections,now=Date.now(),keepIds:readonly number[]=[],requiredIds:readonly number[]=[]):InventoryValue[]{
 const keep=new Set(keepIds),required=new Set(requiredIds);
 const catalog=new Map((fresh(extra.itemCatalogue,now,48*3600_000)?catalogueRows(extra):[]).flatMap(r=>typeof r?.id==="number"?[[r.id,r]] as const:[])), museum=fresh(extra.museumCatalogue,now,48*3600_000)?museumIds(extra):undefined;
 const inventory=new Map<number,{name:string;category:string;quantity:number}>();
 for(const [key,section] of Object.entries(extra)){
   if(!key.startsWith("inventory:")||!fresh(section,now,30*60_000)||rec(section.data)?.schemaRecognised!==true||rec(section.data)?.truncated===true)continue;
   for(const row of summarizeInventory(section.data)){
     if(!row.id||row.quantity===undefined||!Number.isSafeInteger(row.quantity)||row.quantity<=0)continue;
     const prior=inventory.get(row.id),category=key.slice(10);
     inventory.set(row.id,{name:row.name,quantity:(prior?.quantity??0)+row.quantity,category});
   }
 }
 return [...inventory].flatMap(([id,item])=>{
   const c=catalog.get(id);const tradable=c?.is_tradable===true&&c?.is_masked!==true;
   const val=rec(c?.value), price=num(val?.market_price),q=extra["quote:"+id],quote=body(q) as MarketPriceSummary|undefined;
   const quoteTime=quote?.cacheTimestamp!==undefined?quote.cacheTimestamp*1000:undefined;
   const validQuote=fresh(q,now,30*60_000)&&quoteTime!==undefined&&quoteTime<=now&&now-quoteTime<=75*60_000&&(quote?.lowestListingPrice??0)>0;
   const shop=Array.isArray(val?.shops)?Math.max(0,...val.shops.map(s=>{const o=rec(s);return o?.country==="Torn"?(num(o.sell_price)??0):0;})):0;
   const protection=keep.has(id)||required.has(id)||!tradable||!safeCategories.has(item.category)||!!findVerifiedHappyItem(item.name)||!museum||museum.has(id);
   const reason=keep.has(id)?"Personal keep list":required.has(id)?"Observed own organized-crime requirement":!tradable?"Tradeability unavailable or restricted":!safeCategories.has(item.category)||findVerifiedHappyItem(item.name)?"Consumable or non-trade category":!museum?"Museum catalogue unavailable":museum.has(id)?"Collection material":"Reviewable personal stock";
   return [{id,...item,catalogueValue:price!==undefined&&price>0?price*item.quantity:undefined,
     quotedNet:tradable&&validQuote?Math.floor(quote!.lowestListingPrice!*item.quantity*(1-tax)):undefined,
     shopNet:tradable&&shop>0?shop*item.quantity:undefined,protected:protection,reason,quoteTime:validQuote?quoteTime:undefined}];
 }).sort((a,b)=>(b.quotedNet??b.catalogueValue??b.shopNet??0)-(a.quotedNet??a.catalogueValue??a.shopNet??0));
}
export function liquidationQuoteCandidates(extra:Sections,now=Date.now(),keepIds:readonly number[]=[]):number[]{
 return ownedInventoryValues(extra,now,keepIds).filter(x=>!x.protected&&(x.catalogueValue??0)>0).slice(0,3).map(x=>x.id);
}
/** Only explicitly parse a cash or named item payout, not passive or vague bonuses. */
export function parsePayout(description:unknown,catalogue:unknown[]):{cash?:number;itemId?:number;quantity?:number}|undefined{
 if(typeof description!=="string")return;
 const t=description.trim();
 const cash=t.match(/^\$((?:\d+|\d{1,3}(?:,\d{3})+))$/);
 if(cash){const n=Number(cash[1].replaceAll(",",""));if(Number.isSafeInteger(n)&&n>0)return {cash:n};}
 const item=t.match(/^(\d+)\s*[x×]\s*(.+)$/i);if(!item)return;
 const qty=Number(item[1]);if(!Number.isSafeInteger(qty)||qty<=0)return;
 const name=item[2].trim().toLowerCase(),exact=catalogue.map(rec).filter(x=>typeof x?.name==="string"&&x.name.toLowerCase()===name&&x.is_tradable===true);
 if(exact.length!==1||!num(exact[0]?.id))return;
 return {itemId:num(exact[0]?.id),quantity:qty};
}
export interface StockScenario {id:number;name:string;benefit:string;capital:number;remainingShares:number;ownedShares:number;totalTargetShares:number;incrementShares:number;days:number;cycleNet?:number;annualYield?:number;walletGap?:number;priceAt:number}
export function stockPayoutCandidates(extra:Sections,core:Sections,now=Date.now()):StockScenario[]{
 if(!fresh(extra.stocks,now,15*60_000)||!fresh(extra.stockCatalogue,now,15*60_000))return [];
 const priceAt=extra.stockCatalogue.updatedAt, defs=rec(extra.stockCatalogue.data)?.stocks,holds=rec(extra.stocks.data)?.stocks;
 if(!Array.isArray(defs)||!Array.isArray(holds))return [];
 const catalog=fresh(extra.itemCatalogue,now,48*3600_000)?catalogueRows(extra):[],wallet=fresh(core.money,now,10*60_000)?num(rec(rec(core.money.data)?.money)?.wallet):undefined;
 return defs.flatMap(raw=>{
   const d=rec(raw),id=num(d?.id),p=num(rec(d?.market)?.price),bonus=rec(d?.bonus),base=num(bonus?.requirement),days=num(bonus?.frequency);
   if(!id||!p||p<=0||!base||base<=0||!days||days<=0||bonus?.passive!==false||typeof bonus.description!=="string")return [];
   const existing=holds.map(rec).find(x=>x?.id===id),shares=existing?num(existing.shares):0;
   if(shares===undefined||shares<0||!Number.isSafeInteger(shares))return [];
   // Published block requirements double each increment. Estimate cost at observed price.
   const blocks=Math.floor(Math.log2(shares/base+1)),remainingShares=base*(2**(blocks+1)-1)-shares;
   if(!Number.isSafeInteger(remainingShares)||remainingShares<=0)return [];
   const capital=Math.ceil(remainingShares*p);if(!Number.isSafeInteger(capital)||capital<=0)return [];
   const parsed=parsePayout(bonus.description,catalog);
   let cycleNet=parsed?.cash;
   if(parsed?.itemId&&parsed.quantity){
     const q=extra["quote:"+parsed.itemId],v=body(q) as MarketPriceSummary|undefined,at=v?.cacheTimestamp===undefined?undefined:v.cacheTimestamp*1000;
     if(fresh(q,now,30*60_000)&&at!==undefined&&at<=now&&now-at<=75*60_000&&(v?.lowestListingPrice??0)>0&&(v?.lowestListingQuantity??0)>0)cycleNet=Math.floor(v!.lowestListingPrice!*parsed.quantity*(1-tax));
   }
   return [{id,name:String(d?.acronym??d?.name??"Stock"),benefit:bonus.description,capital,remainingShares,ownedShares:shares,totalTargetShares:shares+remainingShares,incrementShares:base*2**blocks,days,cycleNet,annualYield:cycleNet!==undefined?cycleNet/days*365/(base*2**blocks*p)*100:undefined,walletGap:wallet!==undefined?Math.max(0,capital-wallet):undefined,priceAt}];
 }).sort((a,b)=>(b.annualYield??-1)-(a.annualYield??-1)||a.capital-b.capital);
}
export function stockPayoutQuoteCandidates(extra:Sections,now=Date.now()):number[]{
 if(!fresh(extra.stockCatalogue,now,15*60_000)||!fresh(extra.itemCatalogue,now,48*3600_000))return [];
 const defs=rec(extra.stockCatalogue.data)?.stocks,holds=rec(body(extra.stocks))?.stocks;if(!Array.isArray(defs)||!Array.isArray(holds))return [];
 const catalog=catalogueRows(extra);
 const candidates=defs.flatMap(raw=>{
   const d=rec(raw),b=rec(d?.bonus),id=num(d?.id),p=num(rec(d?.market)?.price),base=num(b?.requirement),days=num(b?.frequency);
   if(b?.passive!==false||!id||!p||p<=0||!base||base<=0||!days||days<=0)return [];
   const payout=parsePayout(b.description,catalog);if(!payout?.itemId||!payout.quantity)return [];
   const row=catalog.find(x=>x?.id===payout.itemId),gross=num(rec(row?.value)?.market_price);
   if(!gross||gross<=0)return [];
   const h=holds.map(rec).find(x=>x?.id===id),owned=num(h?.shares)??0;
   if(owned<0)return [];
   const blocks=Math.floor(Math.log2(owned/base+1)),cost=(base*(2**(blocks+1)-1)-owned)*p,fullBlock=base*2**blocks*p;
   if(cost<=0||!Number.isFinite(cost))return [];
   // Catalogue estimates only select a small shortlist; actual displayed payout
   // yield requires a fresh market quote. Existing partial blocks get precedence.
   return [{id:payout.itemId,priority:owned>0?1:0,screen:gross*payout.quantity/days/fullBlock,cost}];
 }).sort((a,b)=>b.priority-a.priority||b.screen-a.screen||a.cost-b.cost);
 return [...new Set(candidates.map(c=>c.id))].slice(0,3);
}
