/** Own recent race results from documented user/races. Never cache participants,
 * titles, other drivers, instance car IDs, or race identifiers. */
import {rec,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
const i=(v:unknown,min=0)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min?v:undefined;
const finite=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:undefined;
const classes=["A","B","C","D","E"];
export interface PersonalRace {trackId:number;start:number;official:boolean;position?:number;carClass?:string;crashed?:boolean;skillGain?:number}
export interface RacingEvidence {sample:PersonalRace[];returned:number;finished:number;unknown:number;more:boolean}
export function projectRaces(raw:unknown,owner:number):RacingEvidence|undefined{
 const root=rec(raw),rows=root?.races;if(!Array.isArray(rows)||rows.length>100||!Number.isSafeInteger(owner)||owner<=0)return;
 const sample:PersonalRace[]=[],seen=new Set<number>();let finished=0,unknown=0;
 for(const row of rows){const r=rec(row),id=i(r?.id,1);if(!id||seen.has(id)){unknown++;continue;}seen.add(id);
  if(r?.status!=="finished"){if(r?.status!=="open"&&r?.status!=="in_progress")unknown++;continue;}finished++;
  const trackId=i(r.track_id,1),start=i(rec(r.schedule)?.start,1),own=Array.isArray(r.results)?r.results.filter(x=>rec(x)?.driver_id===owner):[];
  if(!trackId||!start||typeof r.is_official!=="boolean"||own.length!==1){unknown++;continue;}
  const p=rec(own[0])!,position=i(p.position,1),carClass=typeof p.car_class==="string"&&classes.includes(p.car_class)?p.car_class:undefined,crashed=typeof p.has_crashed==="boolean"?p.has_crashed:undefined;
  sample.push({trackId,start:start*1000,official:r.is_official,position,carClass,crashed,skillGain:finite(r.skill_gain)});
 }
 const next=rec(rec(root?._metadata)?.links)?.next;
 return {sample:sample.sort((a,b)=>b.start-a.start),returned:rows.length,finished,unknown,more:typeof next==="string"&&next.length>0||rows.length>=20};
}
export function raceSummary(extra:Sections,now:number){
 const s=extra.racing;if(!fresh(s,now,2*3600000))return;
 const data=s.data as RacingEvidence;if(!data||!Array.isArray(data.sample))return;
 const rows=data.sample.filter(r=>r.start<=now),known=rows.filter(r=>r.skillGain!==undefined),placements=rows.filter(r=>r.position!==undefined&&r.crashed===false),crashes=rows.filter(r=>r.crashed!==undefined);
 return {...data,sample:rows,at:s.updatedAt,skillGain:known.length?known.reduce((n,r)=>n+r.skillGain!,0):undefined,skillSamples:known.length,placementSamples:placements.length,wins:placements.filter(r=>r.position===1).length,crashes:crashes.filter(r=>r.crashed).length,crashSamples:crashes.length};
}
export interface TrackRecord {id:number;name:string;cars:number;bestCar?:string;bestRaw?:number}
export function projectRacingRecords(raw:unknown):TrackRecord[]|undefined{
 const rows=rec(raw)?.racingrecords;if(!Array.isArray(rows)||rows.length>100)return;
 const out:TrackRecord[]=[];
 for(const row of rows){const r=rec(row),track=rec(r?.track),id=i(track?.id,1),name=track?.name;
  if(!id||typeof name!=="string"||!name.trim()||name.length>100||out.some(x=>x.id===id)||!Array.isArray(r?.records)||r.records.length>500)return;
  const records=r.records.flatMap(raw=>{const p=rec(raw),id=i(p?.car_id,1),lap=i(p?.lap_time,1),name=p?.car_name;return id&&lap&&typeof name==="string"&&name.length<=100?[{id,lap,name}]:[];}).sort((a,b)=>a.lap-b.lap);
  if(records.length!==r.records.length)return;
  out.push({id,name,cars:new Set(records.map(x=>x.id)).size,bestCar:records[0]?.name,bestRaw:records[0]?.lap});
 }
 return out;
}
export function raceRecords(extra:Sections,now:number):TrackRecord[]|undefined{
 const s=extra.racingrecords;if(!fresh(s,now,2*3600000))return;
 const rows=rec(s.data)?.tracks;return Array.isArray(rows)?rows as TrackRecord[]:undefined;
}
