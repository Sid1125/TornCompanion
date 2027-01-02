import { body, num, rec, type Sections } from "./account-sync";
import { buildDashboardSnapshot, remainingCooldownSeconds } from "./dashboard";
import { summarizeInventory } from "./inventory";
import { summarizeItemCatalogue } from "./item-catalogue";
import { VERIFIED_HAPPY_ITEMS, GUIDED_JUMP_CATEGORIES as JUMP_CATEGORIES } from "./happy-items";
import type { HappyItemOption } from "./happy-jump";
import { guidedMix } from "./guided-mix";
import { companyModifiers } from "./recommendations";
import { fresh } from "./life-planner";
import type { MarketPriceSummary } from "./market";
import {failureLabel} from "./request-governor";
import type { ActivityDay } from "./activity";

const MIN=60_000, HOUR=60*MIN, QUARTER=15*MIN, T="https://www.torn.com/";
import {jumpPreferences} from "./jump-preferences";
export {jumpPreferences} from "./jump-preferences";
export type {JumpPreferences} from "./jump-preferences";
export type JumpStage="paused"|"syncing"|"blocked"|"buy"|"stack"|"wait"|"prepare"|"ecstasy"|"train"|"complete"|"review";
export interface JumpSupply {name:string;owned:number;needed:number;buy:number;price?:number;id?:number;quoteAt?:number;quoteQuantity?:number}
export interface JumpBlocker {
 kind:"data"|"capacity"|"drug"|"funding"; budget?:number; requiredHappy?:number; verifiedGain?:number;
 quotedTotal?:number; shortfall?:number; missing:JumpSupply[];
 unknownQuotes?:string[]; categories?:string[];
}
export interface JumpGuide {
 stage:JumpStage; title:string; detail:string; url?:string; ready:boolean; energy?:number; happy?:number;
 energyTarget:number;happyTarget:number; drugSeconds?:number; boosterSeconds?:number; supplies:JumpSupply[];
 cost?:number; wallet?:number; blocker?:JumpBlocker; warnings:string[]; forecast?:{earliest:number;latest:number}; nextCheckAt?:number;
 alternative?:{target:number;ecstasy:boolean;cost:number;minutes:number}; shortfall?:number; resetAt?:number; observedAt?:number; inventoryAt?:number; steps:{label:string;detail:string;done:boolean}[];
}
export interface JumpRun {readyAt:number;resetAt:number;energy:number;happy:number;target:number;energyTarget:number;status:"active"|"complete"|"review"; gymEnergy?:number}
export function observedJumpRun(previous:JumpRun|undefined, guide:JumpGuide, extra:Sections, now:number):JumpRun|undefined{
 if(guide.stage==="paused")return undefined;
 const p=previous&&previous.target===guide.happyTarget&&previous.energyTarget===guide.energyTarget?previous:undefined;
 if(guide.stage==="train"&&guide.observedAt!==undefined&&guide.resetAt!==undefined&&guide.energy!==undefined&&guide.happy!==undefined){
   if(p?.status==="active"&&now<p.resetAt)return p;
   return {readyAt:guide.observedAt,resetAt:guide.resetAt,energy:guide.energy,happy:guide.happy,target:guide.happyTarget,energyTarget:guide.energyTarget,status:"active"};
 }
 if(!p)return undefined;
 if(p.status!=="active"&&now>p.resetAt+30*MIN)return undefined;
 // A drop alone never proves that gym training occurred. Correlate only
 // explicitly classified gym log entries in the observed elevated-happy window.
 if(p.status==="active"||p.status==="review"){
   const events=new Map<string,{at:number;energy?:number}>();
   for(const key of ["activityToday","activityYesterday"]){
     const r=extra[key];if(!fresh(r,now,65*MIN))continue;
     for(const e of (r.data as ActivityDay)?.events??[])if(e.kind==="gym"&&e.at>p.readyAt&&e.at<p.resetAt)events.set(key+":"+e.at+":"+e.energy,e);
   }
   const spent=[...events.values()].reduce((sum,e)=>sum+(e.energy??0),0);
   if(spent>=p.energy)return {...p,status:"complete",gymEnergy:spent};
   if(guide.energy!==undefined&&guide.energy<p.energy&&guide.observedAt!==undefined&&guide.observedAt>p.readyAt)return {...p,status:"review",gymEnergy:spent||undefined};
   if(now>=p.resetAt&&p.status==="active")return now<=p.resetAt+30*MIN?{...p,status:"review",gymEnergy:spent||undefined}:undefined;
 }
 if(p.status!=="active"&&guide.energy!==undefined&&guide.energy>=p.energyTarget&&guide.observedAt!==undefined&&guide.observedAt>p.readyAt)return undefined;
 return p;
}
export function withJumpRun(guide:JumpGuide,run:JumpRun|undefined):JumpGuide{
 if(!run||run.target!==guide.happyTarget||run.energyTarget!==guide.energyTarget||guide.stage==="train"||guide.stage==="paused"||guide.stage==="syncing"||run.status==="active")return guide;
 return {...guide,stage:run.status==="complete"?"complete":"review",title:run.status==="complete"?"Jump training logged":"Energy spent — review jump",detail:run.status==="complete"?`${run.gymEnergy?.toLocaleString()} energy recorded in gym logs during the jump window. Start the next cycle when you choose.`:"Energy decreased after training readiness. Gym logs have not yet verified the full jump.",ready:false,url:T+"gym.php",forecast:undefined,steps:guide.steps.map((s,i)=>i===4?{...s,done:run.status==="complete",detail:run.status==="complete"?"Verified gym log":"Check your gym results"}:i===1||i===3?{...s,done:true,detail:"Observed at jump readiness"}:s),nextCheckAt:undefined};
}
export function deriveJumpGuide(core:Sections,extra:Sections,raw:unknown,now=Date.now(),cashFloor=0):JumpGuide{
 const p=jumpPreferences(raw);
 const g:JumpGuide={stage:"syncing",title:"Checking Happy Jump",detail:"Waiting for fresh account data.",ready:false,energyTarget:p.energyTarget,happyTarget:p.target,supplies:[],warnings:[],steps:[]};
 const finish=(stage:JumpStage,title:string,detail:string,url?:string)=>({...g,stage,title,detail,url,ready:["prepare","ecstasy","train"].includes(stage)});
 if(!p.enabled)return finish("paused","Happy Jump paused","Guided jump reminders and monitoring are paused.");
 const snapshot=buildDashboardSnapshot(body(core.basic),body(core.bars),body(core.cooldowns));
 const bars=core.bars, cd=core.cooldowns, e=snapshot.bars.energy,h=snapshot.bars.happy,d=snapshot.cooldowns.drug,b=snapshot.cooldowns.booster;
 if(!fresh(bars,now,95_000)||!fresh(cd,now,95_000)||!e||!h||!d||!b){
   const explain=(r:Sections[string]|undefined,valid:boolean)=>!r?"not synced":!r.ok||r.stale?failureLabel(r):!valid?"incomplete response":"observation expired";
   const parts=[...(!fresh(bars,now,95_000)||!e||!h?["energy/happiness ("+explain(bars,!!e&&!!h)+")"]:[]),...(!fresh(cd,now,95_000)||!d||!b?["drug/booster cooldown ("+explain(cd,!!d&&!!b)+")"]:[])];
   return finish("syncing","Checking Happy Jump","Waiting for recent "+parts.join(" and ")+". Retry sync or review key permissions in Settings; no preparation advised yet.");
 }
 g.energy=e.current;g.happy=h.current;g.observedAt=bars.updatedAt;
 g.drugSeconds=remainingCooldownSeconds(d.seconds,cd.updatedAt,now);g.boosterSeconds=remainingCooldownSeconds(b.seconds,cd.updatedAt,now);
 const resetAt=(Math.floor(now/QUARTER)+1)*QUARTER, sameQuarter=Math.floor(bars.updatedAt/QUARTER)===Math.floor(now/QUARTER);
 g.resetAt=resetAt;
 const status=rec(rec(rec(body(core.basic))?.profile)?.status)?.state;
 const travel=rec(rec(body(core.travel))?.travel);
 if(!fresh(core.basic,now,6*MIN)||!fresh(core.travel,now,2*MIN)||typeof status!=="string"||typeof travel?.destination!=="string"||num(travel.time_left)===undefined)return finish("syncing","Checking Happy Jump","Recent verified player status and travel location are required; retry sync or check Basic/Travel permissions in Settings.");
 const stack=e.current>=p.energyTarget;
 const locationOk=status.toLowerCase()==="okay"&&travel.destination==="Torn"&&travel.time_left===0;
 const effectiveHappy=sameQuarter?h.current:Math.min(h.current,h.maximum);
 const finalHappy=stack&&effectiveHappy>=p.target;
 g.steps=[
 {label:"Supplies",detail:"Check inventory and required purchases",done:false},
 {label:"Stack energy",detail:`${e.current.toLocaleString()} / ${p.energyTarget.toLocaleString()} energy observed`,done:stack},
 {label:"Cooldowns & timing",detail:"Check drug / booster room and reset",done:false},
 {label:"Raise happiness",detail:`${effectiveHappy.toLocaleString()} / ${p.target.toLocaleString()} happy observed`,done:finalHappy},
 {label:"Train at gym",detail:"Train manually; wait for API evidence",done:false}];
 if(!locationOk){
   const arrival=num(travel.arrival_at),until=num(rec(rec(rec(body(core.basic))?.profile)?.status)?.until);
   const at=Math.max(arrival??0,until??0)*1000;
   if(at>now)g.nextCheckAt=at+5000;
   return finish("blocked","Happy Jump on hold","Player status: "+status+" · "+travel.destination+". Return to Torn and become available before preparing or training.",T+"page.php?sid=travel");
 }
 if(!sameQuarter&&h.current>h.maximum)return finish("syncing","Checking happiness after reset","A fresh happiness observation is needed after the quarter-hour reset.");
 if(finalHappy){
   g.steps[0]={label:"Supplies",detail:"No more items needed for the current observed target",done:true};
   g.steps[2]={label:"Timing",detail:"Current target observed; drug cooldown does not prevent gym training",done:true};
   // Don't claim an expired temporary happy value. A short window is urgent.
   if(resetAt-now<60_000&&h.current>h.maximum)g.warnings.push("Less than one minute before excess happiness resets. Check your current happy before any training.");
   const result=finish("train","Happy Jump Ready — train now","Energy and target happiness observed. Open the gym and train manually before excess happy resets.",T+"gym.php");
   if(resetAt-now<60_000&&h.current>h.maximum)return {...result,title:"Train only if time remains",ready:false};
   return result;
 }
 const rows=JUMP_CATEGORIES.flatMap(c=>summarizeInventory(body(extra["inventory:"+c])));
 const inventoryOk=JUMP_CATEGORIES.every(c=>{
   const r=extra["inventory:"+c], data=body(r), o=rec(data), ts=num(o?.timestamp);
   return fresh(r,now,16*MIN)&&o?.schemaRecognised===true&&o.truncated!==true&&ts!==undefined&&ts*1000<=now+5000&&now-ts*1000<=20*MIN&&summarizeInventory(data).every(i=>Number.isSafeInteger(i.id)&&Number.isSafeInteger(i.quantity)&&i.quantity!>=0);
 });
 if(!inventoryOk){
   const categories=JUMP_CATEGORIES.filter(c=>{const r=extra["inventory:"+c],o=rec(body(r)),ts=num(o?.timestamp);return !fresh(r,now,16*MIN)||o?.schemaRecognised!==true||o.truncated===true||ts===undefined||ts*1000>now+5000||now-ts*1000>20*MIN||summarizeInventory(body(r)).some(i=>!Number.isSafeInteger(i.id)||!Number.isSafeInteger(i.quantity)||i.quantity!<0);});
   g.blocker={kind:"data",missing:[],categories};
   return finish("syncing","Checking jump supplies","Recent, complete inventory needed: "+categories.join(", ")+". Torn caches inventory, so changes may take time to appear. "+categories.map(c=>{const r=extra["inventory:"+c];return c+": "+(!r?"not synced":!r.ok||r.stale?failureLabel(r):"timestamp, quantity or pagination incomplete");}).join(" · ")+"");
 }
 g.inventoryAt=Math.min(...JUMP_CATEGORIES.map(c=>num(rec(body(extra["inventory:"+c]))?.timestamp)!*1000));
 const catalogue=fresh(extra.itemCatalogue,now,26*HOUR)?summarizeItemCatalogue(body(extra.itemCatalogue)):[];
 const lookup=(name:string)=>{
   const owned=rows.filter(i=>i.name.toLowerCase()===name.toLowerCase());
   const id=owned[0]?.id??catalogue.find(i=>i.name.toLowerCase()===name.toLowerCase())?.id;
   const r=id===undefined?undefined:extra["quote:"+id], q=fresh(r,now,16*MIN)?r.data as MarketPriceSummary:undefined;
   const valid=!!q?.cacheTimestamp&&q.cacheTimestamp*1000<=now+5000&&now-q.cacheTimestamp*1000<=75*MIN&&!!q.lowestListingPrice&&!!q.lowestListingQuantity;
   return {id,quoteAt:valid?q!.cacheTimestamp!*1000:undefined,owned:owned.reduce((sum,r)=>sum+(r.quantity??0),0),price:valid?q!.lowestListingPrice:undefined,quantity:valid?q!.lowestListingQuantity:0};
 };
 const company=companyModifiers(fresh(extra.job,now,35*MIN)?body(extra.job):undefined,fresh(extra.jobpoints,now,20*MIN)?body(extra.jobpoints):undefined,fresh(extra.companies,now,26*HOUR)?body(extra.companies):undefined);
 // Do not rely on manually overridden candy multipliers or spend company
 // points automatically. Verified passive bonuses only; base booster cap.
 const items:HappyItemOption[]=VERIFIED_HAPPY_ITEMS.filter(i=>i.category==="candy"||i.category==="booster").flatMap(i=>{
   const l=lookup(i.name);return l.id!==undefined?[{itemId:l.id,name:i.name,happyGain:i.name==="Erotic DVD"&&company.dvd?5000:Math.floor(i.baseHappy*(i.category==="candy"&&company.grocery?1.1:1)),ownedQuantity:l.owned,unitPrice:l.price??0,marketQuantity:l.quantity,category:i.category,cooldownMinutes:i.cooldownMinutes,source:"verified-game-reference" as const}]:[];
 });
 const n=Math.max(0,Math.ceil((p.energyTarget-e.current)/250));
 // Temporary happy cannot be assumed to survive a multi-hour stack.
 const base=n>0||p.ecstasy&&g.drugSeconds!*1000>=resetAt-now?Math.min(effectiveHappy,h.maximum):effectiveHappy;
 const needsEcstasy=p.ecstasy&&base<p.target;
 const requirement=(name:string,needed:number):JumpSupply=>{
   const l=lookup(name);return {name,owned:l.owned,needed,buy:Math.max(0,needed-l.owned),id:l.id,quoteAt:l.quoteAt,quoteQuantity:l.quantity,price:l.price&&l.quantity!>=Math.max(0,needed-l.owned)?l.price:undefined};
 };
 const drugs=[requirement("Xanax",n),requirement("Ecstasy",needsEcstasy?1:0)].filter(x=>x.needed>0);
 const room=Math.max(0,1440-Math.ceil(b.seconds/60));
 const required=(happy:number,ecstasy:boolean)=>Math.max(0,(ecstasy?Math.ceil(p.target/2):p.target)-happy);
 const planNow=guidedMix(items,required(base,needsEcstasy),room,company.reduction);
 const futureBase=Math.min(base,h.maximum);
 const planFuture=guidedMix(items,required(futureBase,needsEcstasy),1440,company.reduction);
 // Long waits cross the reset. Do not carry temporary happiness forward.
 const instant=n===0&&(!needsEcstasy||d.seconds===0)&&planNow.feasible&&resetAt-now>=Math.min(12*MIN,Math.max(3*MIN,(120+planNow.count*3)*1000));
 const plan=instant?planNow:planFuture;
 const wallet=fresh(core.money,now,6*MIN)?num(rec(rec(body(core.money))?.money)?.wallet):undefined;g.wallet=wallet;
 const budget=Math.min(Math.max(0,(wallet??0)-Math.max(0,Number.isSafeInteger(cashFloor)?cashFloor:0)),p.cashLimit??Infinity);
 const missingDrugs=drugs.filter(x=>x.buy>0),drugCost=missingDrugs.every(x=>x.price!==undefined)?missingDrugs.reduce((a,x)=>a+x.buy*x.price!,0):undefined;
 const planSupplies=()=>[...drugs,...plan.amounts.map(a=>({...requirement(a.item.name,a.owned+a.buy),buy:a.buy,price:a.buy?a.item.unitPrice:undefined}))];
 const missingVerified=()=>planSupplies().filter(x=>x.buy>0);
 const unknownQuotes=items.filter(i=>i.ownedQuantity===0&&(!i.unitPrice||!i.marketQuantity)).map(i=>i.name);
 const alternative=()=>{
   const ec=requirement("Ecstasy",1),xan=requirement("Xanax",n);
   for(const useEcstasy of [false,true]){
     if(useEcstasy&&!p.ecstasy)continue;
     const reqs=[xan,...(useEcstasy?[ec]:[])].filter(x=>x.buy>0);
     if(reqs.some(x=>x.price===undefined))continue;
     const fixed=reqs.reduce((a,x)=>a+x.buy*x.price!,0);
     if(fixed>budget)continue;
     const mix=guidedMix(items,Math.max(0,Math.ceil(p.target/(useEcstasy?2:1))-futureBase),1440,company.reduction,budget-fixed);
     const target=Math.min(99999,(futureBase+mix.gain)*(useEcstasy?2:1));
     if(target>=1000&&target<p.target&&(!g.alternative||target>g.alternative.target))g.alternative={target,ecstasy:useEcstasy,cost:mix.cost+fixed,minutes:mix.boosterCooldownMinutes};
   }
 };
 if(!plan.feasible){g.blocker={kind:"capacity",budget:wallet===undefined?undefined:budget,requiredHappy:required(instant?base:futureBase,needsEcstasy),verifiedGain:plan.gain,missing:missingDrugs,unknownQuotes};alternative();g.nextCheckAt=now+15*MIN;return finish("blocked","Target not supported by verified supplies","Target needs "+required(instant?base:futureBase,needsEcstasy).toLocaleString()+" additional happy; verified supplies can provide only "+plan.gain.toLocaleString()+" within the conservative 24-hour booster limit. "+(unknownQuotes.length?"Some candidate prices or quantities are not verified; this is not proof that the target is impossible. ":"")+ (drugCost===undefined?" Missing verified drug supply: "+missingDrugs.filter(x=>x.price===undefined).map(x=>x.buy+"× "+x.name).join(" · ")+".":"")+" Compare fresh quotes or lower the target.",T+"page.php?sid=ItemMarket");}
 if(drugCost===undefined){g.blocker={kind:"drug",budget:wallet===undefined?undefined:budget,missing:missingVerified(),unknownQuotes};alternative();g.nextCheckAt=now+15*MIN;return finish("blocked","Missing verified drug supply",missingDrugs.filter(x=>x.price===undefined).map(x=>x.buy+"× "+x.name).join(" · ")+" missing or lacking a recent quote with sufficient quantity. Wait for sync or compare in Torn.",T+"page.php?sid=ItemMarket");}
 g.cost=plan.cost+drugCost;
 if(g.cost>budget){alternative();g.shortfall=wallet===undefined?undefined:g.cost-budget;g.blocker={kind:"funding",budget:wallet===undefined?undefined:budget,quotedTotal:g.cost,shortfall:g.shortfall,missing:missingVerified()};return finish("blocked","Jump supplies not funded",wallet===undefined?"Current wallet is unavailable.":("Quoted preparation costs $"+g.cost.toLocaleString()+"; available budget $"+budget.toLocaleString()+"; shortfall $"+(g.cost-budget).toLocaleString()+"."),T+"page.php?sid=ItemMarket");}
 g.supplies=planSupplies();
 const missing=g.supplies.filter(x=>x.buy>0);
 g.steps[0]={label:"Supplies",detail:missing.length?missing.map(x=>x.buy+"× "+x.name+" missing").join(" · "):"Required supplies in last complete inventory",done:!missing.length};
 // A conservative future window: 6–8 h per successful Xanax dose; the final
 // wait only applies when another drug (Ecstasy) is required. No OD forecast.
 const waits=Math.max(0,n-(needsEcstasy?0:1));
 const drugStart=now+(n>0||needsEcstasy?g.drugSeconds!:0)*1000;
 const boosterAt=now+Math.max(0,g.boosterSeconds!+plan.boosterCooldownMinutes*60-86400)*1000;
 const buffer=Math.min(12*MIN,Math.max(3*MIN,(120+g.supplies.filter(s=>s.name!=="Xanax").reduce((a,s)=>a+s.needed,0)*3)*1000));
 const align=(at:number)=>{const end=(Math.floor(at/QUARTER)+1)*QUARTER;return end-at<buffer?end+5000:at;};
 const earliest=align(Math.max(drugStart+waits*6*HOUR,boosterAt)),latest=align(Math.max(drugStart+waits*8*HOUR,boosterAt));
 g.forecast={earliest,latest};
 g.nextCheckAt=Math.min(earliest>now?earliest:now+5*MIN,g.drugSeconds!>0?now+g.drugSeconds!*1000+5000:d.seconds>0?now+35_000:Infinity);
 if(n>0)g.warnings.push("Forecast assumes successful manual Xanax doses as soon as each cooldown clears; excess energy stops natural regeneration. Overdose or delays change the window.");
 if(missing.length){const first=missing[0];return finish("buy","Prepare "+first.name,"Review "+first.buy+"× "+first.name+" manually at the quoted quantity and price; wait for inventory sync before progressing.",first.id!==undefined?T+"page.php?sid=ItemMarket#/market/view=search&itemID="+first.id:T+"page.php?sid=ItemMarket");}
 if(n>0){
   if(d.seconds>0)return finish("wait","Stacking — wait for drug cooldown","Next Xanax dose when the API confirms drug cooldown is clear.",T+"item.php");
   return finish("stack","Stack energy — Xanax available",`Use one Xanax manually if appropriate. ${n} successful dose${n===1?"":"s"} estimated from observed energy.`,T+"item.php");
 }
 if(needsEcstasy&&d.seconds>0)return finish("wait","Stack complete — wait for drug cooldown","Do not raise temporary happy before you can finish the jump.",T+"item.php");
 if(!planNow.feasible||b.seconds+plan.boosterCooldownMinutes*60>86400)return finish("wait","Stack complete — wait for booster room","The proposed supplies exceed the conservative 24-hour booster budget right now.",T+"item.php");
 if(resetAt-now<buffer){g.nextCheckAt=resetAt+5000;return finish("wait","Stack complete — wait for happy reset","Start just after the next quarter-hour reset to leave time to prepare and train.",T+"item.php");}
 g.steps[2]={label:"Cooldowns & timing",detail:"Required cooldown room and preparation window observed",done:true};
 g.warnings.push("Inventory can lag up to 15 minutes. Confirm actual items and cooldowns in Torn; prices and overdose outcomes are not guaranteed.");
 if(needsEcstasy&&effectiveHappy>=Math.ceil(p.target/2)){
   return finish("ecstasy","Happy Jump Ready","Pre-Ecstasy happiness, energy and cooldowns are ready. Use Ecstasy manually if appropriate; if Torn shows your target happy, train promptly. The guide will catch up on its next API observation.",T+"item.php");
 }
 const boosters=g.supplies.filter(s=>s.name!=="Xanax"&&s.name!=="Ecstasy").map(s=>`${s.needed}× ${s.name}`);
 return finish("prepare","Happy Jump Ready",`Use ${boosters[0]||"the required happiness items"} manually first. ${needsEcstasy?"Wait for the pre-Ecstasy happy target to be observed before using Ecstasy.":"Wait for target happy to be observed, then train."}`,T+"item.php");
}
