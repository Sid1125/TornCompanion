import {chainStatus} from "./chain-status";
import type { ReadResult } from "./request-governor";
import { body, rec, num, type Sections } from "./account-sync";
import { buildDashboardSnapshot } from "./dashboard";
import { secondsUntilBarFull } from "./intelligence";
import { summarizeSymStock } from "./stocks";
import { alertEnabled, type CompanionSettings } from "./account-settings";
import { derivePlannerTasks, educationPlan, fresh } from "./life-planner";
import {capitalPlan} from "./capital-plan";
import {DEFAULT_PROFILE,type GoalProfile} from "./goal-profile";
import { deriveJumpGuide, type JumpGuide } from "./jump-guide";
export interface ReminderSignal { id: string; label: string; dueAt: number; event: string; ready: boolean; url: string }
export interface ReminderRecord extends ReminderSignal { delivered?: boolean; dismissed?: boolean; snoozeUntil?: number }
const torn = "https://www.torn.com/";
export function deriveSignals(core: Sections, extra: Sections, settings: CompanionSettings, preferences?:unknown, guided?:JumpGuide, profile:GoalProfile=DEFAULT_PROFILE): ReminderSignal[] {
  const out: ReminderSignal[]=[];
  const bars=core.bars, cooldowns=core.cooldowns, money=core.money;
  const snap=buildDashboardSnapshot(body(core.basic),body(bars),body(cooldowns));
  if(bars?.ok&&!bars.stale) for(const id of ["energy","nerve"] as const) {
    const b=snap.bars[id]; if(!b||id==="energy"&&b.current>b.maximum) continue;
    const seconds=b.current>=b.maximum?0:b.increment&&b.interval?secondsUntilBarFull({...b,increment:b.increment,interval:b.interval}):undefined;
    if(seconds===undefined) continue;
    const due=bars.updatedAt+Math.max(0,seconds-settings.leadMinutes*60)*1000;
    out.push({id,label:id==="energy"?"Energy approaching full":"Nerve approaching full",dueAt:due,event:id,ready:seconds<=settings.leadMinutes*60,url:torn+(id==="energy"?"gym.php":"page.php?sid=crimes")});
  }
  if(cooldowns?.ok&&!cooldowns.stale) for(const id of ["drug","medical","booster"] as const) {
    const c=snap.cooldowns[id]; if(!c) continue;
    out.push({id,label:id[0].toUpperCase()+id.slice(1)+" cooldown ready",dueAt:cooldowns.updatedAt+c.seconds*1000,event:id,ready:c.seconds===0,url:torn+"item.php"});
  }
  if(money?.ok&&!money.stale) {
    const bank=rec(rec(rec(money.data)?.money)?.city_bank);
    const until=num(bank?.until);
    if(until!==undefined&&until>0) out.push({id:"bank",label:"City bank investment matures",dueAt:until*1000,event:"bank:"+until,ready:until*1000<=money.updatedAt,url:torn+"bank.php"});
  }
  const travel=core.travel;
  if(travel?.ok&&!travel.stale) {
    const t=rec(rec(travel.data)?.travel), arrival=num(t?.arrival_at), left=num(t?.time_left);
    if(arrival!==undefined&&arrival>0&&left!==undefined&&left>=0) out.push({id:"travel",label:t?.destination==="Torn"?"Return to Torn":"Arrival in "+String(t?.destination??"destination"),dueAt:arrival*1000,event:"travel:"+arrival,ready:left===0,url:torn+"page.php?sid=travel"});
  }
  const stock=extra.stocks, market=extra.stockCatalogue;
  if(stock?.ok&&!stock.stale&&market?.ok&&!market.stale) {
    const sym=summarizeSymStock(stock.data,market.data);
    if(sym&&sym.blocksOwned>0) out.push({id:"sym",label:"SYM benefit block "+sym.blocksOwned+" reached",dueAt:stock.updatedAt,event:"sym:"+sym.blocksOwned,ready:true,url:torn+"page.php?sid=stocks"});
  }
  const jump=guided??deriveJumpGuide(core,extra,preferences);
  if(jump.stage==="buy"||jump.stage==="stack"||jump.ready){
    const phase=jump.stage==="train"?"train":jump.stage==="stack"?"stack":jump.stage==="buy"?"buy":"prepare";
    out.push({id:"jump",label:jump.title,dueAt:Date.now(),event:"jump:"+phase+(phase==="stack"?":"+jump.energy:phase==="buy"?":"+jump.supplies.filter(x=>x.buy>0).map(x=>x.name+":"+x.buy).join(","):""),ready:true,url:jump.url??torn+"item.php"});
  } else if(jump.stage==="wait"&&jump.nextCheckAt!==undefined){
    // A scheduled prompt is not a readiness claim: delivery must revalidate.
    const phase=(jump.energy??0)<jump.energyTarget?"stack":"prepare";
    out.push({id:"jump",label:"Check Happy Jump readiness",dueAt:jump.nextCheckAt,event:"jump:"+phase+(phase==="stack"?":"+jump.energy:""),ready:false,url:torn+"item.php"});
  }
  // Timed events alert near their deadlines (not each periodic sync). Ready
  // tasks are category-controlled; optional low-priority museum/calendar off.
  const now=Math.max(Date.now(), bars?.ok?bars.updatedAt:0);
  const chain=chainStatus(core,now);
  if(settings.alerts.chain===true&&chain.state==="active"&&chain.until-now<=120_000)out.push({id:"chain",label:"Review own faction chain timer",dueAt:now,event:"chain:"+chain.id+":"+chain.start,ready:true,url:torn+"factions.php?step=your"});
  const tasks=derivePlannerTasks(core,extra,now).filter(t=>t.id!=="refill:energy"||["paused","complete","review"].includes(jump.stage));
  const daily=tasks.find(t=>t.category==="refill");
  if(daily&&settings.alerts.daily!==false&&settings.alerts.refill===false)out.push({id:"daily",label:daily.title,event:daily.event,dueAt:daily.observedAt,ready:true,url:daily.url});
  for(const task of tasks) {
    if(!alertEnabled(task.id,settings)||task.id==="refill:energy"&&jump.stage!=="paused"&&jump.stage!=="complete"&&jump.stage!=="review"||task.id==="education:idle"&&task.priority<60)continue;
    if(task.id==="education:idle"){
      const budget=capitalPlan(core,extra,jump,profile,now).discretionary.available;
      const ep=fresh(extra.education,now,30*60_000)&&fresh(extra.educationCatalogue,now,48*3600_000)?educationPlan(body(extra.education),body(extra.educationCatalogue)):undefined;
      if(budget===undefined||!ep?.eligible.some(c=>c.cost<=budget))continue;
    }
    if(task.category==="mission"&&(task.dueAt===undefined||task.dueAt<=now))continue;
    if(task.category==="organized"&&task.dueAt===undefined&&!task.id.startsWith("organized:item:"))continue;
    if(task.category==="calendar"&&task.dueAt!==undefined&&task.dueAt<now-30*60_000)continue;
    const lead=task.category==="mission"?60*60_000:task.category==="calendar"?60*60_000:task.category==="organized"?5*60_000:0;
    const due=task.dueAt!==undefined?Math.max(task.observedAt,task.dueAt-lead):task.observedAt;
    out.push({id:task.id,label:task.title,dueAt:due,event:task.event,ready:due<=now,url:task.url});
  }
  return out;
}
/** Reconcile only observed IDs. Incomplete or failed sections must not cancel existing alarms. */
export function reconcileReminders(previous: Record<string,ReminderRecord>, signals: ReminderSignal[], observed: Set<string>, settings: CompanionSettings, now: number): Record<string,ReminderRecord> {
  const next={...previous};
  const signalMap=new Map(signals.map(s=>[s.id,s]));
  for(const id of Object.keys(next)) if(!settings.notifications||!alertEnabled(id,settings)||(observed.has(id)&&!signalMap.has(id))) delete next[id];
  if(!settings.notifications) return next;
  for(const signal of signals) {
    if(!alertEnabled(signal.id,settings)) continue;
    const old=previous[signal.id];
    const relative=["energy","nerve","drug","medical","booster","jump"].includes(signal.id);
    const cooldown=["drug","medical","booster"].includes(signal.id);
    // Don't announce five already-clear cooldowns when connecting.
    if((cooldown||signal.id==="travel")&&signal.ready&&!old) continue;
    if(relative&&old&&old.event===signal.event) {
      const rearmed=signal.id!=="jump"&&old.delivered&& !signal.ready && signal.dueAt>now+120_000;
      if(!rearmed&&old.delivered) { next[signal.id]={...signal,delivered:true,dismissed:old.dismissed}; continue; }
      if(!rearmed&&Math.abs(old.dueAt-signal.dueAt)<90_000) {
        next[signal.id]={...signal,dueAt:old.dueAt,snoozeUntil:old.snoozeUntil,delivered:old.delivered,dismissed:old.dismissed}; continue;
      }
      if(!rearmed&&(signal.ready||signal.id==="jump")&&old.snoozeUntil) {next[signal.id]={...signal,snoozeUntil:old.snoozeUntil};continue;}
    }
    if(!relative&&old?.event===signal.event) { next[signal.id]={...signal,delivered:old.delivered,dismissed:old.dismissed,snoozeUntil:old.snoozeUntil}; continue; }
    // First observation of already owned stock is baseline, not a new milestone.
    next[signal.id]={...signal,delivered:signal.id==="sym"&&!old?true:undefined};
  }
  return next;
}

export function observedPlannerCategories(core:Sections,extra:Sections,now=Date.now()):Set<string>{
 const map:Record<string,ReadResult|undefined>={education:extra.education,mission:extra.missions,organized:extra.organizedcrime,virus:extra.virus,stock:extra.stocks,status:core.basic,calendar:extra.calendarCatalogue,refill:extra.refills};
 return new Set(Object.entries(map).filter(([k,v])=>fresh(v,now,k==="calendar"?48*3600_000:30*60_000)).map(([k])=>k));
}
