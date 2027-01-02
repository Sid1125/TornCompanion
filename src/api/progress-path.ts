import {body,num,rec,type Sections} from "./account-sync";
import {fresh,skillRows} from "./life-planner";
import {compareProgress} from "./activity";
import {STATS,type GoalProfile} from "./goal-profile";
import {summarizeTraining} from "./training";
import {observedChange} from "./observed-recap";
import type {TrainingSnapshot,SkillObservation} from "../shared/history-client";

const DAY=86400_000;
export const CRIME_CATEGORIES=["vandalism","theft","counterfeiting","fraud","illicit_services","cybercrime","extortion","illegal_production","total"] as const;
type CrimeCategory=typeof CRIME_CATEGORIES[number];
export interface CrimeObservation {id:string;capturedAt:number;version:"v2";counts:Partial<Record<CrimeCategory,number>>}
export const CRIME_SKILLS=["search_for_cash","bootlegging","graffiti","shoplifting","pickpocketing","card_skimming","burglary","hustling","disposal","cracking","forgery","scamming"] as const;
/** Only known v2 category counters, no raw logs or guesses for missing fields. */
export function crimeCounters(payload:unknown):CrimeObservation["counts"]|undefined{
 const data=rec(rec(payload)?.criminalrecord);
 if(data?.version!=="v2")return;
 const counts=Object.fromEntries(CRIME_CATEGORIES.flatMap(k=>{const n=num(data[k]);return n!==undefined&&Number.isSafeInteger(n)&&n>=0?[[k,n]]:[];}));
 return Object.keys(counts).length?counts:undefined;
}
export function crimeProgress(extra:Sections,history:CrimeObservation[],skills:SkillObservation[],days:1|7,now:number){
 const c=extra.criminalrecord,current=fresh(c,now,60*60_000)?crimeCounters(body(c)):undefined;
 const known=history.filter(r=>r.version==="v2"&&r.capturedAt<=now);
 const rows=CRIME_CATEGORIES.map(k=>{
   const points=known.flatMap(r=>r.counts[k]===undefined?[]:[{at:r.capturedAt,value:r.counts[k]!}]);
   if(current?.[k]!==undefined&&c?.ok)points.push({at:c.updatedAt,value:current[k]!});
   const d=observedChange(points,days,now);
   return {key:k,current:current?.[k],change:d&&d.change>=0?d:undefined};
 });
 const skill=fresh(extra.skills,now,60*60_000)?skillRows(body(extra.skills)):[];
 const skillAt=extra.skills?.ok?extra.skills.updatedAt:undefined;
 const skillRowsObserved=skill.filter(s=>CRIME_SKILLS.includes(s.slug as never)).map(s=>{
   const points=skills.flatMap(r=>Number.isFinite(r.skills[s.slug])?[{at:r.capturedAt,value:r.skills[s.slug]}]:[]);
   if(skillAt!==undefined)points.push({at:skillAt,value:s.level});
   return {name:s.name,slug:s.slug,current:s.level,change:observedChange(points,days,now)};
 }).sort((a,b)=>b.current-a.current);
 return {rows,skills:skillRowsObserved,at:current&&c?.ok?c.updatedAt:undefined};
}
export function trainingPath(extra:Sections,p:GoalProfile,history:TrainingSnapshot[],now:number,enabled=true){
 const data=fresh(extra.battlestats,now,30*60_000)?summarizeTraining(body(extra.battlestats),undefined):undefined;
 const current=data&&STATS.every(s=>data[s]!==undefined&&data[s]!>=0)?STATS.reduce((a,s)=>a+data[s]!,0):undefined;
 const target=p.statTarget,remaining=target!==undefined&&current!==undefined?Math.max(0,target-current):undefined;
 const observed=STATS.map(k=>{
   const points=history.flatMap(r=>Number.isFinite(r.stats[k])&&r.stats[k]>=0?[{at:r.capturedAt,value:r.stats[k]}]:[]);
   if(data?.[k]!==undefined&&extra.battlestats?.ok)points.push({at:extra.battlestats.updatedAt,value:data[k]!});
   return {stat:k,current:data?.[k],change:observedChange(points,7,now)};
 });
 const paces=([7,30] as const).flatMap(days=>{
   if(!enabled||!fresh(extra.progressCurrent,now,48*60*60_000)||!fresh(extra["progress"+days],now,48*60*60_000))return [];
   const r=compareProgress(extra,days,now).find(r=>r.name==="totalstats");
   if(!r?.days||Math.abs(r.days-days)>2||r.change===undefined||r.change<=0||r.latestAt===undefined||now-r.latestAt*1000>3*DAY)return [];
   return [{days,actualDays:r.days,perDay:r.change/r.days,latestAt:r.latestAt*1000,baselineAt:r.baselineAt!*1000}];
 });
 const estimates=remaining!==undefined&&remaining>0?paces.flatMap(p=>{const days=remaining/p.perDay;return Number.isFinite(days)&&days<=3650?[Math.max(1,Math.ceil(days))]:[];}):[];
 // Need two independent retrospective windows, not one implied guarantee.
 const eta=estimates.length===2?{min:Math.min(...estimates),max:Math.max(...estimates)}:undefined;
 return {current,target,remaining,observed,paces,eta};
}
