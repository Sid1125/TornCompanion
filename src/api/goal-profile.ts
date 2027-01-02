/** Account-local user preferences. No secret strings or arbitrary item names
 * are accepted. All game observations stay in the existing read-only cache. */
import {normalizeManualPlans,type ManualPlans} from "./manual-plans";
import {jumpPreferences,type JumpPreferences} from "./jump-preferences";
export const FOCUSES=["balanced","training","money","merits","activities"] as const;
export type Focus=typeof FOCUSES[number];
export const FOCUS_LABELS:Record<Focus,string>={balanced:"Balanced",training:"Battle stats",money:"Build wealth",merits:"Earn merits",activities:"Activities & crimes"};
export const STATS=["strength","defense","speed","dexterity"] as const;
export type Stat=typeof STATS[number];
export interface WatchedItem {id:number;buyBelow?:number}
export interface GoalProfile {
 revision:number;focus:Focus;training:"balanced"|Stat;cashFloor:number;walletTarget?:number;statTarget?:number;dailyGymEnergy?:number;
 jump?:JumpPreferences; manual?:ManualPlans; stockGoal?:number;protectGoals?:boolean;keepIds:number[];watch:WatchedItem[];
}
export const MAX_WATCH=8,MAX_KEEP=100;
export const DEFAULT_PROFILE:GoalProfile={revision:0,focus:"balanced",training:"balanced",cashFloor:0,protectGoals:true,keepIds:[],watch:[]};
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const integer=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:undefined;
export function normalizeProfile(raw:unknown):GoalProfile{
 const o=object(raw),id=(v:unknown)=>integer(v,1,1_000_000),cash=(v:unknown)=>integer(v,0,1_000_000_000_000);
 const keepIds=[...new Set((Array.isArray(o.keepIds)?o.keepIds.slice(0,500):[]).map(id).filter((v):v is number=>v!==undefined))].slice(0,MAX_KEEP);
 const watch=[...new Map((Array.isArray(o.watch)?o.watch.slice(0,100):[]).flatMap(raw=>{const r=object(raw),i=id(r.id);return i===undefined?[]:[[i,{id:i,buyBelow:integer(r.buyBelow,1,1_000_000_000_000)}] as const];})).values()].slice(0,MAX_WATCH);
 return {revision:integer(o.revision,0,Number.MAX_SAFE_INTEGER-1)??0,focus:FOCUSES.includes(o.focus as Focus)?o.focus as Focus:"balanced",training:STATS.includes(o.training as Stat)?o.training as Stat:"balanced",
  cashFloor:cash(o.cashFloor)??0,walletTarget:cash(o.walletTarget)||undefined,statTarget:integer(o.statTarget,1,Number.MAX_SAFE_INTEGER),
  dailyGymEnergy:integer(o.dailyGymEnergy,1,100_000),jump:o.jump&&typeof o.jump==="object"&&!Array.isArray(o.jump)?jumpPreferences(o.jump):undefined,manual:o.manual&&typeof o.manual==="object"?normalizeManualPlans(o.manual):undefined,stockGoal:id(o.stockGoal),protectGoals:o.protectGoals!==false,keepIds,watch};
}
export function toggleKeep(p:GoalProfile,id:number):GoalProfile{
 return normalizeProfile({...p,keepIds:p.keepIds.includes(id)?p.keepIds.filter(x=>x!==id):[...p.keepIds,id]});
}
export function toggleWatch(p:GoalProfile,id:number):GoalProfile{
 return normalizeProfile({...p,watch:p.watch.some(x=>x.id===id)?p.watch.filter(x=>x.id!==id):[...p.watch,{id}]});
}
/** Export deliberately contains only whitelisted preference fields, no
 * account identity, key, history, balance, prices or other observations. */
export function exportProfile(raw:unknown):string{
 const {revision,manual,...preferences}=normalizeProfile(raw);
 return JSON.stringify({format:"torn-companion-preferences",version:1,preferences},null,2);
}
export function importProfile(text:string,current:GoalProfile):GoalProfile|undefined{
 if(text.length>32_000)return;
 try{
  const o=object(JSON.parse(text));
  if(o.format!=="torn-companion-preferences"||o.version!==1||!o.preferences||typeof o.preferences!=="object"||Array.isArray(o.preferences))return;
  return normalizeProfile({...object(o.preferences),manual:current.manual,revision:current.revision});
 }catch{return;}
}
