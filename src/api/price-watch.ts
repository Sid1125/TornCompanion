import {body,rec,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
import {summarizeItemCatalogue} from "./item-catalogue";
import type {MarketPriceSummary} from "./market";
import type {GoalProfile} from "./goal-profile";
import type {JumpGuide} from "./jump-guide";
import {spendingCapacity} from "./travel-planning";
import type {ReminderSignal} from "./reminders";
const MIN=60000;
export interface WatchObservation {id:number;name:string;threshold?:number;price?:number;quantity?:number;at?:number;state:"tracking"|"unknown"|"above"|"unfunded"|"ready";detail:string}
export function watchObservations(core:Sections,extra:Sections,jump:JumpGuide,p:GoalProfile,now:number):WatchObservation[]{
 const catalog=fresh(extra.itemCatalogue,now,48*60*MIN)?summarizeItemCatalogue(body(extra.itemCatalogue)):[];
 const spend=spendingCapacity(core,jump,now,p.cashFloor);
 return p.watch.map(w=>{
  const name=catalog.find(i=>i.id===w.id)?.name,base={id:w.id,name:name??"Item #"+w.id,threshold:w.buyBelow};
  const q=extra["quote:"+w.id],v=body(q) as MarketPriceSummary|undefined,at=v?.cacheTimestamp===undefined?undefined:v.cacheTimestamp*1000;
  if(!name||!fresh(q,now,30*MIN)||at===undefined||at>now+5000||now-at>75*MIN||!(v?.lowestListingPrice!>0)||!(v?.lowestListingQuantity!>0))return {...base,state:"unknown",detail:"Recent catalogue and quantity-verified quote required."};
  const observed={...base,price:v!.lowestListingPrice,quantity:v!.lowestListingQuantity,at};
  if(w.buyBelow===undefined)return {...observed,state:"tracking",detail:"Tracking price; no alert threshold set."};
  if(v!.lowestListingPrice!>w.buyBelow)return {...observed,state:"above",detail:"Above your saved threshold."};
  if(spend.available===undefined||spend.available<v!.lowestListingPrice!)return {...observed,state:"unfunded",detail:"Threshold met, but one unit cannot be funded from verified cash after reserves."};
  const state=fresh(core.basic,now,6*MIN)&&fresh(core.travel,now,2*MIN)?rec(rec(rec(body(core.basic))?.profile)?.status)?.state:undefined;
  const t=rec(rec(body(core.travel))?.travel);
  if(state!=="Okay"||t?.destination!=="Torn"||t.time_left!==0)return {...observed,state:"unfunded",detail:"Threshold met; recent available-in-Torn status is required."};
  return {...observed,state:"ready",detail:"Listing snapshot meets threshold and one unit fits cash after reserves. Review manually; not guaranteed available."};
 });
}
export function watchSignals(rows:WatchObservation[],now:number):ReminderSignal[]{
 return rows.filter(r=>r.state==="ready"&&r.threshold!==undefined).map(r=>({id:"watch:"+r.id,label:r.name+" price meets saved threshold",dueAt:now,event:"watch:"+r.id+":"+r.threshold,ready:true,url:"https://www.torn.com/page.php?sid=ItemMarket#/market/view=search&itemID="+r.id}));
}
