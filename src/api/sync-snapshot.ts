import type {Sections} from "./account-sync";
import {failureFrom} from "./request-governor";
import type {CompanionSettings} from "./account-settings";
import type {JumpRun} from "./jump-guide";
const MIN=60_000,HOUR=60*MIN;
const TTL:Record<string,number>={basic:5*MIN,bars:30_000,cooldowns:30_000,travel:MIN,money:5*MIN,networth:30*MIN,stocks:5*MIN,job:30*MIN,jobpoints:15*MIN,perks:30*MIN,refills:5*MIN,battlestats:15*MIN,gym:15*MIN,travelinventory:5*MIN,merits:30*MIN,education:5*MIN,missions:5*MIN,organizedcrime:5*MIN,virus:5*MIN,skills:15*MIN,criminalrecord:15*MIN,property:30*MIN,workstats:30*MIN,honors:HOUR,medals:HOUR,racing:HOUR,racingrecords:HOUR,ownChain:30*MIN,stockCatalogue:5*MIN,bankRates:30*MIN,companies:24*HOUR,activityToday:5*MIN,activityYesterday:HOUR,crimeToday:10*MIN,crimeYesterday:2*HOUR,progressCurrent:30*MIN,progressDetailCurrent:30*MIN,progress7:12*HOUR,progress30:12*HOUR,progressDetail7:12*HOUR,progressDetail30:12*HOUR};
export function sectionTTL(key:string):number{
 if(key.startsWith("inventory:")||key.startsWith("quote:"))return 15*MIN;
 if(/^(honor|medal|crimeStat):/.test(key))return HOUR;
 if(key.endsWith("Catalogue")||key.startsWith("subcrime:"))return 24*HOUR;
 return TTL[key]??15*MIN;
}
export function ageSections(sections:Sections,now:number):Sections{
 return Object.fromEntries(Object.entries(sections).map(([k,v])=>[k,v.ok&&!v.stale&&(v.updatedAt>now||now-v.updatedAt>=sectionTTL(k))?{...v,stale:true}:v]));
}
export function enabledExtras(sections:Sections,s:CompanionSettings):Sections{
 return Object.fromEntries(Object.entries(sections).filter(([k])=>{
  if(k.startsWith("activity")&&!s.activityLogs)return false;
  if(["crimeToday","crimeYesterday"].includes(k)&&(!s.activityLogs||!s.crimeEvidence))return false;
  if((k.startsWith("progress")||k.startsWith("crimeStat:")||k.startsWith("subcrime:")||["crimeCatalogue","racing","racingrecords","ownChain"].includes(k))&&!s.progressSync)return false;
  return true;
 }));
}
export interface SavedSnapshot{version:1;owner:number;core:Sections;extras:Sections;lastOptional:number;lastCore:number;jumpRun?:JumpRun}
export function retrySummary(core:Sections,extras:Sections,now:number,blockedUntil:number){
 const all=Object.values({...core,...extras}),queued=all.filter(r=>failureFrom(r)?.kind==="budget"),permissions=all.filter(r=>failureFrom(r)?.kind==="permission").length;
 const times=queued.flatMap(r=>{const n=failureFrom(r)?.retryAt;return typeof n==="number"&&Number.isFinite(n)?[n]:[];});
 const retryAt=Math.max(blockedUntil>now?blockedUntil:0,times.length?Math.min(...times):0);
 return {queued:queued.length,permissions,nextEligibleAt:retryAt||undefined};
}
