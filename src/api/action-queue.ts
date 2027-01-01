import {body,num,rec,type Sections} from "./account-sync";
import {buildDashboardSnapshot} from "./dashboard";
import {derivePlannerTasks,fresh} from "./life-planner";
import {ownedInventoryValues} from "./portfolio-intelligence";
import type {JumpGuide} from "./jump-guide";
import type {CompanionSettings} from "./account-settings";
export type Phase="now"|"next"|"upcoming"|"blocked"|"completed";
export type ActionView="jump"|"training"|"planner"|"finance"|"inventory"|"merits";
export interface CompanionAction {id:string;title:string;reason:string;phase:Phase;score:number;view:ActionView;url?:string;when?:number}
const T="https://www.torn.com/";
export function deriveActionQueue(core:Sections,extra:Sections,jump:JumpGuide,now=Date.now()):CompanionAction[]{
 const out:CompanionAction[]=[];
 const add=(a:CompanionAction)=>out.push(a);
 const snap=buildDashboardSnapshot(body(core.basic),body(core.bars),body(core.cooldowns));
 const state=rec(rec(rec(body(core.basic))?.profile)?.status)?.state,travel=rec(rec(body(core.travel))?.travel);
 const available=fresh(core.basic,now,6*60_000)&&fresh(core.travel,now,2*60_000)&&state==="Okay"&&travel?.destination==="Torn"&&travel.time_left===0;
 const energy=snap.bars.energy,nerve=snap.bars.nerve,stacked=!!energy&&energy.current>energy.maximum;
 const reserved=stacked||jump.stage!=="paused"&&jump.stage!=="complete"&&jump.stage!=="review";
 if(jump.stage!=="paused"&&jump.stage!=="syncing"){
  const phase:Phase=jump.stage==="complete"?"completed":jump.stage==="blocked"?"blocked":jump.stage==="wait"?"next":jump.stage==="review"?"next":"now";
  add({id:"jump",title:jump.title,reason:jump.detail,phase,score:jump.ready?120:stacked?110:87,view:"jump",url:jump.url,when:jump.forecast?.earliest});
 }
 if(fresh(core.bars,now,95_000)&&available){
  if(energy&&!reserved&&energy.current>=energy.maximum*.8)add({id:"energy",title:"Train available energy",reason:"Energy is near its natural cap; training manually preserves future regeneration.",phase:"now",score:85,view:"training",url:T+"gym.php"});
  if(nerve&&nerve.current>=nerve.maximum*.8)add({id:"nerve",title:"Review crimes",reason:"Nerve is near its natural cap. Choose a crime suitable for your experience.",phase:"now",score:78,view:"planner",url:T+"page.php?sid=crimes"});
 }
 for(const t of derivePlannerTasks(core,extra,now)){
  if(t.id==="refill:energy"&&reserved)continue;
  if(t.category==="organized"&&t.id.startsWith("organized:ready:")&&t.dueAt===undefined)continue;
  const delay=t.dueAt===undefined?undefined:t.dueAt-now;
  const phase:Phase=t.id.startsWith("organized:item:")||t.id==="education:idle"&&t.priority<60?"blocked":
    delay!==undefined&&delay>86400_000?"upcoming":delay!==undefined&&delay>0?"next":
    !available&&t.category!=="status"?"blocked":t.priority<60?"next":"now";
  add({id:t.id,title:t.title,reason:t.detail+(!available&&phase==="blocked"?" · Verify availability and location first.":""),phase,score:t.priority,view:t.category==="stock"?"finance":"planner",url:t.url,when:t.dueAt});
 }
 const m=fresh(core.money,now,6*60_000)?rec(rec(body(core.money))?.money):undefined;
 const bank=rec(m?.city_bank),until=num(bank?.until);
 if(until&&until>0)add({id:"bank",title:"Bank investment maturity",reason:"Existing capital remains locked until maturity. Confirm collection in Torn.",phase:until*1000>now+86400_000?"upcoming":until*1000>now?"next":available?"now":"next",score:until*1000<=now?95:35,view:"finance",url:T+"bank.php",when:until*1000});
 const wallet=num(m?.wallet),sale=ownedInventoryValues(extra,now).filter(x=>!x.protected&&(x.shopNet??x.quotedNet??0)>0);
 if(available&&wallet!==undefined&&sale.length)add({id:"sell-review",title:"Review sellable inventory",reason:sale.length+" unprotected item types with a shop value or fresh listing proxy. Verify demand and keep useful supplies.",phase:"next",score:wallet<100_000?89:55,view:"inventory",url:T+"item.php"});
 const ref=extra.refills,used=fresh(ref,now,15*60_000)?rec(rec(body(ref))?.refills):undefined;
 for(const k of ["energy","nerve"])if(used?.[k]===true)add({id:"used:"+k,title:k[0].toUpperCase()+k.slice(1)+" refill used today",reason:"Verified current refill status.",phase:"completed",score:1,view:"planner"});
 return out.sort((a,b)=>b.score-a.score||(a.when??Infinity)-(b.when??Infinity)||a.id.localeCompare(b.id));
}
export function primaryAction(queue:CompanionAction[],jump:JumpGuide){
 const j=queue.find(x=>x.id==="jump");
 return j&&jump.energy!==undefined&&jump.energy>=jump.energyTarget&&j.phase!=="completed"?j:queue.find(x=>x.phase==="now")??queue.find(x=>x.phase==="next")??queue.find(x=>x.phase==="blocked");
}
export function syncMode(s:CompanionSettings){
 return !s.autoSync?"Automatic sync paused":s.backgroundSync?"Automatic · active + background":s.jumpMonitoring&&s.notifications&&s.alerts.jump!==false?"Automatic · active + jump checks":"Automatic · active tabs only";
}
