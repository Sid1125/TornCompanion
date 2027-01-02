import {chainStatus} from "./chain-status";
import {crimeStatRows,observedSuccessScore} from "./crime-stats";
import {body,num,rec,type Sections} from "./account-sync";
import {buildDashboardSnapshot} from "./dashboard";
import {derivePlannerTasks,fresh,educationPlan} from "./life-planner";

import type {JumpGuide} from "./jump-guide";
import {DEFAULT_PROFILE,type GoalProfile} from "./goal-profile";
import {capitalPlan} from "./capital-plan";
import {trainingDirection,fundingReview,preferredCrime} from "./goal-intelligence";
import {detailedHonors,detailedMedals,rankTrackedHonors} from "./recommendations";
import type {CompanionSettings} from "./account-settings";
export type Phase="now"|"next"|"upcoming"|"blocked"|"completed";
export type ActionView="jump"|"training"|"planner"|"finance"|"inventory"|"merits";
export interface CompanionAction {id:string;title:string;reason:string;phase:Phase;score:number;view:ActionView;url?:string;when?:number}
const T="https://www.torn.com/";
export function deriveActionQueue(core:Sections,extra:Sections,jump:JumpGuide,now=Date.now(),profile:GoalProfile=DEFAULT_PROFILE):CompanionAction[]{
 const out:CompanionAction[]=[];
 const add=(a:CompanionAction)=>out.push(a);
 const snap=buildDashboardSnapshot(body(core.basic),body(core.bars),body(core.cooldowns));
 const state=rec(rec(rec(body(core.basic))?.profile)?.status)?.state,travel=rec(rec(body(core.travel))?.travel);
 const available=fresh(core.basic,now,6*60_000)&&fresh(core.travel,now,2*60_000)&&state==="Okay"&&travel?.destination==="Torn"&&travel.time_left===0;
 const energy=snap.bars.energy,nerve=snap.bars.nerve,stacked=!!energy&&energy.current>energy.maximum;
 const capital=capitalPlan(core,extra,jump,profile,now);
 const direction=trainingDirection(extra,profile,now),crime=preferredCrime(extra,now);
 const crimeReview=fresh(core.bars,now,95_000)&&nerve?crimeStatRows(extra,now,nerve.current).filter(r=>r.review).sort((a,b)=>observedSuccessScore(b.review!.total,b.review!.success)-observedSuccessScore(a.review!.total,a.review!.success)||b.review!.total-a.review!.total)[0]?.review:undefined;
 const reserved=stacked||jump.stage!=="paused"&&jump.stage!=="complete"&&jump.stage!=="review";
 if(jump.stage!=="paused"&&jump.stage!=="syncing"){
  const phase:Phase=jump.stage==="complete"?"completed":jump.stage==="blocked"?"blocked":jump.stage==="wait"?"next":jump.stage==="review"?"next":"now";
  add({id:"jump",title:jump.title,reason:jump.detail,phase,score:jump.ready?120:stacked?110:87,view:"jump",url:jump.url,when:jump.forecast?.earliest});
 }
 if(fresh(core.bars,now,95_000)&&available){
  if(energy&&!reserved&&energy.current>=energy.maximum*.8)add({id:"energy",title:"Train available energy",reason:"Energy is near its natural cap; training manually preserves future regeneration."+(direction&&profile.focus==="training"?" "+direction.stat[0].toUpperCase()+direction.stat.slice(1)+" fits your "+profile.training+" preference.":""),phase:"now",score:85,view:"training",url:T+"gym.php"});
  if(nerve&&nerve.current>=nerve.maximum*.8)add({id:"nerve",title:"Review crimes",reason:"Nerve is near its natural cap. Choose a crime suitable for your experience."+(crimeReview&&profile.focus==="activities"?" Previously attempted "+crimeReview.name+" ("+crimeReview.nerve+" nerve); check current requirements manually.":crime&&profile.focus==="activities"?" Highest observed crime skill: "+crime.name+" "+crime.level+" (not success odds).":""),phase:"now",score:78,view:"planner",url:T+"page.php?sid=crimes"});
 }
 const chain=chainStatus(core,now);
 if(available&&chain.state==="active"&&chain.until-now<=120_000)add({id:"chain",title:"Review faction chain timer",reason:"Fresh own-faction chain timer approaching expiry; verify in Torn."+(reserved?" Do not spend reserved training energy.":""),phase:"now",score:92,view:"planner",url:T+"factions.php?step=your",when:chain.until});
 const tasks=derivePlannerTasks(core,extra,now);
 for(const t of tasks){
  if(t.id==="refill:energy"&&reserved)continue;
  if(t.category==="organized"&&t.id.startsWith("organized:ready:")&&t.dueAt===undefined)continue;
  const delay=t.dueAt===undefined?undefined:t.dueAt-now;
  let phase:Phase=t.id.startsWith("organized:item:")||t.id==="education:idle"&&t.priority<60?"blocked":
    delay!==undefined&&delay>86400_000?"upcoming":delay!==undefined&&delay>0&&!(t.category==="mission"&&delay<=3600_000&&available)?"next":
    !available&&t.category!=="status"?"blocked":t.priority<60?"next":"now";
  let reason=t.detail;
  if(t.id==="education:idle"){
    const ep=fresh(extra.education,now,30*60_000)&&fresh(extra.educationCatalogue,now,48*3600_000)?educationPlan(body(extra.education),body(extra.educationCatalogue)):undefined;
    const budget=capital.discretionary.available,c=ep?.eligible.find(c=>budget!==undefined&&c.cost<=budget);
    if(!c){phase="blocked";reason=budget===undefined?"Education funding unknown; "+capital.discretionary.reason:ep?.eligible.length?"Eligible courses exceed unreserved cash; preserve pending goals.":"Recent catalogue and verified eligible course needed.";}
    else {reason="Eligible: "+c.name+" · $"+c.cost.toLocaleString()+" base cost within unreserved cash. Verify actual enrollment; "+capital.discretionary.reason;if(!available)phase="blocked";}
  }
  if(t.id.startsWith("organized:ready:")&&tasks.some(x=>x.id==="organized:item:"+t.id.slice("organized:ready:".length))){phase=delay!==undefined&&delay>86400_000?"upcoming":"blocked";reason+=" · Required personal item missing; resolve first.";}
  if(t.category==="mission"&&delay!==undefined&&delay<=0){phase="blocked";reason="Deadline elapsed; verify actual contract status. No completion inferred.";}
  add({id:t.id,title:t.title,reason:reason+(!available&&phase==="blocked"?" · Verify availability and location first.":""),phase,score:t.priority,view:t.category==="stock"?"finance":"planner",url:t.url,when:t.dueAt});
 }
 const m=fresh(core.money,now,6*60_000)?rec(rec(body(core.money))?.money):undefined;
 const bank=rec(m?.city_bank),until=num(bank?.until);
 if(until&&until>0)add({id:"bank",title:"Bank investment maturity",reason:"Existing capital remains locked until maturity. Confirm collection in Torn.",phase:until*1000>now+86400_000?"upcoming":until*1000>now?"next":available?"now":"next",score:until*1000<=now?95:35,view:"finance",url:T+"bank.php",when:until*1000});
 const wallet=num(m?.wallet),funding=fundingReview(core,extra,jump,profile,now),sale=funding.items;
 if(available&&wallet!==undefined&&sale.length)add({id:"sell-review",title:"Review sellable inventory",reason:sale.length+" unprotected item types with a shop value or fresh listing proxy. Verify demand and keep useful supplies."+(funding.walletGap?" Wallet target shortfall $"+funding.walletGap.toLocaleString()+".":""),phase:profile.focus==="money"&&((funding.goalGap??0)>0||(funding.walletGap??0)>0||wallet<100_000)?"now":"next",score:wallet<100_000?89:55,view:"inventory",url:T+"item.php"});
 const jumpAction=out.find(a=>a.id==="jump");
 if(jumpAction?.phase==="blocked"&&jump.blocker?.kind==="funding"&&available&&sale.length){
   jumpAction.reason+=" Review "+sale.length+" unprotected item types to raise cash without spending stacked energy; listing value is not guaranteed.";
   // Keep the jump prominently blocked; the inventory action remains a manual review.
   const sell=out.find(a=>a.id==="sell-review");if(sell){sell.phase="now";sell.score=96;sell.reason="Possible funding source for the blocked Happy Jump. "+sell.reason;}
 }
 if(profile.focus==="money"&&funding.stock&&funding.stockCash!==undefined&&available&&funding.stock.capital<=funding.stockCash&&funding.stock.cycleNet!==undefined){
  add({id:"goal:stock",title:"Review "+funding.stock.name+" benefit block",reason:"Estimated remaining cost $"+funding.stock.capital.toLocaleString()+" fits cash after reserves. Payout and execution are estimates, not guaranteed; review manually.",phase:"next",score:66,view:"finance",url:T+"page.php?sid=stocks"});
 }
 if(profile.focus==="merits"&&available&&!reserved&&fresh(core.bars,now,95_000)&&energy){
  const verified=Object.fromEntries(Object.entries(extra).filter(([k,v])=>/^(honor:|medal:)/.test(k)&&fresh(v,now,2*3600_000)));
  const row=rankTrackedHonors([...detailedHonors(verified),...detailedMedals(verified)],{},now,"effort").find(h=>h.minimumEnergy!==undefined&&h.minimumEnergy<=energy.current&&h.minimumEnergy<=150);
  if(row)add({id:"goal:merit",title:"Review "+row.name,reason:row.remaining.toLocaleString()+" remaining · "+row.effort+". Confirm eligibility and success risk; no target selected.",phase:"next",score:75,view:"merits",url:T+"page.php?sid=awards"});
 }
 const ref=extra.refills,used=fresh(ref,now,15*60_000)?rec(rec(body(ref))?.refills):undefined;
 for(const k of ["energy","nerve"])if(used?.[k]===true)add({id:"used:"+k,title:k[0].toUpperCase()+k.slice(1)+" refill used today",reason:"Verified current refill status.",phase:"completed",score:1,view:"planner"});
 // Focus is a bounded tie-breaker. It never changes readiness or deadline
 // phases, and cannot outrank a time-critical jump/claim/deadline.
 for(const a of out){
  if(a.id==="jump"||a.phase==="completed"||a.phase==="blocked"||a.phase==="upcoming"||a.score>=90)continue;
  const matches=profile.focus==="training"&&a.view==="training"||profile.focus==="money"&&["finance","inventory"].includes(a.view)||profile.focus==="merits"&&a.view==="merits"||profile.focus==="activities"&&a.view==="planner";
  if(matches)a.score=Math.min(89,a.score+12);
 }
 return out.sort((a,b)=>b.score-a.score||(a.when??Infinity)-(b.when??Infinity)||a.id.localeCompare(b.id));
}
export function primaryAction(queue:CompanionAction[],jump:JumpGuide){
 const j=queue.find(x=>x.id==="jump");
 return j&&jump.energy!==undefined&&jump.energy>=jump.energyTarget&&j.phase!=="completed"?j:queue.find(x=>x.phase==="now")??queue.find(x=>x.phase==="next")??queue.find(x=>x.phase==="blocked");
}
export function syncMode(s:CompanionSettings){
 return !s.autoSync?"Automatic sync paused":s.backgroundSync?"Automatic · active + background":s.jumpMonitoring&&s.notifications&&s.alerts.jump!==false?"Automatic · active + jump checks":"Automatic · active tabs only";
}
