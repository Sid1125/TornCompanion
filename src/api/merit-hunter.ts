export type RequirementStatus="verified"|"user-entered"|"unverified";
export interface MeritCandidate {id:string;name:string;requirement:string;remaining:number;effortMinutes:number;status:RequirementStatus;source?:string;unlocked:boolean;notes?:string;}
export interface MeritRecommendation extends MeritCandidate {effortScore:number;confidence:"high"|"medium"|"low";}
export function rankMeritCandidates(items:MeritCandidate[]):MeritRecommendation[]{
 return items.filter(x=>!x.unlocked&&Number.isFinite(x.remaining)&&x.remaining>0&&Number.isFinite(x.effortMinutes)&&x.effortMinutes>=0)
 .map(x=>({...x,effortScore:x.effortMinutes/Math.max(1,x.remaining),confidence:(x.status==="verified"?"high":x.status==="user-entered"?"medium":"low") as "high"|"medium"|"low"}))
 .sort((a,b)=>a.effortMinutes-b.effortMinutes||a.effortScore-b.effortScore);
}
export function meritProgress(current:number,target:number){const c=Number.isFinite(current)?Math.max(0,current):0;const t=Number.isFinite(target)?Math.max(0,target):0;return {current:c,target:t,remaining:Math.max(0,t-c),percent:t?Math.min(100,Math.round(c/t*100)):0,complete:t>0&&c>=t};}
