// Worker-only storage; account identity comes from the verified API key.
import {openDB,type DBSchema} from "idb";
import {normalizeProfile,DEFAULT_PROFILE,type GoalProfile} from "../api/goal-profile";
interface ProfileDB extends DBSchema{profiles:{key:number;value:GoalProfile};migrations:{key:string;value:boolean}}
const db=()=>openDB<ProfileDB>("tc-private-goals",2,{upgrade(d,old){if(old<1)d.createObjectStore("profiles");if(old<2)d.createObjectStore("migrations");}});
function valid(owner:number){if(!Number.isSafeInteger(owner)||owner<=0)throw new Error("Verified account required.");}
export async function readProfile(owner:number):Promise<GoalProfile>{
 valid(owner);const d=await db();try{return normalizeProfile(await d.get("profiles",owner)??DEFAULT_PROFILE);}finally{d.close();}
}
export async function manualMigrationUsed(){const d=await db();try{return (await d.get("migrations","legacy-manual"))===true;}finally{d.close();}}
export async function updateProfile(owner:number,raw:unknown,expected:number,adoptManual=false):Promise<{ok:boolean;profile:GoalProfile;migrated?:boolean}>{
 valid(owner);const d=await db();
 try{
  const tx=d.transaction(["profiles","migrations"],"readwrite"),store=tx.objectStore("profiles"),migrations=tx.objectStore("migrations"),prior=normalizeProfile(await store.get(owner));
  if(expected!==prior.revision){await tx.done;return {ok:false,profile:prior};}
  if(adoptManual&&(prior.manual||await migrations.get("legacy-manual"))){await tx.done;return {ok:false,profile:prior,migrated:true};}
  const profile=normalizeProfile({...normalizeProfile(raw),revision:prior.revision+1});
  await store.put(profile,owner);if(adoptManual)await migrations.put(true,"legacy-manual");await tx.done;return {ok:true,profile};
 }finally{d.close();}
}
