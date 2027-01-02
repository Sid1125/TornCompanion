/** Derived account activity. Raw log payloads never leave the worker's reader. */
import type { Sections } from "./account-sync";
export const PROGRESS_METRICS = [
 ["totalstats","Battle stats","number"],["networth","Net worth","money"],
 ["criminaloffenses","Crimes","number"],["attackswon","Attack wins","number"],
 ["xantaken","Xanax used","number"],["traveltimes","Trips","number"],
 ["awards","Awards","number"],["refills","Energy refills","number"],
 ["investedprofit","Bank profit","money"],["stocknetprofits","Stock net profit","money"]
] as const;
export const PROGRESS_NAMES=PROGRESS_METRICS.map(x=>x[0]);
// Official PersonalStatsStatName enum, separate group: maximum ten per request.
export const DETAIL_METRICS=[
 ["strength","Strength","number"],["speed","Speed","number"],["defense","Defense","number"],["dexterity","Dexterity","number"],
 ["respectforfaction","Faction respect (reported)","number"],["rankedwarhits","Ranked war hits","number"],["racingskill","Racing skill","number"],["timespenttraveling","Recorded time traveling","number"],["itemmarketrevenue","Item Market revenue","money"],["itemmarketfees","Item Market fees","money"]
] as const;
export const DETAIL_NAMES=DETAIL_METRICS.map(x=>x[0]);
type Rec=Record<string,unknown>;
const obj=(x:unknown):Rec|undefined=>x&&typeof x==="object"&&!Array.isArray(x)?x as Rec:undefined;
const nm=(x:unknown):number|undefined=>typeof x==="number"&&Number.isFinite(x)?x:undefined;
export const utcStart=(now:number)=>Math.floor(now/86_400_000)*86_400_000;
export const utcDay=(now:number)=>new Date(utcStart(now)).toISOString().slice(0,10);
export type ActivityKind="gym"|"xanax"|"ecstasy"|"energyRefill"|"nerveRefill";
export const ACTIVITY_KINDS:ActivityKind[]=["gym","xanax","ecstasy","energyRefill","nerveRefill"];
export const ACTIVITY_LABELS:Record<ActivityKind,string>={gym:"Gym training",xanax:"Xanax use",ecstasy:"Ecstasy use",energyRefill:"Energy refill",nerveRefill:"Nerve refill"};
export interface LogType {id:number;kind:ActivityKind;title:string}
export interface ActivityCoverage {kind:ActivityKind;available:boolean}
export type GymStat="strength"|"speed"|"defense"|"dexterity";
export const GYM_STATS:GymStat[]=["strength","speed","defense","dexterity"];
export interface ActivityEvent {at:number;kind:ActivityKind;energy?:number;stat?:GymStat}
export interface GymStatEvidence{records:number;knownEnergy:number;energySamples:number}
export interface ActivityDay {
 day:string; dateStart:number; observedThrough:number; complete:boolean; coverage:ActivityCoverage[];
 counts:Partial<Record<ActivityKind,number>>; gymEnergy:number; unknownGymEnergy:number;
 events:ActivityEvent[]; ecstasyGymSequences:number; pages:number; gymByStat?:Partial<Record<GymStat,GymStatEvidence>>;
}
function classify(title:string):ActivityKind|undefined{
 const t=title.trim().toLowerCase().replace(/\s+/g," ");
 if(/^gym train(?: (?:strength|speed|defen[cs]e|dexterity))?$/.test(t))return "gym";
 for(const drug of ["xanax","ecstasy"] as const){
   if([ "drug use "+drug,"drug "+drug+" use",drug+" use","use "+drug ].includes(t))return drug;
 }
 for(const resource of ["energy","nerve"] as const){
   if(["points refill "+resource,"refill "+resource,resource+" refill","points "+resource+" refill"].includes(t))return resource==="energy"?"energyRefill":"nerveRefill";
 }
}
export function selectLogTypes(catalogue:unknown,keyInfo:unknown):{types:LogType[];coverage:ActivityCoverage[];reason?:string}{
 const info=obj(obj(keyInfo)?.info), selection=obj(info?.selections)?.user, access=obj(info?.access), perm=obj(access?.log);
 const rows=obj(catalogue)?.logtypes;
 const none=()=>ACTIVITY_KINDS.map(kind=>({kind,available:false}));
 if(!Array.isArray(selection)||!selection.includes("log")||!perm||typeof perm.custom_permissions!=="boolean")
   return {types:[],coverage:none(),reason:"Key does not expose verified activity-log permissions."};
 if(!Array.isArray(rows))return {types:[],coverage:none(),reason:"Activity log catalogue unavailable."};
 const all=rows.flatMap(raw=>{
   const r=obj(raw),id=nm(r?.id), title=r?.title;
   const kind=typeof title==="string"?classify(title):undefined;
   return kind&&id!==undefined&&Number.isSafeInteger(id)&&id>0?[{id,kind,title:title as string}]:[];
 });
 const allowed=perm.custom_permissions===true?new Set((Array.isArray(perm.available)?perm.available:[]).flatMap(r=>{const ids=obj(r)?.log_ids;return Array.isArray(ids)?ids.filter(x=>typeof x==="number"):[];})):undefined;
 const types=[...new Map(all.filter(t=>!allowed||allowed.has(t.id)).map(t=>[t.id,t])).values()].slice(0,30);
 const coverage=ACTIVITY_KINDS.map(kind=>{const group=all.filter(t=>t.kind===kind);const gymComplete=kind!=="gym"||group.some(t=>t.title.trim().toLowerCase()==="gym train")||["strength","speed","defense","dexterity"].every(k=>group.some(t=>t.title.toLowerCase().replace("defence","defense").trim()==="gym train "+k));return {kind,available:gymComplete&&group.length>0&&group.every(t=>types.some(a=>a.id===t.id))};});
 return {types,coverage,reason:types.length?undefined:"No supported log types are permitted by this key."};
}
export type PrivateEvent=ActivityEvent&{sourceId:string};
export function activityPage(raw:unknown,types:LogType[],from:number,to:number):{events:PrivateEvent[];cursor?:string;more:boolean;valid:boolean}{
 const r=obj(raw),rows=r?.log,meta=obj(r?._metadata),links=obj(meta?.links);
 if(!Array.isArray(rows)||!links)return {events:[],more:false,valid:false};
 const lookup=new Map(types.map(t=>[t.id,t]));
 let valid=true;
 const events=rows.flatMap(raw=>{
   const row=obj(raw),d=obj(row?.details),id=nm(d?.id),ts=nm(row?.timestamp),sourceId=row?.id;
   const t=id===undefined?undefined:lookup.get(id);
   if(!t||typeof sourceId!=="string"||!sourceId||sourceId.length>128||ts===undefined||!Number.isSafeInteger(ts)||ts<from||ts>to||typeof d?.title!=="string"||classify(d.title)!==t.kind){valid=false;return [];}
   // Details/data are dynamic; only the explicitly observed numeric energy_used
   // field is interpreted. Never use absent fields as 0 or guess train gains.
   const n=nm(obj(row?.data)?.energy_used), energy=t.kind==="gym"&&n!==undefined&&n>0&&Number.isSafeInteger(n)?n:undefined;
   const stat=t.kind==="gym"?GYM_STATS.find(s=>String(d.title).toLowerCase().replace("defence","defense").trim()==="gym train "+s):undefined;
   return [{sourceId,at:ts*1000,kind:t.kind,energy,stat}];
 });
 const cursor=typeof meta?.nanostamp==="string"&&/^\d{1,30}$/.test(meta.nanostamp)?meta.nanostamp:undefined;
 // The official log API uses prev for moving backwards through time.
 const more=typeof links.prev==="string"&&links.prev.length>0||rows.length>=100;
 return {events,cursor,more,valid};
}
export function summarizeActivity(events:PrivateEvent[],coverage:ActivityCoverage[],dateStart:number,observedThrough:number,complete:boolean,pages:number):ActivityDay{
 const unique=[...new Map(events.map(e=>[e.sourceId,e])).values()].sort((a,b)=>a.at-b.at);
 const counts:ActivityDay["counts"]={};
 for(const {kind,available} of coverage)if(available&&complete)counts[kind]=0;
 const gymByStat:Partial<Record<GymStat,GymStatEvidence>>={};let gymEnergy=0,unknownGymEnergy=0,ecstasyGymSequences=0,ecstasyAt:number|undefined;
 for(const e of unique){
   counts[e.kind]=(counts[e.kind]??0)+1;
   if(e.kind==="ecstasy")ecstasyAt=e.at;
   if(e.kind==="gym"){
     if(e.stat){const s=gymByStat[e.stat]??{records:0,knownEnergy:0,energySamples:0};s.records++;if(e.energy!==undefined){s.knownEnergy+=e.energy;s.energySamples++;}gymByStat[e.stat]=s;}
     if(e.energy!==undefined)gymEnergy+=e.energy;else unknownGymEnergy++;
     if(ecstasyAt!==undefined&&e.at>ecstasyAt&&e.at-ecstasyAt<=15*60_000){ecstasyGymSequences++;ecstasyAt=undefined;}
   }
 }
 return {day:utcDay(dateStart),dateStart,observedThrough,complete,coverage,counts,gymEnergy,unknownGymEnergy,
  // Sequence is evidence only; no inference of happy amount or completed jump.
  ecstasyGymSequences,pages,gymByStat,events:unique.slice(-24).reverse().map(({at,kind,energy,stat})=>({at,kind,energy,stat}))};
}
export interface StatObservation {name:string;value:number;timestamp:number}
export function normalizeStats(raw:unknown,requested:string[]):StatObservation[]{
 const rows=obj(raw)?.personalstats;if(!Array.isArray(rows))return [];
 const allowed=new Set(requested);
 return [...new Map(rows.flatMap(r=>{
   const v=obj(r),name=v?.name,value=nm(v?.value),timestamp=nm(v?.timestamp);
   return typeof name==="string"&&allowed.has(name)&&value!==undefined&&timestamp!==undefined&&timestamp>0&&Number.isSafeInteger(timestamp)?[[name,{name,value,timestamp}]] as const:[];
 })).values()];
}
export interface ProgressComparison {name:string;label:string;format:"number"|"money";current?:number;previous?:number;change?:number;percent?:number;days?:number;latestAt?:number;baselineAt?:number}
export function compareProgress(extra:Sections,days:7|30,now=Date.now()):ProgressComparison[]{
 const groups=[{metrics:PROGRESS_METRICS,names:PROGRESS_NAMES,current:extra.progressCurrent,previous:extra["progress"+days]},{metrics:DETAIL_METRICS,names:DETAIL_NAMES,current:extra.progressDetailCurrent,previous:extra["progressDetail"+days]}] as const;
 return groups.flatMap(({metrics,names,current,previous})=>{
 const lhs=normalizeStats(current?.ok&&!current.stale?current.data:undefined,[...names]),rhs=normalizeStats(previous?.ok&&!previous.stale?previous.data:undefined,[...names]);
 return metrics.map(([name,label,format])=>{
   const a=lhs.find(s=>s.name===name),b=rhs.find(s=>s.name===name);
   const base={name,label,format,current:a?.value,previous:b?.value,latestAt:a?.timestamp,baselineAt:b?.timestamp};
   if(!a||!b||a.timestamp<=b.timestamp||a.timestamp*1000>now||b.timestamp*1000>now)return base;
   const change=a.value-b.value;
   // Cumulative counters should never go backwards; monetary net total can.
   if(change<0&&!["networth","stocknetprofits","totalstats"].includes(name))return base;
   return {...base,change,percent:b.value!==0?change/Math.abs(b.value)*100:undefined,days:(a.timestamp-b.timestamp)/86400};
 });});
}
