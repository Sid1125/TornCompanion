import {openDB} from "idb";
import type {SavedSnapshot} from "../api/sync-snapshot";
import type {CacheEntry,FailureInfo,GovernorState} from "../api/request-governor";
const db=()=>openDB("tc-private-observations",1,{upgrade(d){d.createObjectStore("data");}});
// This database is on extension origin only, never Torn or chrome.storage.local.
// The opaque scope is stored alongside a remembered credential in its private
// credential DB; a new connection always gets a new scope.
const id=(scope:string,key:string)=>scope+":"+key;
async function get<T>(scope:string,key:string):Promise<T|undefined>{const d=await db();try{return await d.get("data",id(scope,key));}finally{d.close();}}
async function put(scope:string,key:string,value:unknown){const d=await db();try{await d.put("data",value,id(scope,key));}finally{d.close();}}
export const snapshotStore={
 readBudget:()=>get<GovernorState>("device","budget"),
 writeBudget:(v:GovernorState)=>put("device","budget",v),
 read:(scope:string)=>get<SavedSnapshot>(scope,"snapshot"),
 write:(scope:string,s:SavedSnapshot)=>put(scope,"snapshot",s),
 readEntry:(scope:string,k:string)=>get<CacheEntry>(scope,"entry:"+k),
 writeEntry:(scope:string,k:string,v:CacheEntry)=>put(scope,"entry:"+k,v),
 readDenial:(scope:string,k:string)=>get<{until:number;failure:FailureInfo}>(scope,"denied:"+k),
 writeDenial:(scope:string,k:string,v:{until:number;failure:FailureInfo})=>put(scope,"denied:"+k,v),
 async prune(scope:string,now:number){const d=await db();try{const tx=d.transaction("data","readwrite");const prefix=scope+":entry:";for(const raw of await tx.store.getAllKeys()){if(typeof raw!=="string"||!raw.startsWith(prefix)||! /^(?:progress:(?:detail:)?historic:|activity:day:|crime:day:)/.test(raw.slice(prefix.length)))continue;const v=await tx.store.get(raw) as CacheEntry|undefined;if(v&&now-v.updatedAt>3*86400_000)await tx.store.delete(raw);}await tx.done;}finally{d.close();}},
 async purge(scope?:string,predicate?:(key:string)=>boolean){const d=await db();try{const tx=d.transaction("data","readwrite");for(const raw of await tx.store.getAllKeys()){if(typeof raw==="string"&&raw!=="device:budget"&&(!scope||raw.startsWith(scope+":"))&&(!predicate||predicate(raw.slice((scope?.length??-1)+1))))await tx.store.delete(raw);}await tx.done;}finally{d.close();}}
};
