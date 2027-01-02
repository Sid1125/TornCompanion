// Extension worker only. The DB is scoped by verified Torn user ID, not by key
// or page origin. Do not import this module into content or workspace bundles.
import { openDB, type DBSchema } from "idb";
import { rec, num, body, type Sections } from "../api/account-sync";
import { summarizeTraining, trainingStatsRecord } from "../api/training";
import { summarizeFinance } from "../api/finance";
import { fresh, skillRows } from "../api/life-planner";
import { redact } from "../api/request-governor";
import {parseCrimeStats,sanitizeCrimeStatObservation} from "../api/crime-stats";
import {sanitizeCrimeEvidence} from "../api/crime-evidence";
import {crimeCounters} from "../api/progress-path";
import { ACTIVITY_KINDS, GYM_STATS, utcDay, type ActivityDay } from "../api/activity";
import type { JumpHistoryRecord, SymGoalRecord, TrainingSnapshot, FinanceSnapshot } from "./database";
export type HistoryKind="jump"|"sym"|"training"|"finance"|"skill"|"quote"|"activity"|"crime"|"crimeEvidence"|"crimeStats";
export type HistoryRecord=JumpHistoryRecord|SymGoalRecord|TrainingSnapshot|FinanceSnapshot|{id:string;capturedAt:number;[key:string]:unknown};
interface Entry {owner:number;kind:HistoryKind;id:string;at:number;record:HistoryRecord}
interface HistoryDB extends DBSchema { records:{key:[number,HistoryKind,string];value:Entry;indexes:{ownerKind:[number,HistoryKind];owner:number}}}
const db=()=>openDB<HistoryDB>("tc-history-private",1,{upgrade(d){const store=d.createObjectStore("records",{keyPath:["owner","kind","id"]});store.createIndex("ownerKind",["owner","kind"]);store.createIndex("owner","owner");}});
const text=(v:unknown,max=200)=>typeof v==="string"?v.slice(0,max):"";
const finite=(v:unknown)=>{const n=num(v);return n!==undefined&&n>=0?n:undefined;};
const at=(r:Record<string,unknown>)=>finite(r.capturedAt)??finite(r.createdAt)??finite(r.updatedAt);
const id=(r:Record<string,unknown>)=>typeof r.id==="string"&&r.id.length>0&&r.id.length<=160?r.id:undefined;
const statKeys=["strength","speed","defense","dexterity"];
// Restrict saved records to relevant fields, including import from legacy page-origin data.
export function sanitizeHistory(kind:HistoryKind,raw:unknown,key=""):HistoryRecord|undefined {
 const r=rec(redact(raw,key));if(!r)return;
 const i=id(r), time=at(r);if(!i||time===undefined||time<=0||time>Date.now()+24*3600_000)return;
 if(kind==="training"){
   const stats=rec(r.stats),values=Object.fromEntries(statKeys.flatMap(k=>{const n=finite(stats?.[k]);return n===undefined?[]:[[k,n]];}));
   if(Object.keys(values).length!==4)return;
   return {id:i,capturedAt:time,source:"torn-api",stats:values,gymName:text(r.gymName)||undefined,gymDots:finite(r.gymDots)};
 }
 if(kind==="finance"){
   const f=summarizeFinance(r.money,r.networth);if(f.networthTotal===undefined||f.networthTotal<0)return;
   return {id:i,capturedAt:time,source:"torn-api",money:f.wallet===undefined?undefined:{money:{wallet:f.wallet}},walletAt:f.wallet!==undefined&&finite(r.walletAt)!>0&&Math.abs(finite(r.walletAt)!-time)<=15*60_000?finite(r.walletAt):undefined,networth:{networth:{total:f.networthTotal,assets:{stock_market:f.stockMarketValue}}},stocks:undefined};
 }
 if(kind==="jump"){
   const energyBefore=finite(r.energyBefore),happyBefore=finite(r.happyBefore),targetHappy=finite(r.targetHappy),projectedHappy=finite(r.projectedHappy),estimatedSpend=finite(r.estimatedSpend);
   const evidence=r.evidence==="gym-log"&&finite(r.verifiedGymEnergy)!>0?"gym-log" as const:undefined;
   if([energyBefore,happyBefore,targetHappy,projectedHappy].some(v=>v===undefined)||!evidence&&estimatedSpend===undefined)return;
   return {id:i,createdAt:time,presetName:text(r.presetName),energyBefore:energyBefore!,energyAfter:finite(r.energyAfter),happyBefore:happyBefore!,targetHappy:targetHappy!,projectedHappy:projectedHappy!,estimatedSpend,evidence,verifiedGymEnergy:evidence?finite(r.verifiedGymEnergy):undefined,notes:text(r.notes,1000)};
 }
 if(kind==="sym"){
   const current=finite(r.current),target=finite(r.target);if(current===undefined||target===undefined)return;
   return {id:"sym-ii-benefit",updatedAt:time,label:text(r.label),current,target,notes:text(r.notes,1000)};
 }
 if(kind==="skill"){
   const skills=rec(r.skills);if(!skills)return;
   const values=Object.fromEntries(Object.entries(skills).slice(0,100).flatMap(([k,v])=>/^[a-z0-9_]+$/i.test(k)&&finite(v)!==undefined?[[k,finite(v)]]:[]));
   if(!Object.keys(values).length)return;
   return {id:i,capturedAt:time,skills:values};
 }
 if(kind==="activity"){
   const dateStart=finite(r.dateStart),through=finite(r.observedThrough),energy=finite(r.gymEnergy),unknown=finite(r.unknownGymEnergy),sequences=finite(r.ecstasyGymSequences);
   if(dateStart===undefined||!Number.isSafeInteger(dateStart)||dateStart%86400_000!==0||through!==dateStart+86400_000-1000||r.complete!==true||energy===undefined||unknown===undefined||sequences===undefined)return;
   const coverage=(Array.isArray(r.coverage)?r.coverage:[]).flatMap(raw=>{const c=rec(raw);return c&&ACTIVITY_KINDS.includes(c.kind as never)&&typeof c.available==="boolean"?[{kind:c.kind,available:c.available}]:[];});
   const counts=Object.fromEntries(ACTIVITY_KINDS.flatMap(k=>{const n=finite(rec(r.counts)?.[k]);return n!==undefined&&Number.isSafeInteger(n)?[[k,n]]:[];}));
   const gymByStat=Object.fromEntries(GYM_STATS.flatMap(k=>{const s=rec(rec(r.gymByStat)?.[k]),records=finite(s?.records),knownEnergy=finite(s?.knownEnergy),energySamples=finite(s?.energySamples);return records!==undefined&&knownEnergy!==undefined&&energySamples!==undefined&&[records,knownEnergy,energySamples].every(Number.isSafeInteger)&&records>=energySamples?[[k,{records,knownEnergy,energySamples}]]:[];}));
   return {id:"activity-"+utcDay(dateStart),capturedAt:time,dateStart,day:utcDay(dateStart),observedThrough:through,complete:true,coverage,counts,gymEnergy:energy,unknownGymEnergy:unknown,ecstasyGymSequences:sequences,gymByStat};
 }
 if(kind==="crimeStats"){const observation=sanitizeCrimeStatObservation(r);return observation?{...observation}:undefined;}
 if(kind==="crimeEvidence"){
   const evidence=sanitizeCrimeEvidence(r);if(!evidence||!evidence.complete||evidence.observedThrough!==evidence.dateStart+86400000-1000)return;
   return {...evidence,id:"crime-evidence-"+evidence.day,capturedAt:time};
 }
 if(kind==="crime"){
   const counts=crimeCounters({criminalrecord:{...rec(r.counts),version:r.version}});if(!counts)return;
   return {id:i,capturedAt:time,version:"v2",counts};
 }
 if(kind==="quote"){
   const itemId=finite(r.itemId),price=finite(r.price),qty=finite(r.quantity);
   if(!itemId||!Number.isSafeInteger(itemId)||!price)return;
   return {id:i,capturedAt:time,itemId,price,quantity:qty};
 }
}
const limits:Record<HistoryKind,number>={jump:500,sym:1,training:720,finance:720,skill:365,quote:3000,activity:90,crime:365,crimeEvidence:90,crimeStats:2700};
function validOwner(owner:number){if(!Number.isSafeInteger(owner)||owner<=0)throw new Error("Verified account required.");}
export async function historyList(owner:number,kind:HistoryKind):Promise<HistoryRecord[]> {
 validOwner(owner);const d=await db();
 try{return (await d.getAllFromIndex("records","ownerKind",[owner,kind])).sort((a,b)=>b.at-a.at).slice(0,limits[kind]).map(e=>e.record);}
 finally{d.close();}
}
export async function historyPut(owner:number,kind:HistoryKind,raw:unknown,key=""):Promise<boolean> {
 validOwner(owner);const record=sanitizeHistory(kind,raw,key);if(!record)return false;
 const time=at(record as unknown as Record<string,unknown>)!, d=await db();
 try{
   const tx=d.transaction("records","readwrite"), store=tx.store;
   const old=await store.get([owner,kind,record.id]);if(old&&old.at>=time){await tx.done;return true;}await store.put({owner,kind,id:record.id,at:time,record});
   const list=await store.index("ownerKind").getAll([owner,kind]);
   for(const e of list.sort((a,b)=>b.at-a.at).slice(limits[kind]))await store.delete([owner,kind,e.id]);
   await tx.done;return true;
 }finally{d.close();}
}
export async function historyClear(owner:number) {
 validOwner(owner);const d=await db();
 try{const tx=d.transaction("records","readwrite");for(const k of await tx.store.index("owner").getAllKeys(owner))await tx.store.delete(k);await tx.done;}finally{d.close();}
}
export async function captureHistory(owner:number,core:Sections,extra:Sections) {
 const now=Date.now(), stats=extra.battlestats,nw=extra.networth, skills=extra.skills;
 const hour=(n:number)=>"hour-"+Math.floor(n/3600000);
 const values:Promise<boolean>[]=[];
 if(fresh(stats,now,30*60_000)){
   const summary=summarizeTraining(stats.data,body(extra.gym)), numbers=trainingStatsRecord(summary);
   values.push(historyPut(owner,"training",{id:hour(stats.updatedAt),capturedAt:stats.updatedAt,source:"torn-api",stats:numbers,gymName:summary.gymName,gymDots:summary.gymDots}));
 }
 if(fresh(nw,now,45*60_000))values.push(historyPut(owner,"finance",{id:hour(nw.updatedAt),capturedAt:nw.updatedAt,source:"torn-api",money:fresh(core.money,now,10*60_000)?core.money.data:undefined,walletAt:fresh(core.money,now,10*60_000)?core.money.updatedAt:undefined,networth:nw.data}));
 if(fresh(skills,now,30*60_000))values.push(historyPut(owner,"skill",{id:"day-"+new Date(skills.updatedAt).toISOString().slice(0,10),capturedAt:skills.updatedAt,skills:Object.fromEntries(skillRows(skills.data).map(s=>[s.slug,s.level]))}));
 for(const [k,v] of Object.entries(extra))if(k.startsWith("quote:")&&fresh(v,now,30*60_000)){
   const quote=rec(v.data),itemId=Number(k.slice(6)), observed=num(quote?.cacheTimestamp),price=num(quote?.lowestListingPrice);
   // Persist once per actual Torn server cache observation, not per local refresh.
   if(observed!==undefined&&observed*1000<=now&&now-observed*1000<=75*60_000&&price!==undefined)
     values.push(historyPut(owner,"quote",{id:itemId+":"+observed,capturedAt:observed*1000,itemId,price,quantity:num(quote?.lowestListingQuantity)}));
 }
 const crime=extra.criminalrecord;
 if(fresh(crime,now,60*60_000)){const counts=crimeCounters(body(crime));if(counts)values.push(historyPut(owner,"crime",{id:"day-"+utcDay(crime.updatedAt),capturedAt:crime.updatedAt,version:"v2",counts}));}
 for(const [key,section] of Object.entries(extra))if(key.startsWith("crimeStat:")&&fresh(section,now,2*3600_000)){
   const stats=parseCrimeStats(section.data),observation=stats&&sanitizeCrimeStatObservation({...stats,crimeId:Number(key.slice(10)),capturedAt:section.updatedAt});if(observation)values.push(historyPut(owner,"crimeStats",observation));
 }
 const evidence=extra.crimeYesterday;
 if(fresh(evidence,now,3*3600_000)){const d=sanitizeCrimeEvidence(evidence.data);if(d&&d.complete&&d.observedThrough===d.dateStart+86400000-1000)values.push(historyPut(owner,"crimeEvidence",{...d,id:"crime-evidence-"+d.day,capturedAt:evidence.updatedAt}));}
 const journal=extra.activityYesterday;
 if(fresh(journal,now,2*3600_000)){
   const d=journal.data as ActivityDay;
   if(d.complete&&d.observedThrough===d.dateStart+86400_000-1000&&d.dateStart<now-3600_000)
     values.push(historyPut(owner,"activity",{...d,id:"activity-"+d.day,capturedAt:journal.updatedAt}));
 }
 await Promise.all(values);
}
