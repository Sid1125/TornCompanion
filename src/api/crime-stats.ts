/** Official v2 /torn/crimes, /user/{crimeId}/crimes and
 * /torn/{crimeId}/subcrimes. These fields are cumulative observations, not
 * log-derived samples, net profit, or predictions. */
import type {Sections} from "./account-sync";
import {summarizeInventory} from "./inventory";
const rec=(x:unknown):Record<string,unknown>|undefined=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:undefined;
const int=(x:unknown,min=0)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=min?x:undefined;
const skillValue=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100?x:undefined;
const label=(x:unknown)=>typeof x==="string"&&x.trim().length>0&&x.length<=100?x.trim():undefined;
const fresh=(s:Sections[string]|undefined,now:number,max:number)=>s?.ok&&!s.stale&&s.updatedAt<=now&&now-s.updatedAt<=max?s:undefined;
const HR=3600_000;
export interface CrimeDefinition{id:number;name:string;uniqueTarget?:number;enhancerId?:number;enhancerName?:string;uniqueIds?:number[]}
export function crimeCatalogue(raw:unknown):CrimeDefinition[]|undefined{
 const rows=rec(raw)?.crimes;if(!Array.isArray(rows)||rows.length>30)return;
 const result:CrimeDefinition[]=[];
 for(const raw of rows){const r=rec(raw),id=int(r?.id,1),name=label(r?.name);if(id===undefined||!name||id>1000||result.some(x=>x.id===id||x.name===name))return;
  const target=int(r?.unique_outcomes_count),ids=Array.isArray(r?.unique_outcomes_ids)&&r.unique_outcomes_ids.length<=10000?r.unique_outcomes_ids.map(x=>int(x,1)):undefined;
  const uniqueIds=ids&&ids.every(x=>x!==undefined)&&new Set(ids).size===ids.length&&ids.length===target?ids as number[]:undefined;
  result.push({id,name,uniqueTarget:target,enhancerId:int(r?.enhancer_id,1),enhancerName:label(r?.enhancer_name),uniqueIds});}
 return result;
}
export interface SubcrimeDefinition{id:number;name:string;nerve:number}
export function subcrimeCatalogue(raw:unknown):SubcrimeDefinition[]|undefined{
 const rows=rec(raw)?.subcrimes;if(!Array.isArray(rows)||rows.length>300)return;
 const result:SubcrimeDefinition[]=[];
 for(const raw of rows){const r=rec(raw),id=int(r?.id,1),name=label(r?.name),nerve=int(r?.nerve_cost,1);if(id===undefined||!name||nerve===undefined||result.some(x=>x.id===id))return;
 result.push({id,name,nerve});}
 return result;
}
export interface CrimeStats {total:number;success:number;fail:number;critical:number;nerve:number;cashReward?:number;uniqueCount?:number;matchedUniqueCount?:number;skill?:number;subcrimes:{id:number;total:number;success:number;fail:number}[]}
export function parseCrimeStats(raw:unknown,definition?:CrimeDefinition):CrimeStats|undefined{
 const projected=rec(rec(raw)?.summary);
 if(projected){
  const {total,success,fail,critical,nerve}=projected;
  const counters=[total,success,fail,critical,nerve].map(x=>int(x));
  if(counters.some(x=>x===undefined))return;
  const [t,s,f,c,n]=counters as number[];
  if(s+f>t||c>t)return;
  const subcrimes=Array.isArray(projected.subcrimes)?projected.subcrimes.flatMap(x=>{const r=rec(x),id=int(r?.id,1),total=int(r?.total),success=int(r?.success),fail=int(r?.fail);return id!==undefined&&total!==undefined&&success!==undefined&&fail!==undefined&&success+fail<=total?[{id,total,success,fail}]:[];}):[];
  return {total:t,success:s,fail:f,critical:c,nerve:n,cashReward:int(projected.cashReward,-Number.MAX_SAFE_INTEGER),uniqueCount:int(projected.uniqueCount),matchedUniqueCount:int(projected.matchedUniqueCount)!<= (int(projected.uniqueCount)??-1)?int(projected.matchedUniqueCount):undefined,skill:skillValue(projected.skill),subcrimes:subcrimes.slice(0,300)};
 }
 const r=rec(rec(raw)?.crimes),a=rec(r?.attempts),total=int(a?.total),success=int(a?.success),fail=int(a?.fail),critical=int(a?.critical_fail),nerve=int(r?.nerve_spent);
 if(total===undefined||success===undefined||fail===undefined||critical===undefined||nerve===undefined||success>total||fail>total||critical>total||success+fail>total)return;
 // Whether fail includes criticals is not inferred. UI labels each as reported.
 const cashReward=int(rec(r?.rewards)?.money,-Number.MAX_SAFE_INTEGER),skill=skillValue(r?.skill);
 const uniqueIds=Array.isArray(r?.uniques)&&r.uniques.length<=10000?r.uniques.map(x=>int(rec(x)?.id,1)):undefined;
 const uniqueCount=uniqueIds&&uniqueIds.every(x=>x!==undefined)?new Set(uniqueIds).size:undefined;
 const matchedUniqueCount=uniqueIds&&uniqueCount!==undefined&&definition?.uniqueIds?new Set(uniqueIds.filter(x=>definition.uniqueIds!.includes(x!))).size:undefined;
 const subcrimes=Array.isArray(a?.subcrimes)&&a.subcrimes.length<=300?a.subcrimes.flatMap(raw=>{const s=rec(raw),id=int(s?.id,1),total=int(s?.total),success=int(s?.success),fail=int(s?.fail);return id!==undefined&&total!==undefined&&success!==undefined&&fail!==undefined&&success+fail<=total?[{id,total,success,fail}]:[];}):[];
 return {total,success,fail,critical,nerve,cashReward,uniqueCount,matchedUniqueCount,skill,subcrimes:[...new Map(subcrimes.map(x=>[x.id,x])).values()]};
}
/** Conservative historical sample ordering, not a forecast of success. */
export function observedSuccessScore(total:number,success:number){
 if(total<5)return -1;
 const p=success/total,z=1.96,z2=z*z;
 return (p+z2/(2*total)-z*Math.sqrt((p*(1-p)+z2/(4*total))/total))/(1+z2/total);
}
export type CrimeCounter=Omit<CrimeStats,"subcrimes">;
export interface CrimeStatObservation extends CrimeCounter {id:string;crimeId:number;capturedAt:number}
export function sanitizeCrimeStatObservation(raw:unknown):CrimeStatObservation|undefined{
 const r=rec(raw),crimeId=int(r?.crimeId,1),capturedAt=int(r?.capturedAt,1);
 if(crimeId===undefined||crimeId>1000||capturedAt===undefined||capturedAt>8.64e15)return;
 const total=int(r?.total),success=int(r?.success),fail=int(r?.fail),critical=int(r?.critical),nerve=int(r?.nerve);
 if(total===undefined||success===undefined||fail===undefined||critical===undefined||nerve===undefined||success+fail>total||critical>total)return;
 return {id:crimeId+":"+new Date(capturedAt).toISOString().slice(0,10),crimeId,capturedAt,total,success,fail,critical,nerve,cashReward:int(r?.cashReward,-Number.MAX_SAFE_INTEGER),uniqueCount:int(r?.uniqueCount),skill:skillValue(r?.skill)};
}
export function observeCrimeDelta(current:CrimeStatObservation,history:CrimeStatObservation[],days:7|30){
 const target=current.capturedAt-days*24*HR,base=history.filter(x=>x.crimeId===current.crimeId&&x.capturedAt<current.capturedAt&&Math.abs(x.capturedAt-target)<=2*24*HR).sort((a,b)=>Math.abs(a.capturedAt-target)-Math.abs(b.capturedAt-target))[0];
 if(!base)return;
 const total=current.total-base.total,success=current.success-base.success,fail=current.fail-base.fail,critical=current.critical-base.critical,nerve=current.nerve-base.nerve;
 if([total,success,fail,critical,nerve].some(x=>x<0)||success+fail>total||critical>total)return;
 const cashReward=base.cashReward!==undefined&&current.cashReward!==undefined?current.cashReward-base.cashReward:undefined;
 const unique=base.uniqueCount!==undefined&&current.uniqueCount!==undefined&&current.uniqueCount>=base.uniqueCount?current.uniqueCount-base.uniqueCount:undefined;
 return {total,success,fail,critical,nerve,cashReward,unique,days:(current.capturedAt-base.capturedAt)/(24*HR),from:base.capturedAt,to:current.capturedAt,cashPerNerve:cashReward!==undefined&&nerve>0?cashReward/nerve:undefined};
}
/** An optional enhancer is NOT a prerequisite. Zero only on recent, complete
 * personal Enhancer inventory with a validated server timestamp. */
export function enhancerEvidence(def:CrimeDefinition,extra:Sections,now:number){
 if(!def.enhancerId||!def.enhancerName)return undefined;
 const section=fresh(extra["inventory:Enhancer"],now,20*60_000),r=rec(section?.data),ts=int(r?.timestamp,1);
 if(!section||r?.schemaRecognised!==true||r.truncated===true||ts===undefined||ts*1000>now+5000||now-ts*1000>20*60_000)return {name:def.enhancerName,quantity:undefined};
 const rows=summarizeInventory(section.data);
 if(rows.some(x=>x.id===undefined||!Number.isSafeInteger(x.quantity)||x.quantity!<0))return {name:def.enhancerName,quantity:undefined};
 return {name:def.enhancerName,quantity:rows.filter(x=>x.id===def.enhancerId).reduce((sum,x)=>sum+x.quantity!,0)};
}
export function crimeStatRows(extra:Sections,now:number,nerve?:number,history:CrimeStatObservation[]=[],days:7|30=7){
 const cat=fresh(extra.crimeCatalogue,now,48*HR),defs=cat?crimeCatalogue(cat.data)??[]:[];
 return defs.map(def=>{
  const section=fresh(extra["crimeStat:"+def.id],now,2*HR),stats=section?parseCrimeStats(section.data,def):undefined,sub=fresh(extra["subcrime:"+def.id],now,48*HR),subdefs=sub?subcrimeCatalogue(sub.data):undefined;
  const current=stats&&section?sanitizeCrimeStatObservation({...stats,crimeId:def.id,capturedAt:section.updatedAt}):undefined;
  const observed=(subdefs??[]).flatMap(s=>{const record=stats?.subcrimes.find(r=>r.id===s.id);return record?[{...s,...record,affordable:nerve===undefined?undefined:nerve>=s.nerve}]:[];});
  // Show observed subcrime choices only; previous use is not current eligibility.
  const review=observed.filter(r=>r.affordable&&r.total>=5).sort((a,b)=>observedSuccessScore(b.total,b.success)-observedSuccessScore(a.total,a.success)||b.total-a.total||a.nerve-b.nerve)[0];
  return {...def,enhancer:enhancerEvidence(def,extra,now),stats,current,delta:current?observeCrimeDelta(current,history,days):undefined,observed,review,at:section?.updatedAt,cashPerNerve:stats&&stats.nerve>0&&stats.cashReward!==undefined?stats.cashReward/stats.nerve:undefined,
   uniquesRemaining:stats?.matchedUniqueCount!==undefined&&def.uniqueTarget!==undefined&&stats.matchedUniqueCount<=def.uniqueTarget?def.uniqueTarget-stats.matchedUniqueCount:!def.uniqueIds&&stats?.uniqueCount!==undefined&&def.uniqueTarget!==undefined&&stats.uniqueCount<=def.uniqueTarget?def.uniqueTarget-stats.uniqueCount:undefined,uniqueMatched:stats?.matchedUniqueCount!==undefined};
 });
}

/** Select only an affordable previously observed option. Goal-based ordering is
 * evidence ordering (not eligibility, profit or success prediction). A current
 * resource conflict suppresses the review altogether. */
export function rankCrimeReviews(rows:ReturnType<typeof crimeStatRows>,focus:import("./goal-profile").Focus,blocked=false){
 if(blocked)return [];
 const score=(r:typeof rows[number])=>r.review?observedSuccessScore(r.review.total,r.review.success):-1;
 const candidates=rows.filter(r=>r.review);
 return candidates.sort((a,b)=>{
  if(focus==="money"){
   // Historical cash reward per nerve only when there is a meaningful sample.
   const cash=(r:typeof a)=>r.stats&&r.stats.total>=20?r.cashPerNerve??-Infinity:-Infinity;
   if(cash(a)!==cash(b))return cash(b)>cash(a)?1:-1;
  }
  if(focus==="merits"){
   // Prefer observed unique progress, not unknown eligibility or unverified counts.
   const unique=(r:typeof a)=>r.uniqueMatched&&r.uniquesRemaining!==undefined&&r.uniquesRemaining>0?r.stats?.matchedUniqueCount??-1:-1;
   if(unique(a)!==unique(b))return unique(b)-unique(a);
  }
  return score(b)-score(a)||b.review!.total-a.review!.total||a.review!.nerve-b.review!.nerve||a.id-b.id;
 });
}
