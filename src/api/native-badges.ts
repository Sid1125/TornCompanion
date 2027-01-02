/** Projection from already synced API facts only. No DOM values enter this
 * model, the worker, log evidence, request scheduling, or notification logic. */
import {crimeStatRows} from "./crime-stats";
import {raceRecords} from "./racing-evidence";
import {contextModel,contextualQuote,contextualGyms,contextualAwards,marketCatalogue,type PageKind,type ContextView} from "./page-context";
import {ownedInventoryValues,reservedInventoryIds,stockPayoutCandidates} from "./portfolio-intelligence";
import {capitalPlan,stockBudget} from "./capital-plan";
import {trainingDirection} from "./goal-intelligence";
import {body,rec,type Sections} from "./account-sync";
import {fresh,educationPlan,skillRows} from "./life-planner";
import type {GoalProfile} from "./goal-profile";
import type {JumpGuide} from "./jump-guide";
import type {CompanionAction} from "./action-queue";
const n=(x:number)=>x.toLocaleString("en-US",{maximumFractionDigits:2});
const cash=(x:number)=>"$"+n(Math.round(x));
export interface NativeBadge {id:string;label:string;text:string;detail:string;view:ContextView;itemId?:number;warn?:boolean;description?:string;aliases?:string[]}
export function nativeBadgeModel(kind:PageKind,core:Sections,extra:Sections,jump:JumpGuide,queue:CompanionAction[],now:number,profile:GoalProfile):NativeBadge[]{
 const plan=capitalPlan(core,extra,jump,profile,now),model=contextModel(kind,core,extra,jump,queue,now,profile);
 const out:NativeBadge[]=[];
 const add=(id:string,label:string,text:string,detail:string,view:ContextView=model.view,props:Partial<NativeBadge>={})=>{if(label&&text)out.push({id,label,text,detail,view,...props});};
 if(kind==="gym"){
  const direction=trainingDirection(extra,profile,now),gym=contextualGyms(extra,now).find(g=>g.current);
  // Exact stat heading only; no marking/clicking native buttons.
  if(direction){const k=direction.stat,label=k[0].toUpperCase()+k.slice(1),stacked=jump.energy!==undefined&&jump.energy>=jump.energyTarget;
   add("training:"+k,label,(stacked?jump.title: "Suggested stat")+" · "+n(direction.observed)+(gym?.stats[k]!==undefined?" · "+n(gym.stats[k])+" modifier":""),jump.detail+" "+direction.reason,"jump",{warn:stacked&&!jump.ready});
  }
 }else if(kind==="items"||kind==="market"){
  const owned=ownedInventoryValues(extra,now,profile.keepIds,reservedInventoryIds(core,extra));
  const items=kind==="items"?owned:marketCatalogue(extra,now);
  for(const i of items){
   const o=owned.find(x=>x.id===i.id),s=jump.supplies.find(x=>x.id===i.id),q=contextualQuote(extra["quote:"+i.id],now);
   if(!o&&!s&&!q)continue;
   const pieces=[o?n(o.quantity)+" owned"+(o.protected?" · protected":""):undefined,s&&s.needed>0?n(s.needed)+" needed":undefined,q?cash(q.price)+" / "+n(q.quantity)+" listed · "+Math.max(0,Math.floor((now-q.at)/60000))+"m old":undefined];
   if(kind==="market"&&q&&plan.discretionary.available!==undefined)pieces.push("budget "+n(Math.min(q.quantity,Math.floor(plan.discretionary.available/q.price)))+" max");
   if(q&&kind==="market")pieces.push("5% fee break-even "+cash(Math.ceil(q.price/.95)));
   if(o?.quotedNet!==undefined&&!o.protected)pieces.push(cash(o.quotedNet)+" net listing proxy");
   add("item:"+i.id,i.name,pieces.filter(Boolean).join(" · "),(o?.reason??"Owned amount unknown")+". "+plan.discretionary.reason+" Listing snapshot, not guaranteed sale or buy.","inventory",{itemId:i.id,warn:!!o?.protected});
  }
 }else if(kind==="stocks"){
  for(const s of stockPayoutCandidates(extra,core,now)){
   const budget=stockBudget(plan,s.id),gap=budget===undefined?undefined:Math.max(0,s.capital-budget);
   // Torn's native stock column displays the full catalogue name, while
   // the analyst workspace intentionally uses a ticker. Both must match only
   // exact API identities, never a third-party injected acronym.
   const definitions=rec(body(extra.stockCatalogue))?.stocks;
   const stock=Array.isArray(definitions)?definitions.map(rec).find(r=>r?.id===s.id):undefined;
   const name=typeof stock?.name==="string"?stock.name:s.name;
   add("stock:"+s.id,name,n(s.ownedShares)+" held · "+n(s.remainingShares)+" remaining · "+cash(s.capital)+" cost · "+(gap===undefined?"cash unknown":gap?cash(gap)+" short":"funded"),n(s.incrementShares)+" incremental block; "+n(s.totalTargetShares)+" total target. "+(s.annualYield===undefined?"Payout value unknown":s.annualYield.toFixed(2)+"% annual payout proxy on full block")+". Excludes share movements, trading fees and sale risk.","finance",{warn:gap!==undefined&&gap>0,aliases:name!==s.name?[s.name]:undefined});
  }
 }else if(kind==="awards"){
  for(const a of contextualAwards(extra,now))add("award:"+a.kind+":"+a.id,a.name,n(a.remaining)+" remaining · "+a.percent+"%",a.progressLabel+" · "+a.effort,"merits",{description:a.description});
 }else if(kind==="education"){
  const ep=fresh(extra.education,now,30*60000)&&fresh(extra.educationCatalogue,now,48*3600000)?educationPlan(body(extra.education),body(extra.educationCatalogue)):undefined;
  for(const c of ep?.idle?ep.eligible:[]){const avail=plan.discretionary.available;add("course:"+c.id,c.name,"Prerequisites met · "+cash(c.cost)+(avail===undefined?" · cash unknown":avail<c.cost?" · "+cash(c.cost-avail)+" short":" · within reserve budget"),"Base cost; verify enrollment in Torn.","planner",{warn:avail===undefined||avail<c.cost});}
  if(ep?.currentName&&ep.currentUntil)add("education:current",ep.currentName,"Expected "+new Date(ep.currentUntil).toLocaleString(),"Observed current course. Review completion manually.","planner");
 }else if(kind==="crimes"){
  const crimeSkills=new Set(["search_for_cash","bootlegging","graffiti","shoplifting","pickpocketing","card_skimming","burglary","hustling","disposal","cracking","forgery","scamming"]);
  const personal=crimeStatRows(extra,now).filter(r=>r.stats);for(const r of personal)add("crime:"+r.id,r.name,n(r.stats!.total)+" attempts · "+n(r.stats!.success)+" successes · "+n(r.stats!.nerve)+" nerve"+(r.uniquesRemaining===undefined?"":" · "+n(r.uniquesRemaining)+" uniques remaining"),"Lifetime personal counters; not a success forecast.","planner");
  for(const s of fresh(extra.skills,now,60*60000)?skillRows(body(extra.skills)):[])if(crimeSkills.has(s.slug)&&!personal.some(r=>r.name.toLowerCase()===s.name.toLowerCase()))add("skill:"+s.slug,s.name,"Skill "+n(s.level),"Observed API skill; not success probability.","planner");
 }else if(kind==="racing"){
  for(const r of raceRecords(extra,now)??[])if(r.bestCar)add("race:"+r.id,r.name,r.cars+" recorded car"+(r.cars===1?"":"s")+" · best recorded: "+r.bestCar,"Own track record only. API timing unit not verified; no prediction or class inference.","planner");
 }else if(kind==="bank"){
  const b=model.metrics.find(m=>m.label==="Bank investment"),m=model.metrics.find(m=>m.label==="Maturity");
  if(b&&m&&b.value!=="Unavailable"&&m.value!=="Unavailable")add("bank","Investment",b.value+" locked · "+m.value,model.detail??"Observed maturity.","finance");
 }else if(kind==="travel"){
  const t=rec(rec(body(core.travel))?.travel);
  if(fresh(core.travel,now,120000)&&typeof t?.destination==="string"&&t.destination!=="Torn")add("travel",t.destination,model.metrics.find(m=>m.label==="Arrival")?.value??"Arrival unknown",model.detail??"Observed travel status.","planner");
 }else if(kind==="missions"||kind==="faction"||kind==="museum"){
  for(const row of model.rows)if(row.value)add(row.id,row.label,row.value,row.detail??"Observed API data.",row.view??model.view);
 }
 // Reject ambiguous repeated identities even if multiple API rows share a name.
 const counts=new Map<string,number>();for(const r of out)counts.set(r.label,(counts.get(r.label)??0)+1);
 return out.filter(r=>counts.get(r.label)===1).slice(0,500);
}
