import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import fixture from "../../fixtures/account.json";
const event = <T extends (...args:any[])=>unknown>() => {
  const listeners:T[]=[];
  return {listeners,addListener:(listener:T)=>listeners.push(listener)};
};
const fixtureKey="FixtureOnly12345";
const makeStorage=()=> {
  const all:Record<string,unknown>={};
  return {all,get:async(keys:string|string[]|null)=>keys===null?{...all}:Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in all).map(k=>[k,all[k]])),set:async(data:Record<string,unknown>)=>{Object.assign(all,data);},remove:async(keys:string|string[])=>{for(const k of Array.isArray(keys)?keys:[keys])delete all[k];},setAccessLevel:vi.fn(async()=>{})};
};
it("integrates worker messages, private key transport, deduped notifications and global shutoff",async()=>{
 const local=makeStorage(),session=makeStorage(),alarms=new Map<string,{name:string;scheduledTime:number}>();
 const onMessage=event<(msg:any,sender:any,respond:(value:any)=>void)=>boolean>();
 const onAlarm=event<(alarm:{name:string})=>void>();
 const onClicked=event<(id:string)=>void>();
 const onButtonClicked=event<(id:string,i:number)=>void>();
 const chromeMock={
  storage:{local,session},
  runtime:{id:"fixture-extension",getURL:(path:string)=>"chrome-extension://fixture-extension/"+path,onMessage,onInstalled:event(),onStartup:event()},
  action:{onClicked:event()},tabs:{create:vi.fn(async()=>{})},
  alarms:{onAlarm,getAll:async()=>[...alarms.values()],clear:async(name:string)=>alarms.delete(name),create:async(name:string,info:{when?:number;periodInMinutes?:number})=>{alarms.set(name,{name,scheduledTime:info.when??Date.now()+300000});}},
  notifications:{getAll:(cb:(obj:object)=>void)=>cb({}),clear:vi.fn(async()=>true),create:vi.fn((_id:string,_options:object,cb:()=>void)=>cb()),onClicked,onButtonClicked}
 };
 vi.stubGlobal("chrome",chromeMock);
 const all=fixture.responses as Record<string,unknown>;
 const fetcher=vi.fn(async function(this:unknown,url:string,init:RequestInit){
  expect(this).toBeUndefined();
  const u=new URL(url);
  expect(u.origin).toBe("https://api.torn.com");
  expect(u.searchParams.has("key")).toBe(false);
  expect(init.headers).toEqual({Authorization:"ApiKey "+fixtureKey});
  const path=u.pathname.slice(4);
  const cat=u.searchParams.get("cat");
  const data=all[cat&&path!=="torn/items"?path+"?cat="+cat:path]??{honors:[]};
  return new Response(JSON.stringify(data),{status:200});
 });
 vi.stubGlobal("fetch",fetcher);
 await import("../background/service-worker");
 const send=(msg:object,from="chrome-extension://fixture-extension/index.html")=>new Promise<any>(resolve=>{
  const accepted=onMessage.listeners[0](msg,{id:"fixture-extension",url:from},resolve);if(!accepted)resolve({rejected:true});
 });
 try{
  expect(await send({type:"COMPANION_SET_KEY",key:fixtureKey},"https://www.torn.com/gym.php")).toMatchObject({ok:false});
  expect(fetcher).not.toHaveBeenCalled();
  expect(await send({type:"COMPANION_SET_KEY",key:fixtureKey})).toMatchObject({ok:true});
  const first=await send({type:"COMPANION_REFRESH"});
  expect(first).toMatchObject({ok:true,data:{bars:{ok:true}}});
  const count=fetcher.mock.calls.length;
  const second=await send({type:"COMPANION_REFRESH"});
  expect(second.updatedAt).toBe(first.updatedAt);
  expect(fetcher.mock.calls.length).toBe(count);
  expect(alarms.has("tc-auto:drug")).toBe(true);
  expect(alarms.get("tc-auto:drug")?.scheduledTime).toBe(first.data.cooldowns.updatedAt+1200000);
  expect(JSON.stringify(first)).not.toContain(fixtureKey);
  expect(JSON.stringify(local.all)).not.toContain(fixtureKey);
  expect(JSON.stringify(Object.fromEntries(Object.entries(session.all).filter(([k])=>k!=="tornApiKey")))).not.toContain(fixtureKey);
  const status=await send({type:"COMPANION_GET_STATUS"});
  await send({type:"COMPANION_SETTINGS",settings:{...status.settings,notifications:false}});
  expect([...alarms.keys()].filter(a=>a.startsWith("tc-auto:"))).toEqual([]);
  expect(await send({type:"COMPANION_CLEAR_KEY"})).toMatchObject({ok:true});
  expect(session.all.tornApiKey).toBeUndefined();
  expect(Object.keys(session.all).filter(k=>k.startsWith("tc:cache:"))).toEqual([]);
  expect(await send({type:"COMPANION_GET_STATUS"})).toMatchObject({connected:false});
 }finally{vi.unstubAllGlobals();}
});
