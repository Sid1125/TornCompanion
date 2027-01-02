import {body,num,rec,type Sections} from "./account-sync";
import {fresh,gymOptions,skillRows} from "./life-planner";
import {summarizeTraining} from "./training";
import {STATS,FOCUS_LABELS,type GoalProfile,type Stat} from "./goal-profile";
import {ownedInventoryValues,reservedInventoryIds,stockPayoutCandidates} from "./portfolio-intelligence";
import {capitalPlan,stockBudget} from "./capital-plan";
import type {JumpGuide} from "./jump-guide";
import {utcDay,type ActivityDay} from "./activity";
const MIN=60_000;
export interface TrainingDirection {stat:Stat;observed:number;share:number;gym?:string;modifier?:number;energyCost?:number;current:boolean;reason:string}
export function trainingDirection(extra:Sections,profile:GoalProfile,now:number):TrainingDirection|undefined{
 if(!fresh(extra.battlestats,now,30*MIN))return;
 const summary=summarizeTraining(body(extra.battlestats),undefined);
 const values=STATS.map(k=>({stat:k,value:summary[k]}));
 if(values.some(x=>x.value===undefined||x.value<0))return;
 const total=values.reduce((s,x)=>s+x.value!,0);if(total<=0)return;
 const selected=profile.training==="balanced"?[...values].sort((a,b)=>a.value!-b.value!)[0]:values.find(x=>x.stat===profile.training)!;
 const gyms=fresh(extra.gym,now,30*MIN)&&fresh(extra.gymCatalogue,now,48*60*MIN)?gymOptions(body(extra.gym),body(extra.gymCatalogue)):[];
 const best=gyms.filter(g=>g.stats[selected.stat]>0).sort((a,b)=>b.stats[selected.stat]-a.stats[selected.stat]||Number(b.current)-Number(a.current))[0];
 return {stat:selected.stat,observed:selected.value!,share:selected.value!/total*100,gym:best?.name,modifier:best?.stats[selected.stat],energyCost:best?.energyCost,current:best?.current??false,
 reason:profile.training==="balanced"?"Lowest observed battle stat; balance preference, not a gain forecast.":"Your selected specialist stat. Modifier comparison excludes other bonuses and gain formula."};
}
export interface GoalProgressRow {id:string;label:string;current?:number;target?:number;unit:"cash"|"stats"|"shares"|"energy";detail:string;complete?:boolean}
export function goalProgress(core:Sections,extra:Sections,jump:JumpGuide,p:GoalProfile,now:number):GoalProgressRow[]{
 const result:GoalProgressRow[]=[];
 const push=(x:GoalProgressRow)=>result.push({...x,complete:x.current!==undefined&&x.target!==undefined?x.current>=x.target:undefined});
 const plan=capitalPlan(core,extra,jump,p,now),spend=plan.base;
 if(p.walletTarget)push({id:"wallet",label:"Wallet goal",current:spend.wallet,target:p.walletTarget,unit:"cash",detail:"Observed wallet only; locked assets excluded."});
 if(p.statTarget){
  const v=fresh(extra.battlestats,now,30*MIN)?summarizeTraining(body(extra.battlestats),undefined):undefined;
  const stats=v&&STATS.every(k=>v[k]!==undefined&&v[k]!>=0)?STATS.reduce((s,k)=>s+v[k]!,0):undefined;
  push({id:"stats",label:"Battle stat goal",current:stats,target:p.statTarget,unit:"stats",detail:"Sum of four observed battle stats."});
 }
 if(p.dailyGymEnergy){
  const d=fresh(extra.activityToday,now,10*MIN)?body(extra.activityToday) as ActivityDay:undefined;
  const exact=d?.day===utcDay(now)&&d.complete&&d.coverage.some(c=>c.kind==="gym"&&c.available)&&d.unknownGymEnergy===0;
  push({id:"dailyGym",label:"Gym energy today",current:exact?d.gymEnergy:undefined,target:p.dailyGymEnergy,unit:"energy",detail:exact?"Verified selected gym logs, through "+new Date(d.observedThrough).toISOString().slice(11,16)+" TCT.":"Complete current-day gym energy coverage needed; no missing data treated as zero."});
 }
 const stocks=stockPayoutCandidates(extra,core,now),stock=p.stockGoal!==undefined?stocks.find(x=>x.id===p.stockGoal):stocks.find(x=>x.name==="SYM");
 if(stock&&(p.focus==="money"||p.stockGoal!==undefined)){
  push({id:"stock",label:stock.name+" next benefit",current:stock.ownedShares,target:stock.totalTargetShares,unit:"shares",detail:"Increment "+stock.incrementShares.toLocaleString()+" shares · remaining cost $"+stock.capital.toLocaleString()+(stockBudget(plan,stock.id)===undefined?" · available cash unknown":" · shortfall $"+Math.max(0,stock.capital-stockBudget(plan,stock.id)!).toLocaleString()+" after reserves")});
 }else if(p.stockGoal!==undefined)push({id:"stock",label:"Selected stock goal",unit:"shares",detail:"Recent holdings and benefit catalogue required."});
 return result;
}
export function fundingReview(core:Sections,extra:Sections,jump:JumpGuide,p:GoalProfile,now:number){
 const plan=capitalPlan(core,extra,jump,p,now),spend=plan.discretionary;
 const stock=stockPayoutCandidates(extra,core,now).find(x=>p.stockGoal!==undefined?x.id===p.stockGoal:x.name==="SYM");
 const items=ownedInventoryValues(extra,now,p.keepIds,reservedInventoryIds(core,extra)).filter(x=>!x.protected&&(x.shopNet??x.quotedNet??0)>0);
 const shopSubtotal=items.reduce((s,x)=>s+(x.shopNet??0),0); // do not sum a listing proxy as cash
 const stockCash=stock?stockBudget(plan,stock.id):undefined;
 const goalGap=stock&&stockCash!==undefined?Math.max(0,stock.capital-stockCash):undefined;
 const walletGap=plan.walletGoalGap;
 return {plan,spend,stock,stockCash,items,shopSubtotal,goalGap,walletGap,focus:FOCUS_LABELS[p.focus]};
}
export function preferredCrime(extra:Sections,now:number){
 if(!fresh(extra.skills,now,60*MIN))return;
 const names=new Set(["search_for_cash","bootlegging","graffiti","shoplifting","pickpocketing","card_skimming","burglary","hustling","disposal","cracking","forgery","scamming"]);
 return skillRows(body(extra.skills)).filter(s=>names.has(s.slug)).sort((a,b)=>b.level-a.level)[0];
}
