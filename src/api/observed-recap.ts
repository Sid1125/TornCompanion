import type {ActivityObservation,SkillObservation,FinanceSnapshot,TrainingSnapshot} from "../shared/history-client";
import {summarizeFinance} from "./finance";
import {STATS} from "./goal-profile";
import {utcStart} from "./activity";
const H=3600_000,D=24*H;
export interface Observation {at:number;value:number}
export interface ObservedChange {latest:Observation;baseline:Observation;change:number;hours:number}
/** Choose a baseline near the requested interval only. Older and newer
 * observations are not silently interpolated or presented as calendar totals. */
export function observedChange(points:Observation[],days:1|7,now:number):ObservedChange|undefined{
 const rows=[...new Map(points.filter(p=>Number.isFinite(p.value)&&p.at>0&&p.at<=now).map(p=>[p.at,p])).values()].sort((a,b)=>b.at-a.at);
 const latest=rows[0];if(!latest||now-latest.at>2*D)return;
 const target=latest.at-days*D,tolerance=days===1?6*H:D;
 const baseline=rows.slice(1).filter(p=>Math.abs(p.at-target)<=tolerance).sort((a,b)=>Math.abs(a.at-target)-Math.abs(b.at-target))[0];
 if(!baseline)return;
 return {latest,baseline,change:latest.value-baseline.value,hours:(latest.at-baseline.at)/H};
}
export function recap(training:TrainingSnapshot[],finance:FinanceSnapshot[],activity:ActivityObservation[],skills:SkillObservation[],days:1|7,now:number){
 const statPoints=training.flatMap(t=>STATS.every(k=>Number.isFinite(t.stats[k])&&t.stats[k]>=0)?[{at:t.capturedAt,value:STATS.reduce((sum,k)=>sum+t.stats[k],0)}]:[]);
 const networth=finance.flatMap(f=>{const v=summarizeFinance(undefined,f.networth).networthTotal;return v===undefined?[]:[{at:f.capturedAt,value:v}]});
 const wallet=finance.flatMap(f=>{const v=summarizeFinance(f.money,undefined).wallet;return v===undefined||f.walletAt===undefined?[]:[{at:f.walletAt,value:v}]});
 const start=utcStart(now)-days*D,end=utcStart(now);
 const perDay=[...new Map(activity.filter(d=>d.dateStart>=start&&d.dateStart<end&&d.complete&&d.observedThrough===d.dateStart+D-1000&&d.coverage.some(c=>c.kind==="gym"&&c.available)&&d.unknownGymEnergy===0&&d.counts.gym!==undefined&&Number.isFinite(d.gymEnergy)).map(d=>[d.day,d])).values()].sort((a,b)=>a.dateStart-b.dateStart);
 const skillKeys=[...new Set(skills.flatMap(s=>Object.keys(s.skills)))];
 const skillChanges=skillKeys.flatMap(slug=>{
   const delta=observedChange(skills.flatMap(s=>Number.isFinite(s.skills[slug])?[{at:s.capturedAt,value:s.skills[slug]}]:[]),days,now);
   return delta&&delta.change!==0?[{slug,...delta}]:[];
 }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)).slice(0,5);
 return {stats:observedChange(statPoints,days,now),networth:observedChange(networth,days,now),wallet:observedChange(wallet,days,now),gym:{days:perDay.length,total:perDay.length?perDay.reduce((s,x)=>s+x.gymEnergy,0):undefined,rows:perDay},skillChanges};
}
