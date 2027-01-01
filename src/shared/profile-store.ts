// Worker-only storage; account identity comes from the verified API key.
import {openDB,type DBSchema} from "idb";
import {normalizeProfile,DEFAULT_PROFILE,type GoalProfile} from "../api/goal-profile";
interface ProfileDB extends DBSchema{profiles:{key:number;value:GoalProfile}}
const db=()=>openDB<ProfileDB>("tc-private-goals",1,{upgrade(d){d.createObjectStore("profiles");}});
function valid(owner:number){if(!Number.isSafeInteger(owner)||owner<=0)throw new Error("Verified account required.");}
export async function readProfile(owner:number):Promise<GoalProfile>{
 valid(owner);const d=await db();try{return normalizeProfile(await d.get("profiles",owner)??DEFAULT_PROFILE);}finally{d.close();}
}
export async function updateProfile(owner:number,raw:unknown,expected:number):Promise<{ok:boolean;profile:GoalProfile}>{
 valid(owner);const d=await db();
 try{
  const tx=d.transaction("profiles","readwrite"),prior=normalizeProfile(await tx.store.get(owner));
  if(expected!==prior.revision){await tx.done;return {ok:false,profile:prior};}
  const profile=normalizeProfile({...normalizeProfile(raw),revision:prior.revision+1});
  await tx.store.put(profile,owner);await tx.done;return {ok:true,profile};
 }finally{d.close();}
}
