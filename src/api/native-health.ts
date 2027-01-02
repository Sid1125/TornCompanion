/** Local diagnostic state is deliberately allowlisted: no account values,
 * keys, raw errors, DOM text, query/hash payloads, IDs or markup. */
import type {PageKind} from "./page-context";
import type {Sections} from "./account-sync";
import {failureFrom,type FailureKind,type ReadResult} from "./request-governor";
import {HONOR_CATEGORIES,MEDAL_CATEGORIES} from "./torn-endpoints";
import type {MountDiagnostic} from "../content/native-layout";
import type {BadgeStatus} from "../content/native-badges";
export interface NativeDiagnostic extends MountDiagnostic{badges:BadgeStatus}
type Source="core"|"extra";
type Dependency={label:string;source:Source;keys:readonly string[];age:number};
const MIN=60_000,HOUR=60*MIN;
const d=(label:string,source:Source,key:string|string[],age:number):Dependency=>({label,source,keys:typeof key==="string"?[key]:key,age});
const bars=d("Bars","core","bars",95_000),cooldown=d("Cooldowns","core","cooldowns",95_000),money=d("Wallet and bank","core","money",6*MIN),basic=d("Player status","core","basic",6*MIN);
const inventory=d("Jump inventory categories","extra",["inventory:Candy","inventory:Booster","inventory:Drug"],30*MIN);
const catalogue=d("Item catalogue","extra","itemCatalogue",48*HOUR);
const travel=d("Travel status","core","travel",2*MIN);
const deps:Record<PageKind,Dependency[]>={
 home:[basic,bars,cooldown,money,travel],
 gym:[bars,cooldown,d("Battle stats","extra","battlestats",15*MIN),d("Gym unlocks","extra","gym",30*MIN),d("Gym catalogue","extra","gymCatalogue",48*HOUR)],
 items:[money,inventory,catalogue],market:[money,inventory,catalogue],
 bank:[money],stocks:[money,d("Stock holdings","extra","stocks",15*MIN),d("Stock catalogue","extra","stockCatalogue",15*MIN)],
 awards:[d("Honors","extra",HONOR_CATEGORIES.map(k=>"honor:"+k),48*HOUR),d("Medals","extra",MEDAL_CATEGORIES.map(k=>"medal:"+k),48*HOUR)],
 education:[money,d("Education status","extra","education",30*MIN),d("Education catalogue","extra","educationCatalogue",48*HOUR)],
 crimes:[bars,d("Skills","extra","skills",60*MIN),d("Crime record","extra","criminalrecord",60*MIN)],
 missions:[d("Missions","extra","missions",30*MIN)],
 faction:[bars,d("Own organized crime","extra","organizedcrime",30*MIN)],
 travel:[travel,money,d("Travel inventory","extra","travelinventory",15*MIN)],
 museum:[catalogue,d("Collections","extra","museumCatalogue",48*HOUR),inventory],
 points:[money,bars,d("Refills","extra","refills",30*MIN)],
 company:[d("Job","extra","job",35*MIN),d("Job points","extra","jobpoints",20*MIN),d("Company catalogue","extra","companies",26*HOUR)],
 racing:[d("Skills","extra","skills",60*MIN),d("Own races","extra","racing",60*MIN),d("Track records","extra","racingrecords",60*MIN)],
 hospital:[basic,cooldown],jail:[basic],
};
const kinds:FailureKind[]=["permission","key","budget","rate-limit","offline","service","api","schema","storage","paused","internal"];
export type FreshnessState="fresh"|"partial"|"stale"|"unavailable";
export interface CoverageRow{label:string;state:FreshnessState;fresh:number;total:number;oldestMinutes?:number;failures:FailureKind[]}
function observation(r:ReadResult|undefined,now:number,age:number){
 const at=r?.ok?r.updatedAt:undefined,ms=typeof at==="number"&&Number.isFinite(at)&&at<=now?now-at:undefined;
 const kind=r?failureFrom(r)?.kind:undefined;
 return {fresh:!!r?.ok&&!r.stale&&ms!==undefined&&ms<=age,stale:!!r?.ok,minutes:ms===undefined?undefined:Math.floor(ms/MIN),failure:kind&&kinds.includes(kind)?kind:undefined};
}
export function contextFreshness(page:PageKind,core:Sections,extra:Sections,now:number):CoverageRow[]{
 return deps[page].map(dep=>{
  const rows=dep.keys.map(k=>observation((dep.source==="core"?core:extra)[k],now,dep.age));
  const count=rows.filter(r=>r.fresh).length,ages=rows.flatMap(r=>r.minutes===undefined?[]:[r.minutes]);
  return {label:dep.label,state:count===rows.length?"fresh":count?"partial":rows.some(r=>r.stale)?"stale":"unavailable",fresh:count,total:rows.length,oldestMinutes:ages.length?Math.max(...ages):undefined,failures:[...new Set(rows.flatMap(r=>r.failure?[r.failure]:[]))]};
 });
}
export function coverageSummary(rows:CoverageRow[]){
 if(rows.every(r=>r.state==="fresh"))return "Expected API observations are recent";
 if(rows.every(r=>r.state==="unavailable"))return "Required API observations unavailable";
 return "Partial or stale API observations";
}
