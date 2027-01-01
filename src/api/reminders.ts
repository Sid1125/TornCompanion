import type { ReadResult } from "./request-governor";
import { body, rec, num, HAPPY_CATEGORIES, type Sections } from "./account-sync";
import { buildDashboardSnapshot } from "./dashboard";
import { secondsUntilBarFull } from "./intelligence";
import { summarizeInventory } from "./inventory";
import { VERIFIED_HAPPY_ITEMS } from "./happy-items";
import { calculateHappyJump } from "./happy-jump";
import { companyModifiers } from "./recommendations";
import { summarizeSymStock } from "./stocks";
import { alertEnabled, type CompanionSettings } from "./account-settings";
import { derivePlannerTasks, fresh } from "./life-planner";
export interface ReminderSignal { id: string; label: string; dueAt: number; event: string; ready: boolean; url: string }
export interface ReminderRecord extends ReminderSignal { delivered?: boolean; snoozeUntil?: number }
const torn = "https://www.torn.com/";
export function deriveSignals(core: Sections, extra: Sections, settings: CompanionSettings, preferences?:unknown): ReminderSignal[] {
  const out: ReminderSignal[]=[];
  const bars=core.bars, cooldowns=core.cooldowns, money=core.money;
  const snap=buildDashboardSnapshot(body(core.basic),body(bars),body(cooldowns));
  if(bars?.ok&&!bars.stale) for(const id of ["energy","nerve"] as const) {
    const b=snap.bars[id]; if(!b) continue;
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
    if(arrival!==undefined&&arrival>0&&left!==undefined&&left>=0) out.push({id:"travel",label:t?.destination==="Torn"?"Return to Torn":"Arrival in "+String(t?.destination??"destination"),dueAt:arrival*1000,event:"travel:"+arrival,ready:left===0,url:torn+"travelagency.php"});
  }
  const stock=extra.stocks, market=extra.stockCatalogue;
  if(stock?.ok&&!stock.stale&&market?.ok&&!market.stale) {
    const sym=summarizeSymStock(stock.data,market.data);
    if(sym&&sym.blocksOwned>0) out.push({id:"sym",label:"SYM benefit block "+sym.blocksOwned+" reached",dueAt:stock.updatedAt,event:"sym:"+sym.blocksOwned,ready:true,url:torn+"page.php?sid=stocks"});
  }
  if(bars?.ok&&!bars.stale&&cooldowns?.ok&&!cooldowns.stale&&snap.bars.energy&&snap.cooldowns.drug&&snap.bars.energy.current>=1000&&snap.cooldowns.drug.seconds===0) {
    const inv=HAPPY_CATEGORIES.map(c=>extra["inventory:"+c]);
    const complete=inv.every(r=>r?.ok&&!r.stale&&rec(r.data)?.schemaRecognised===true&&rec(r.data)?.truncated!==true);
    const rows=complete?inv.flatMap(r=>summarizeInventory(body(r))):[];
    const pref=rec(preferences), target=num(pref?.target)??10000, ecstasy=pref?.ecstasy!==false;
    const fresh=(key:string)=>extra[key]?.ok&&!extra[key].stale?body(extra[key]):undefined;
    const company=companyModifiers(fresh("job"),fresh("jobpoints"),fresh("companies"));
    const items=VERIFIED_HAPPY_ITEMS.filter(i=>i.category!=="drug"&&i.name!=="Yellow Easter Egg"&&i.name!=="Feathery Hotel Coupon").flatMap(i=>{
      const owned=rows.filter(r=>r.name===i.name), id=owned[0]?.id;
      return id?[{itemId:id,name:i.name,happyGain:i.name==="Erotic DVD"&&company.dvd?5000:i.baseHappy,ownedQuantity:owned.reduce((sum,r)=>sum+(r.quantity??0),0),unitPrice:0,marketQuantity:0,source:"verified-game-reference" as const,category:i.category,cooldownMinutes:i.cooldownMinutes}]:[];
    });
    const plan=calculateHappyJump({currentHappy:snap.bars.happy?.current??0,targetHappy:target,ecstasyEnabled:ecstasy,happyMultiplier:1,candyExtraMultiplier:company.grocery?1.1:1,boosterCooldownReduction:company.reduction,boosterRoomMinutes:snap.cooldowns.booster?Math.max(0,1440-Math.ceil(snap.cooldowns.booster.seconds/60)):undefined,items});
    const stocked=complete&&!!snap.bars.happy&&!!snap.cooldowns.booster&&plan.feasible&&plan.lines.every(l=>l.quantityToBuy===0)&&(!ecstasy||rows.some(r=>r.name==="Ecstasy"&&(r.quantity??0)>0))&&snap.cooldowns.booster!.seconds+plan.boosterCooldownMinutes*60<=86400;
    out.push({id:"jump",label:stocked?"Jump supplies, stacked energy and cooldowns appear ready":"Stacked energy and drug cooldown ready — review jump supplies",dueAt:Math.max(bars.updatedAt,cooldowns.updatedAt),event:stocked?"jump:stocked":"jump",ready:true,url:torn+"item.php"});
  }
  const refills=rec(rec(body(extra.refills))?.refills);
  if(extra.refills?.ok&&!extra.refills.stale&&refills && (refills.energy===false||refills.nerve===false)) {
    const date=new Date(extra.refills.updatedAt).toISOString().slice(0,10);
    out.push({id:"daily",label:"Check today’s refill status and goals",event:"daily:"+date,dueAt:extra.refills.updatedAt,ready:true,url:torn+"points.php"});
  }
  // Timed events alert near their deadlines (not each periodic sync). Ready
  // tasks are category-controlled; optional low-priority museum/calendar off.
  const now=Math.max(Date.now(), bars?.ok?bars.updatedAt:0);
  for(const task of derivePlannerTasks(core,extra,now)) {
    if(!alertEnabled(task.id,settings))continue;
    if(task.category==="mission"&&task.dueAt===undefined)continue;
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
      const rearmed=old.delivered&& !signal.ready && signal.dueAt>now+120_000;
      if(!rearmed&&old.delivered) { next[signal.id]={...signal,delivered:true}; continue; }
      if(!rearmed&&Math.abs(old.dueAt-signal.dueAt)<90_000) {
        next[signal.id]={...signal,dueAt:old.dueAt,snoozeUntil:old.snoozeUntil,delivered:old.delivered}; continue;
      }
      if(!rearmed&&signal.ready&&old.snoozeUntil) {next[signal.id]={...signal,snoozeUntil:old.snoozeUntil};continue;}
    }
    if(!relative&&old?.event===signal.event) { next[signal.id]={...signal,delivered:old.delivered,snoozeUntil:old.snoozeUntil}; continue; }
    // First observation of already owned stock is baseline, not a new milestone.
    next[signal.id]={...signal,delivered:signal.id==="sym"&&!old?true:undefined};
  }
  return next;
}

export function observedPlannerCategories(core:Sections,extra:Sections,now=Date.now()):Set<string>{
 const map:Record<string,ReadResult|undefined>={education:extra.education,mission:extra.missions,organized:extra.organizedcrime,virus:extra.virus,stock:extra.stocks,status:core.basic,calendar:extra.calendarCatalogue,refill:extra.refills};
 return new Set(Object.entries(map).filter(([k,v])=>fresh(v,now,k==="calendar"?48*3600_000:30*60_000)).map(([k])=>k));
}
