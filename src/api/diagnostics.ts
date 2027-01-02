import {FAILURE_LABELS,type FailureKind,type FailureInfo} from "./request-governor";
import type {CompanionSettings} from "./account-settings";
type HealthRow={ok:boolean;updatedAt?:number;stale?:boolean;errorCode?:number;failure?:FailureInfo};
type Health={used:number;budget:number;blockedUntil:number;nextEligibleAt?:number;queued?:number;core:Record<string,HealthRow>;extras:Record<string,HealthRow>};
const FIXED_SECTIONS=new Set(["basic","bars","cooldowns","money","travel","networth","stocks","job","jobpoints","perks","refills","battlestats","gym","travelinventory","merits","honors","education","missions","organizedcrime","virus","skills","criminalrecord","property","workstats","medals","stockCatalogue","bankRates","itemCatalogue","companies","meritCatalogue","educationCatalogue","museumCatalogue","gymCatalogue","calendarCatalogue","activityToday","activityYesterday","progressCurrent","progress7","progress30","progressDetailCurrent","progressDetail7","progressDetail30","racing","racingrecords","crimeCatalogue","crimeToday","crimeYesterday","ownChain"]);
const finite=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)&&x>=0?Math.floor(x):undefined;
const bucket=(name:string)=>FIXED_SECTIONS.has(name)?name:["inventory","quote","honor","medal","crimeStat","subcrime"].find(k=>name.startsWith(k+":"))??"other";
const statuses=new Set(Object.keys(FAILURE_LABELS));
const rowKind=(r:HealthRow):FailureKind|"unknown"|undefined=>r.failure&&statuses.has(r.failure.kind)?r.failure.kind:r.ok&&!r.stale?undefined:"unknown";
/** Explicit export allowlist: never include account ID, name, key, lease,
 * request URL, raw fields, diagnostic messages, user-specific item IDs,
 * exact observation times, balance, inventory or personal goals. */
export function redactedDiagnostics(health:Health|undefined,settings:CompanionSettings,connected:boolean,now:number,version:string,transport={coreReplyFailed:false,extraReplyFailed:false}){
 const sections:Record<string,{fresh:number;stale:number;unavailable:number;oldestAgeMinutes?:number;failures:Record<string,number>;codes:number[];http:number[]}>={};
 for(const [name,r] of [...Object.entries(health?.core??{}),...Object.entries(health?.extras??{})]){
  const key=bucket(name),s=sections[key]??={fresh:0,stale:0,unavailable:0,failures:{},codes:[],http:[]};
  if(r.ok){if(r.stale)s.stale++;else s.fresh++;}else s.unavailable++;
  const ts=finite(r.updatedAt);if(ts!==undefined&&ts<=now)s.oldestAgeMinutes=Math.max(s.oldestAgeMinutes??0,Math.floor((now-ts)/60000));
  const kind=rowKind(r);if(kind)s.failures[kind]=(s.failures[kind]??0)+1;
  const code=finite(r.failure?.code??r.errorCode),http=finite(r.failure?.httpStatus);
  if(code!==undefined&&code<=999&&!s.codes.includes(code))s.codes.push(code);
  if(http!==undefined&&http>=100&&http<=599&&!s.http.includes(http))s.http.push(http);
 }
 return JSON.stringify({format:"companion-sync-diagnostics-v1",version:/^[0-9]+\.[0-9]+\.[0-9]+(?:-rc\.[0-9]+)?$/.test(version)?version:"unknown",connected:connected===true,transport:{coreReplyFailed:transport.coreReplyFailed===true,extraReplyFailed:transport.extraReplyFailed===true},controls:{activeSync:settings.autoSync===true,backgroundSync:settings.backgroundSync===true,jumpMonitoring:settings.jumpMonitoring===true,activity:settings.activityLogs===true,crimeEvidence:settings.crimeEvidence===true,progress:settings.progressSync===true,notifications:settings.notifications===true},budget:{used:finite(health?.used),limit:finite(health?.budget),retryInSeconds:health&&finite(health.blockedUntil)!>now?Math.ceil((health.blockedUntil-now)/1000):0,queued:finite(health?.queued),nextEligibleInSeconds:health&&finite(health.nextEligibleAt)!>now?Math.ceil((health.nextEligibleAt!-now)/1000):0},sections},null,2);
}
