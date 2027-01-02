/** Bounded, explicit own-account projections. Never retain other faction member IDs,
 * raw chain details, target data or unsupported dynamic log payloads. */
import type {Sections} from "./account-sync";
import {compareProgress,utcDay,type ActivityDay,type GymStat} from "./activity";
const rec=(x:unknown):Record<string,unknown>|undefined=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:undefined;
const integer=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0?x:undefined;
const finite=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)&&x>=0?x:undefined;
export interface OwnChainContribution {start:number;end?:number;participation:"reported"|"non-attacker"|"unknown";attacks?:number;warAttacks?:number;assists?:number;retaliations?:number;bonuses?:number;respect?:number}
export function projectOwnChain(raw:unknown,owner:number,faction:number,now:number):OwnChainContribution|undefined{
 const report=rec(rec(raw)?.chainreport);
 if(!report||integer(report.faction_id)!==faction||!Number.isSafeInteger(owner)||owner<=0||!Number.isSafeInteger(faction)||faction<=0)return;
 const start=integer(report.start),end=integer(report.end);
 if(!start||start*1000>now+5000||end===undefined||end>0&&end<start||!Array.isArray(report.attackers)||!Array.isArray(report.non_attackers))return;
 const owners=report.attackers.filter(x=>rec(x)?.id===owner),non=report.non_attackers.filter(x=>x===owner);
 if(owners.length>1||non.length>1||owners.length&&non.length)return;
 const base={start:start*1000,end:end?end*1000:undefined};
 if(!owners.length)return {...base,participation:non.length?"non-attacker":"unknown"};
 const a=rec(rec(owners[0])?.attacks),r=rec(rec(owners[0])?.respect),attacks=integer(a?.total);
 const within=(x:unknown)=>{const n=integer(x);return attacks!==undefined&&n!==undefined&&n<=attacks?n:undefined;};
 return {...base,participation:"reported",attacks,warAttacks:within(a?.war),assists:within(a?.assists),retaliations:within(a?.retaliations),bonuses:within(a?.bonuses),respect:finite(r?.total)};
}
export function ownChain(extra:Sections,now:number):OwnChainContribution|undefined{
 const s=extra.ownChain;if(!s?.ok||s.stale||s.updatedAt>now||now-s.updatedAt>2*3600000)return;
 return rec(s.data)?.contribution as OwnChainContribution|undefined;
}
/** Compare historical stat values with activity only over identical whole UTC
 * days. Even then other stat-gain sources may exist, so this is co-observation,
 * not attributable gym efficiency or cost basis. */
export function pairedTraining(extra:Sections,history:unknown[],days:7|30,now:number){
 const rows=compareProgress(extra,days,now).filter(r=>["strength","speed","defense","dexterity"].includes(r.name));
 return rows.map(r=>{
  const from=r.baselineAt===undefined?undefined:r.baselineAt*1000,to=r.latestAt===undefined?undefined:r.latestAt*1000;
  if(r.change===undefined||from===undefined||to===undefined||from%86400000||to%86400000||to<=from||to-from>32*86400000)return {...r,energy:undefined,coveredDays:0,daysNeeded:undefined};
  const requested=Math.round((to-from)/86400000),seen=new Map<string,ActivityDay>();
  for(const raw of history){const d=raw as ActivityDay;
   if(!d||typeof d.dateStart!=="number"||d.dateStart<from||d.dateStart>=to||d.dateStart%86400000||d.day!==utcDay(d.dateStart)||d.observedThrough!==d.dateStart+86400000-1000||!d.complete||!d.coverage?.some(c=>c.kind==="gym"&&c.available)||d.unknownGymEnergy!==0||!Number.isSafeInteger(d.counts?.gym)||d.counts.gym!<0)continue;
   // Every gym event must be identified by exact stat and have a known energy.
   const samples=Object.values(d.gymByStat??{});
   if(samples.some(s=>!Number.isSafeInteger(s.records)||!Number.isSafeInteger(s.energySamples)||!Number.isSafeInteger(s.knownEnergy)||s.records<0||s.knownEnergy<0||s.records!==s.energySamples)||samples.reduce((n,s)=>n+s.records,0)!==d.counts.gym||samples.reduce((n,s)=>n+s.knownEnergy,0)!==d.gymEnergy)continue;
   seen.set(d.day,d);
  }
  const energy=seen.size===requested?[...seen.values()].reduce((n,d)=>n+(d.gymByStat?.[r.name as GymStat]?.knownEnergy??0),0):undefined;
  return {...r,energy,coveredDays:seen.size,daysNeeded:requested};
 });
}
