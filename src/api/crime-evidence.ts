/** Selected, documented user/log observations. Dynamic log payloads are not
 * a stable typed schema: support only explicitly evidenced type/title pairs.
 * Never retain raw action text, outcome IDs, item contents or user identifiers. */
import {utcDay} from "./activity";
type Rec=Record<string,unknown>;
const obj=(x:unknown):Rec|undefined=>x&&typeof x==="object"&&!Array.isArray(x)?x as Rec:undefined;
const integer=(x:unknown,min=0)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=min?x:undefined;
const TYPES={
 9010:["crime success","success"],9015:["crime success money gain (new)","success"],9020:["crime success item gain (new)","success"],
 9030:["crime success money paid","success"],9150:["crime fail (new)","failure"],9155:["crime critical fail jail","critical"],9158:["crime critical fail injury","critical"]
} as const;
export type CrimeOutcome="success"|"failure"|"critical";
export type CrimeGroup="Disposal"|"Burglary"|"Graffiti"|"Search for Cash"|"Other / unclassified";
export const CRIME_GROUPS:CrimeGroup[]=["Disposal","Burglary","Graffiti","Search for Cash","Other / unclassified"];
export interface CrimeType {id:number;title:string;outcome:CrimeOutcome}
export function crimeScope(catalogue:unknown,keyInfo:unknown){
 const info=obj(obj(keyInfo)?.info),users=obj(info?.selections)?.user,perm=obj(obj(info?.access)?.log),rows=obj(catalogue)?.logtypes;
 const allowed=Array.isArray(users)&&users.includes("log")&&typeof perm?.custom_permissions==="boolean";
 const ids=perm?.custom_permissions===true?new Set((Array.isArray(perm.available)?perm.available:[]).flatMap(raw=>{const x=obj(raw)?.log_ids;return Array.isArray(x)?x:[];})):undefined;
 const types:CrimeType[]=allowed&&Array.isArray(rows)?rows.flatMap(raw=>{
  const r=obj(raw),id=integer(r?.id,1),title=typeof r?.title==="string"?r.title.trim().toLowerCase():"",pair=id===undefined?undefined:TYPES[id as keyof typeof TYPES];
  return id!==undefined&&pair&&pair[0]===title&&(!ids||ids.has(id))?[{id,title,outcome:pair[1]}]:[];
 }):[];
 const unique=[...new Map(types.map(t=>[t.id,t])).values()];
 return {types:unique,expected:Object.keys(TYPES).length,permitted:unique.length};
}
function group(action:unknown):CrimeGroup{
 if(typeof action!=="string"||action.length>160)return "Other / unclassified";
 // Only evidenced generic actions; text after the prefix is not retained.
 if(/^(?:burying|dissolving|abandoning|sinking) (?:a|an|some) (?:broken appliance|documents|old furniture|industrial waste|general waste|firearm)$/i.test(action))return "Disposal";
 if(/^(?:casing|burgling) (?:a|an) funeral parlor$/i.test(action))return "Burglary";
 if(/^spraying graffiti in the North Side$/i.test(action))return "Graffiti";
 if(/^searching the trash$/i.test(action))return "Search for Cash";
 return "Other / unclassified";
}
export interface CrimeEvent{sourceId:string;outcome:CrimeOutcome;group:CrimeGroup;nerve?:number;cash?:number;cashIn?:number;cashOut?:number;unique?:boolean}
export function crimePage(raw:unknown,types:CrimeType[],from:number,to:number){
 const r=obj(raw),rows=r?.log,m=obj(r?._metadata),links=obj(m?.links);
 if(!Array.isArray(rows)||!links)return {events:[] as CrimeEvent[],invalid:1,more:false,cursor:undefined};
 const lookup=new Map(types.map(t=>[t.id,t]));let invalid=0;
 const events:CrimeEvent[]=rows.flatMap(raw=>{
  const row=obj(raw),details=obj(row?.details),data=obj(row?.data),id=integer(details?.id,1),ts=integer(row?.timestamp,1),sourceId=row?.id;
  const type=id===undefined?undefined:lookup.get(id);
  if(!type||typeof sourceId!=="string"||!sourceId||sourceId.length>128||ts===undefined||ts<from||ts>to||details?.category!=="Crimes"||typeof details.title!=="string"||details.title.trim().toLowerCase()!==type.title||!data||typeof data.crime_action!=="string"||integer(data.outcome,1)===undefined){invalid++;return [];}
  const nerve=integer(data.nerve,1);
  // A missing gain/loss is not zero. Explicit direct cash fields are counted
  // independently; item gains and external prep/consumables are not income.
  const gain=integer(data.money_gained),loss=integer(data.money_lost),explicit=(gain!==undefined||loss!==undefined)&&(!Object.hasOwn(data,"money_gained")||gain!==undefined)&&(!Object.hasOwn(data,"money_lost")||loss!==undefined);
  const cash=explicit?(gain??0)-(loss??0):undefined;
  // Known Boolean and observed literal markers only; other strings unknown.
  const unique=typeof data.unique==="boolean"?data.unique:data.unique===""?false:data.unique==="(unique)"?true:undefined;
  return [{sourceId,outcome:type.outcome,group:group(data.crime_action),nerve,cash,cashIn:gain,cashOut:loss,unique}];
 });
 return {events,invalid,more:typeof links.prev==="string"&&links.prev.length>0||rows.length>=100,cursor:typeof m?.nanostamp==="string"&&/^\d{1,30}$/.test(m.nanostamp)?m.nanostamp:undefined};
}
export interface CrimeSample{group:CrimeGroup|"All recognized";attempts:number;success:number;failure:number;critical:number;nerve:number;nerveSamples:number;directCash:number;cashSamples:number;cashNerve:number;cashNerveSamples:number;cashForNerve:number;unique:number;uniqueSamples:number;cashIn?:number;cashInSamples?:number;cashOut?:number;cashOutSamples?:number}
export interface CrimeEvidence{day:string;dateStart:number;observedThrough:number;complete:boolean;permitted:number;expected:number;invalid:number;pages:number;rows:CrimeSample[]}
function sample(group:CrimeSample["group"],events:CrimeEvent[]):CrimeSample{
 const r:CrimeSample={group,attempts:events.length,success:0,failure:0,critical:0,nerve:0,nerveSamples:0,directCash:0,cashSamples:0,cashNerve:0,cashNerveSamples:0,cashForNerve:0,unique:0,uniqueSamples:0,cashIn:0,cashInSamples:0,cashOut:0,cashOutSamples:0};
 for(const e of events){r[e.outcome]++;if(e.nerve!==undefined){r.nerve+=e.nerve;r.nerveSamples++;}if(e.cash!==undefined){r.directCash+=e.cash;r.cashSamples++;if(e.nerve!==undefined){r.cashNerve+=e.nerve;r.cashForNerve+=e.cash;r.cashNerveSamples++;}}if(e.cashIn!==undefined){r.cashIn!+=e.cashIn;r.cashInSamples!++;}if(e.cashOut!==undefined){r.cashOut!+=e.cashOut;r.cashOutSamples!++;}if(e.unique!==undefined){r.uniqueSamples++;if(e.unique)r.unique++;}}
 return r;
}
export function summarizeCrime(events:CrimeEvent[],dateStart:number,observedThrough:number,complete:boolean,permitted:number,expected:number,invalid:number,pages:number):CrimeEvidence{
 const dedup=[...new Map(events.map(e=>[e.sourceId,e])).values()];
 return {day:utcDay(dateStart),dateStart,observedThrough,complete:complete&&invalid===0,permitted,expected,invalid,pages,rows:[sample("All recognized",dedup),...CRIME_GROUPS.map(g=>sample(g,dedup.filter(e=>e.group===g))).filter(r=>r.attempts>0)]};
}
/** Account snapshots retain fixed counters only. Validate historical records
 * rather than trusting an arbitrary record shape or storing log identifiers. */
export function sanitizeCrimeEvidence(raw:unknown):CrimeEvidence|undefined{
 const r=obj(raw),dateStart=integer(r?.dateStart,1),through=integer(r?.observedThrough,1),permitted=integer(r?.permitted),expected=integer(r?.expected),invalid=integer(r?.invalid),pages=integer(r?.pages);
 if(dateStart===undefined||dateStart%86400000!==0||through===undefined||through<dateStart||through>=dateStart+86400000||permitted===undefined||expected===undefined||permitted>expected||expected!==Object.keys(TYPES).length||invalid===undefined||pages===undefined||pages>3||typeof r?.complete!=="boolean"||!Array.isArray(r.rows))return;
 const rows:CrimeSample[]=[];const keys=["attempts","success","failure","critical","nerve","nerveSamples","directCash","cashSamples","cashNerve","cashNerveSamples","cashForNerve","unique","uniqueSamples"] as const;
 for(const raw of r.rows){const a=obj(raw),g=a?.group;if(g!=="All recognized"&&!CRIME_GROUPS.includes(g as CrimeGroup)||rows.some(x=>x.group===g))return;
  if(keys.some(k=>typeof a?.[k]!=="number"||!Number.isSafeInteger(a[k])||(!["directCash","cashForNerve"].includes(k)&&Number(a[k])<0)))return;
  const s={group:g,...Object.fromEntries(keys.map(k=>[k,a![k]]))} as CrimeSample;
  for(const [amount,count] of [["cashIn","cashInSamples"],["cashOut","cashOutSamples"]] as const){const n=integer(a?.[amount]),c=integer(a?.[count]);if(n!==undefined&&c!==undefined&&c<=s.attempts){s[amount]=n;s[count]=c;}}
  if(s.attempts>300||s.success+s.failure+s.critical!==s.attempts||s.nerveSamples>s.attempts||s.cashSamples>s.attempts||s.cashNerveSamples>Math.min(s.cashSamples,s.nerveSamples)||s.unique>s.uniqueSamples||s.uniqueSamples>s.attempts)return;rows.push(s);
 }
 if(rows[0]?.group!=="All recognized"||rows.slice(1).reduce((n,x)=>n+x.attempts,0)!==rows[0].attempts)return;
 return {day:utcDay(dateStart),dateStart,observedThrough:through,complete:r.complete&&invalid===0,permitted,expected,invalid,pages,rows};
}
/** A rolling seven prior UTC-day window. Missing days remain explicitly missing;
 * mixed scope is not represented as comprehensive or comparable efficiency. */
export function recentCrimeEvidence(history:unknown[],now:number,days=7){
 const end=Math.floor(now/86400000)*86400000,start=end-days*86400000;
 const seen=new Map<string,CrimeEvidence>();
 for(const row of history){const d=sanitizeCrimeEvidence(row);if(d&&d.complete&&d.dateStart>=start&&d.dateStart<end&&d.observedThrough===d.dateStart+86400000-1000&&!seen.has(d.day))seen.set(d.day,d);}
 const observed=[...seen.values()],rows:CrimeSample[]=[];
 for(const group of ["All recognized",...CRIME_GROUPS] as const){
  const samples=observed.flatMap(d=>d.rows.filter(r=>r.group===group));if(!samples.length)continue;
  const result={...samples[0]};for(const x of samples.slice(1))for(const key of Object.keys(result) as (keyof CrimeSample)[])if(key!=="group"){const a=result[key],b=x[key];if(typeof a==="number"&&typeof b==="number")Object.assign(result,{[key]:a+b});else delete result[key];}rows.push(result);
 }
 return {days,observedDays:observed.length,rows,allPermitted:observed.length===days&&observed.every(d=>d.permitted===d.expected)};
}
