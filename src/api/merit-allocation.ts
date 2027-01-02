import {body,rec,num,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
import type {Focus} from "./goal-profile";
const RULES={
 "Education Length":{unit:"% shorter base course time",per:2,focus:"merits",note:"Future courses only; current course unchanged."},
 "Bank Interest":{unit:"% bonus to base bank interest",per:5,focus:"money",note:"Future investments only; no change to locked investment."},
 "Nerve Bar":{unit:" extra maximum nerve",per:1,focus:"activities",note:"Increases capacity, not regeneration."},
 "Crime Progression":{unit:"% bonus to crime experience and skill gain",per:1,focus:"activities",note:"Does not establish success probability."},
 "Brawn":{unit:"% passive strength bonus",per:3,focus:"training",note:"Fighting stat modifier, not raw gym gains."},
 "Sharpness":{unit:"% passive speed bonus",per:3,focus:"training",note:"Fighting stat modifier, not raw gym gains."},
 "Protection":{unit:"% passive defense bonus",per:3,focus:"training",note:"Fighting stat modifier, not raw gym gains."},
 "Evasion":{unit:"% passive dexterity bonus",per:3,focus:"training",note:"Fighting stat modifier, not raw gym gains."},
 "Life Points":{unit:"% maximum life bonus",per:5,focus:"balanced",note:"Passive maximum life modifier."},
 "Addiction Mitigation":{unit:"% addiction-effect reduction",per:2,focus:"training",note:"No inferred addiction or gym-access guarantee."},
 "Employee Effectiveness":{unit:" employee effectiveness",per:1,focus:"activities",note:"No effect for company directors."}
} as const;
export const meritCost=(level:number)=>level*(level+1)/2;
export interface MeritOption {id:number;name:string;current:number;next:number;cost:number;target:number;totalCost:number;effect:string;note:string;focus:Focus}
export function meritAllocation(extra:Sections,focus:Focus,now:number){
 const unavailable=(reason:string)=>({reason,available:undefined as number|undefined,options:[] as MeritOption[]});
 if(!fresh(extra.merits,now,60*60000)||!fresh(extra.meritCatalogue,now,48*3600000))return unavailable("Recent personal upgrade levels and merit catalogue required.");
 const account=rec(rec(body(extra.merits))?.merits),defs=rec(body(extra.meritCatalogue))?.merits;
 const available=num(account?.available),used=num(account?.used),upgrades=account?.upgrades;
 if(available===undefined||used===undefined||![available,used].every(x=>Number.isSafeInteger(x)&&x>=0)||!Array.isArray(upgrades)||!Array.isArray(defs))return unavailable("Merit balance or upgrade schema unavailable.");
 const level=new Map<number,number>(),names=new Map<number,string>();
 for(const raw of defs){const r=rec(raw),id=num(r?.id),name=r?.name;if(id===undefined||!Number.isSafeInteger(id)||id<=0||typeof name!=="string"||names.has(id))return unavailable("Unrecognized merit catalogue; no points assumed.");names.set(id,name);}
 for(const raw of upgrades){const r=rec(raw),id=num(r?.id),v=num(r?.level);if(id===undefined||v===undefined||!Number.isSafeInteger(v)||v<0||v>10||!names.has(id)||level.has(id))return unavailable("Upgrade levels are incomplete or ambiguous.");level.set(id,v);}
 // Omitted upgrades may be level zero only when all allocated points reconcile.
 if([...level.values()].reduce((s,l)=>s+meritCost(l),0)!==used||!names.size)return unavailable("Allocated levels do not reconcile with used merits; no scenario inferred.");
 const options:MeritOption[]=[];
 for(const [id,name] of names){const rule=RULES[name as keyof typeof RULES],current=level.get(id)??0;if(!rule||current>=10)continue;
  let target=current;while(target<10&&meritCost(target+1)-meritCost(current)<=available)target++;
  options.push({id,name,current,next:current+1,cost:current+1,target,totalCost:meritCost(target)-meritCost(current),effect:"+"+rule.per*(target-current)+rule.unit,note:rule.note,focus:rule.focus});
 }
 options.sort((a,b)=>Number(b.target>b.current)-Number(a.target>a.current)||Number(b.focus===focus)-Number(a.focus===focus)||a.cost-b.cost||a.name.localeCompare(b.name));
 return {available,reason:"Each option independently spends the same unallocated balance. Not a combined allocation or reset recommendation.",options};
}
