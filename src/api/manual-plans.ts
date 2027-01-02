/** Account-owned manual notes and alternative scenarios; never exported with
 * preferences, never interpreted as observations or executable game actions. */
import type { PlannedItem } from "./jump-planner";
import type { MeritCandidate } from "./merit-hunter";
import type { MoneyOpportunity,OpportunityKind } from "./money-advisor";
export type Preset={id:string;name:string;currentEnergy:number;targetEnergy:number;cashBudget:number;happinessMethod:string;notes:string;items:PlannedItem[]};
export type JumpProgress={presetId:string;checked:string[];updatedAt:number};
export interface ManualPlans{presets:Preset[];progress?:JumpProgress;merits:MeritCandidate[];money:MoneyOpportunity[]}
export const DEFAULT_PRESETS:Preset[]=[{id:"standard",name:"My first jump plan",currentEnergy:0,targetEnergy:1000,cashBudget:0,happinessMethod:"Configure your method",notes:"Enter your own item quantities and current prices. No item effects are assumed.",items:[]}];
const rec=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const arr=(v:unknown,max:number)=>Array.isArray(v)?v.slice(0,max):[];
const str=(v:unknown,max=150)=>typeof v==="string"?v.trim().slice(0,max):"";
const id=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v)?v:undefined;
const number=(v:unknown,min=0,max=1e12)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max?v:undefined;
const dedup=<T extends {id:string}>(rows:T[])=>[...new Map(rows.map(r=>[r.id,r])).values()];
const KINDS:OpportunityKind[]=["bank","stock","travel","trading"];
const CHECKS=["prep","stack","happiness","drug","train","finish"];
export function normalizeManualPlans(raw:unknown):ManualPlans{
 const p=rec(raw);
 const presets=dedup(arr(p.presets,50).flatMap(raw=>{
  const r=rec(raw),i=id(r.id);if(!i||!str(r.name))return [];
  const items=dedup(arr(r.items,100).flatMap(row=>{const v=rec(row),i=id(v.id),quantity=number(v.quantity,0,1e6),unitPrice=number(v.unitPrice);return i&&quantity!==undefined&&unitPrice!==undefined?[{id:i,name:str(v.name),quantity,unitPrice}]:[];}));
  return [{id:i,name:str(r.name),currentEnergy:number(r.currentEnergy,0,1e6)??0,targetEnergy:number(r.targetEnergy,0,1e6)??1000,cashBudget:number(r.cashBudget)??0,happinessMethod:str(r.happinessMethod),notes:str(r.notes,1000),items}];
 }));
 const rows=presets.length?presets:DEFAULT_PRESETS.map(p=>({...p,items:[]}));
 const a=rec(p.progress),pid=id(a.presetId),at=number(a.updatedAt,0,9e15);
 const progress=pid&&rows.some(r=>r.id===pid)&&at!==undefined?{presetId:pid,checked:[...new Set(arr(a.checked,20).filter((x):x is string=>typeof x==="string"&&CHECKS.includes(x)))],updatedAt:at}:undefined;
 const merits=dedup(arr(p.merits,100).flatMap(raw=>{const r=rec(raw),i=id(r.id),remaining=number(r.remaining,1,1e9),effortMinutes=number(r.effortMinutes,0,1e8);
  return i&&str(r.name)&&remaining!==undefined&&effortMinutes!==undefined?[{id:i,name:str(r.name),requirement:str(r.requirement,300),remaining,effortMinutes,status:"user-entered" as const,unlocked:r.unlocked===true,notes:str(r.notes,500)}]:[];}));
 const money=dedup(arr(p.money,100).flatMap(raw=>{const r=rec(raw),i=id(r.id),kind=r.kind as OpportunityKind,principal=number(r.principal),grossReturn=number(r.grossReturn,-1e12),fees=number(r.fees),hours=number(r.hours,0,1e6),updatedAt=number(r.updatedAt,0,9e15);
  return i&&str(r.name)&&KINDS.includes(kind)&&principal!==undefined&&grossReturn!==undefined&&fees!==undefined&&hours!==undefined&&updatedAt!==undefined?[{id:i,name:str(r.name),kind,principal,grossReturn,fees,hours,updatedAt,risk:(r.risk==="low"||r.risk==="high"?r.risk:"medium") as MoneyOpportunity["risk"],source:r.source==="torn-api"?"torn-api" as const:"manual" as const,notes:str(r.notes,500)}]:[];}));
 return {presets:rows,progress,merits,money};
}
export function legacyManualPlans(legacy:Record<string,unknown>):ManualPlans{
 return normalizeManualPlans({presets:legacy.jumpPresets,progress:legacy.activeJump,merits:legacy.meritCandidates,money:legacy.moneyOpportunities});
}
