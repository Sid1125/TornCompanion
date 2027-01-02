// No ongoing persistence on the Torn page origin. All normal history operations
// are private extension worker RPCs. Old origin history can be migrated explicitly.
import {accountLease} from "./account-lease";
import type { JumpHistoryRecord, SymGoalRecord, TrainingSnapshot, FinanceSnapshot } from "./database";
import type { HistoryKind } from "./history-store";
export type { JumpHistoryRecord, SymGoalRecord, TrainingSnapshot, FinanceSnapshot } from "./database";
export interface QuoteObservation {id:string;capturedAt:number;itemId:number;price:number;quantity?:number}
import type { ActivityDay } from "../api/activity";
export type ActivityObservation=Omit<ActivityDay,"events"|"pages">&{id:string;capturedAt:number};
export const listActivityHistory=()=>call<ActivityObservation[]>("list","activity");
export type {CrimeObservation} from "../api/progress-path";
export type CrimeEvidenceObservation=import("../api/crime-evidence").CrimeEvidence&{id:string;capturedAt:number};
export const listCrimeStats=()=>call<import("../api/crime-stats").CrimeStatObservation[]>("list","crimeStats");
export const listCrimeEvidence=()=>call<CrimeEvidenceObservation[]>("list","crimeEvidence");
export const listCrimeHistory=()=>call<import("../api/progress-path").CrimeObservation[]>("list","crime");
export interface SkillObservation {id:string;capturedAt:number;skills:Record<string,number>}
async function call<T>(action:string,kind?:HistoryKind,record?:unknown,lease=accountLease()):Promise<T> {
 const r=await chrome.runtime.sendMessage({type:"COMPANION_HISTORY",action,kind,record,lease});
 if(!r?.ok)throw new Error(r?.error??"History unavailable.");
 return r.data as T;
}
export const listJumpHistory=()=>call<JumpHistoryRecord[]>("list","jump");
export const getSymGoal=async()=>(await call<SymGoalRecord[]>("list","sym"))[0];
export const listTrainingSnapshots=()=>call<TrainingSnapshot[]>("list","training");
export const listFinanceSnapshots=()=>call<FinanceSnapshot[]>("list","finance");
export const listQuoteHistory=()=>call<QuoteObservation[]>("list","quote");
export const listSkillHistory=()=>call<SkillObservation[]>("list","skill");
export const saveJumpHistory=(r:JumpHistoryRecord)=>call<void>("put","jump",r);
export const saveSymGoal=(r:SymGoalRecord)=>call<void>("put","sym",r);
export const clearLocalRecords=()=>call<void>("clear");
export async function migrateLegacyHistory():Promise<{imported:number;skipped:number}>{
 // Importing explicitly associates unsigned historical rows with the currently
 // connected verified account. Do not read the page-origin DB during normal use.
 const lease=accountLease();if(!lease)throw new Error("Connect a verified account first.");
 const old=await import("./database");
 const groups=[["jump",await old.listJumpHistory()],["sym",[await old.getSymGoal()].filter(Boolean)],["training",await old.listTrainingSnapshots()],["finance",await old.listFinanceSnapshots()]] as const;
 let imported=0,skipped=0;
 for(const [kind,rows] of groups)for(let i=0;i<rows.length;i+=50){
   const r=await call<{imported:number;skipped:number}>("import",kind,rows.slice(i,i+50),lease);imported+=r.imported;skipped+=r.skipped;
 }
 // Only erase legacy records after the worker acknowledges every valid row.
 // Unrecognized historical records remain where they were for manual recovery.
 if(skipped===0)await old.clearLocalRecords();
 return {imported,skipped};
}
