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
 local.all.jumpPresets=[{id:"legacy",name:"Legacy private plan",notes:"Do not mix",items:[]}];
 let failHealthWrite=false;const save=session.set;session.set=async data=>{if(failHealthWrite&&"tc:last-sync-health" in data)throw Error(fixtureKey);await save(data);};
 const onMessage=event<(msg:any,sender:any,respond:(value:any)=>void)=>boolean>();
 const onAlarm=event<(alarm:{name:string})=>void>();
 const onClicked=event<(id:string)=>void>();
 const onButtonClicked=event<(id:string,i:number)=>void>();
 const chromeMock={
  storage:{local,session,onChanged:event()},
  runtime:{id:"fixture-extension",getURL:(path:string)=>"chrome-extension://fixture-extension/"+path,onMessage,onInstalled:event(),onStartup:event()},
  action:{onClicked:event()},tabs:{create:vi.fn(async()=>{})},
  alarms:{onAlarm,getAll:async()=>[...alarms.values()],clear:async(name:string)=>alarms.delete(name),create:async(name:string,info:{when?:number;periodInMinutes?:number})=>{alarms.set(name,{name,scheduledTime:info.when??Date.now()+300000});}},
  notifications:{getAll:(cb:(obj:object)=>void)=>cb({}),clear:vi.fn(async()=>true),create:vi.fn((_id:string,_options:object,cb:()=>void)=>cb()),onClicked,onButtonClicked}
 };
 vi.stubGlobal("chrome",chromeMock);
 let now=Date.UTC(2027,0,1,12,1);
 const clock=vi.spyOn(Date,"now").mockImplementation(()=>now);
 const all=structuredClone(fixture.responses) as Record<string,any>;
 for(const [k,v] of Object.entries(all)){
   if(k.startsWith("user/inventory")&&v.inventory)v.inventory.timestamp=now/1000;
   if(k.startsWith("market/")&&v.itemmarket)v.itemmarket.cache_timestamp=now/1000;
 }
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
  expect(alarms.has("tc-jump-watch")).toBe(true);
  const first=await send({type:"COMPANION_REFRESH"});
  expect(first).toMatchObject({ok:true,data:{bars:{ok:true}}});
  const count=fetcher.mock.calls.length;
  failHealthWrite=true;
  const [second,third]=await Promise.all([send({type:"COMPANION_REFRESH"},"https://www.torn.com/gym.php"),send({type:"COMPANION_REFRESH"},"https://www.torn.com/item.php")]);
  expect(second).toEqual(third);expect(second.ok).toBe(true);
  expect((await send({type:"COMPANION_GET_STATUS"})).health.auxiliaryWarning).toBe("Sync health storage unavailable");
  failHealthWrite=false;
  expect(second.updatedAt).toBe(first.updatedAt);
  expect(fetcher.mock.calls.length).toBe(count);
  expect(alarms.has("tc-auto:drug")).toBe(true);
  expect(alarms.get("tc-auto:drug")?.scheduledTime).toBe(first.data.cooldowns.updatedAt+1200000);
  expect(JSON.stringify(first)).not.toContain(fixtureKey);
  expect(JSON.stringify(local.all)).not.toContain(fixtureKey);
  expect(JSON.stringify(Object.fromEntries(Object.entries(session.all).filter(([k])=>k!=="tornApiKey")))).not.toContain(fixtureKey);
  // Advance beyond the short core TTL. The watcher must discover readiness
  // without a UI refresh even though ordinary background sync is disabled.
  now+=60_000;
  all["user/bars"].bars.energy.current=1000;
  all["user/cooldowns"].cooldowns.drug=0;
  onAlarm.listeners[0]({name:"tc-jump-watch"});
  await vi.waitFor(async()=>expect((await send({type:"COMPANION_GET_STATUS"})).reminders.jump).toMatchObject({label:"Happy Jump Ready",ready:true}));
  expect(alarms.has("tc-auto:jump")).toBe(true);
  const beforeProfile=await send({type:"COMPANION_PROFILE",action:"get"});
  expect(beforeProfile.profile).toMatchObject({revision:0,focus:"balanced"});
  const saved=await send({type:"COMPANION_PROFILE",action:"save",lease:beforeProfile.lease,expectedRevision:0,profile:{...beforeProfile.profile,focus:"training",keepIds:[206],watch:[{id:206,buyBelow:900000}],jump:{enabled:true,target:12500},manual:{presets:[],merits:[],money:[]},apiKey:fixtureKey}});
  expect(saved).toMatchObject({ok:true,profile:{revision:1,focus:"training",keepIds:[206],jump:{target:12500}}});
  expect(JSON.stringify(saved)).not.toContain(fixtureKey);
  expect(await send({type:"COMPANION_PROFILE",action:"save",lease:beforeProfile.lease,expectedRevision:0,profile:{focus:"money"}})).toMatchObject({ok:false,profile:{revision:1,focus:"training"}});
  expect((await send({type:"COMPANION_GET_STATUS"})).profile).toMatchObject({revision:1,focus:"training"});
  // Current watch candidate is a documented quote from the jump watcher.
  expect((await send({type:"COMPANION_GET_STATUS"})).reminders["watch:206"]).toMatchObject({ready:true});
  onAlarm.listeners[0]({name:"tc-auto:watch:206"});
  await vi.waitFor(()=>expect(chromeMock.notifications.create).toHaveBeenCalledWith("tc-auto:watch:206",expect.objectContaining({message:expect.stringContaining("price meets saved threshold")}),expect.any(Function)));
  onAlarm.listeners[0]({name:"tc-auto:jump"});
  await vi.waitFor(()=>expect(chromeMock.notifications.create).toHaveBeenCalledWith("tc-auto:jump",expect.objectContaining({title:"Happy Jump Ready"}),expect.any(Function)));
  const delivered=chromeMock.notifications.create.mock.calls.length;
  onAlarm.listeners[0]({name:"tc-auto:jump"});
  await new Promise(r=>setTimeout(r,30));
  expect(chromeMock.notifications.create.mock.calls.length).toBe(delivered);
  // A later stale/blocked observation cancels the ready notification and
  // may not re-announce an old ready event.
  now+=60_000;all["user/cooldowns"].cooldowns.drug=400;
  onAlarm.listeners[0]({name:"tc-jump-watch"});
  await vi.waitFor(async()=>expect((await send({type:"COMPANION_GET_STATUS"})).reminders.jump.ready).toBe(false));
  expect(chromeMock.notifications.clear).toHaveBeenCalledWith("tc-auto:jump");
  const status=await send({type:"COMPANION_GET_STATUS"});
  await send({type:"COMPANION_SETTINGS",settings:{...status.settings,notifications:false,autoSync:false}});
  const pausedCount=fetcher.mock.calls.length;
  expect(await send({type:"COMPANION_MARKET_PRICE",itemId:206,automatic:true},"https://www.torn.com/page.php?sid=ItemMarket")).toMatchObject({ok:false,error:"Automatic sync is paused."});
  expect(fetcher.mock.calls.length).toBe(pausedCount);
  expect([...alarms.keys()].filter(a=>a.startsWith("tc-auto:"))).toEqual([]);
  expect(alarms.has("tc-jump-watch")).toBe(false);
  expect(await send({type:"COMPANION_CLEAR_KEY"})).toMatchObject({ok:true});
  expect(session.all.tornApiKey).toBeUndefined();
  expect(Object.keys(session.all).filter(k=>k.startsWith("tc:cache:"))).toEqual([]);
  expect(await send({type:"COMPANION_GET_STATUS"})).toMatchObject({connected:false,profile:undefined});
  expect(await send({type:"COMPANION_PROFILE",action:"get"})).toMatchObject({ok:false});
  // The same verified account restores its own preferences after reconnect.
  expect(await send({type:"COMPANION_SET_KEY",key:fixtureKey})).toMatchObject({ok:true});
  expect(await send({type:"COMPANION_PROFILE",action:"get"})).toMatchObject({ok:true,profile:{revision:1,focus:"training",keepIds:[206],jump:{target:12500}}});
  // A second verified owner must not inherit the first owner's preferences or history.
  await send({type:"COMPANION_CLEAR_KEY"});
  all["key/info"].info.user.id=987655;
  expect(await send({type:"COMPANION_SET_KEY",key:fixtureKey})).toMatchObject({ok:true});
  expect(await send({type:"COMPANION_PROFILE",action:"get"})).toMatchObject({ok:true,profile:{revision:0,focus:"balanced",keepIds:[],jump:undefined}});
  expect(await send({type:"COMPANION_PROFILE",action:"save",lease:beforeProfile.lease,expectedRevision:0,profile:{focus:"money"}})).toMatchObject({ok:false,error:"Account connection changed. Refresh before saving."});
  expect(await send({type:"COMPANION_HISTORY",action:"clear",lease:beforeProfile.lease})).toMatchObject({ok:false});
  expect(await send({type:"COMPANION_HISTORY",action:"list",kind:"crime",lease:beforeProfile.lease})).toMatchObject({ok:false});
  const secondProfile=await send({type:"COMPANION_PROFILE",action:"get"});
  const adopt=await send({type:"COMPANION_PROFILE",action:"adoptManual",lease:secondProfile.lease,expectedRevision:0});
  expect(adopt).toMatchObject({ok:true,legacyManualAvailable:false,profile:{manual:{presets:[{id:"legacy",name:"Legacy private plan"}]}}});
  expect(local.all.jumpPresets).toBeUndefined();
  expect(await send({type:"COMPANION_PROFILE",action:"adoptManual",lease:secondProfile.lease,expectedRevision:1})).toMatchObject({ok:false});
  await send({type:"COMPANION_CLEAR_KEY"});
  all["key/info"].info.user.id=987654;
  expect(await send({type:"COMPANION_SET_KEY",key:fixtureKey})).toMatchObject({ok:true});
  expect(await send({type:"COMPANION_PROFILE",action:"get"})).toMatchObject({ok:true,profile:{revision:1,jump:{target:12500},manual:{presets:[{id:"standard"}]}}});
  await send({type:"COMPANION_CLEAR_KEY"});
 }finally{clock.mockRestore();vi.unstubAllGlobals();}
});
