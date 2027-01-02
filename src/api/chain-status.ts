import {rec,body,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
/** Documented nullable user/bars.chain. A cached timeout is not proof of a
 * completed/broken chain. Never obtains opponent details or attack targets. */
export function chainStatus(core:Sections,now:number){
 const section=core.bars;if(!fresh(section,now,95_000))return {state:"unknown" as const};
 const raw=rec(rec(body(section))?.bars)?.chain;
 if(raw===null)return {state:"none" as const};
 const c=rec(raw);
 const valid=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0?x:undefined;
 const id=valid(c?.id),current=valid(c?.current),max=valid(c?.max),timeout=valid(c?.timeout),start=valid(c?.start),end=valid(c?.end),cooldown=valid(c?.cooldown);
 if(!c||current===undefined||max===undefined||timeout===undefined||cooldown===undefined)return {state:"unknown" as const};
 if(cooldown>now/1000)return {state:"cooldown" as const,until:cooldown*1000,current,max};
 if(current===0||end!==undefined&&end>0&&end*1000<=section.updatedAt)return {state:"none" as const};
 if(!id||!start||max<current||timeout<=0||timeout>3600)return {state:"unknown" as const};
 const until=section.updatedAt+timeout*1000;
 return {state:until>now?"active" as const:"verify" as const,until,current,max,id,start,observedAt:section.updatedAt};
}
