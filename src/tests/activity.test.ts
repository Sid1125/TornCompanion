import { describe,it,expect } from "vitest";
import { activityPage, selectLogTypes, summarizeActivity, compareProgress, utcStart, utcDay, type PrivateEvent } from "../api/activity";
import fixture from "../../fixtures/account.json";
import { personalGymBaseline } from "../content/hud/InsightsPanel";
const F=fixture.responses as Record<string,unknown>, now=fixture.fixtureTimestamp*1000, start=utcStart(now);
const good=(data:unknown)=>({ok:true as const,data,stale:false,updatedAt:now});
describe("activity journal",()=>{
 it("uses full selection and custom permitted log IDs only",()=>{
  const scope=selectLogTypes(F["torn/logtypes"],F["key/info"]);
  expect(scope.types.map(x=>x.id)).toEqual([5301,5302,5303,5304,6501,6502,8001,8002]);
  const k=structuredClone(F["key/info"]) as any;k.info.access.log={custom_permissions:true,available:[{category_id:1,log_ids:[5301,6501]}]};
  const partial=selectLogTypes(F["torn/logtypes"],k);expect(partial.types.map(x=>x.id)).toEqual([5301,6501]);expect(partial.coverage.find(x=>x.kind==="gym")?.available).toBe(false);
  delete k.info.access.log;
  expect(selectLogTypes(F["torn/logtypes"],k).types).toEqual([]);
 });
 it("handles missing fields and duplicate IDs without overstating energy or completed jumps",()=>{
  const scope=selectLogTypes(F["torn/logtypes"],F["key/info"]);
  const p=activityPage(F["user/log"],scope.types,start/1000,now/1000);
  expect(p.valid).toBe(true);
  const events=[...p.events,...p.events,{sourceId:"new",at:start+360_000,kind:"gym"} as PrivateEvent];
  const d=summarizeActivity(events,scope.coverage,start,now,true,1);
  expect(d).toMatchObject({gymEnergy:150,unknownGymEnergy:1,counts:{gym:3,xanax:1,ecstasy:1},ecstasyGymSequences:1});
  expect(JSON.stringify(d)).not.toContain("fixture-event");expect(JSON.stringify(d)).not.toContain("THIS_MUST_NOT_LEAVE_LOG_READER");
  const partial=summarizeActivity([],scope.coverage,start,now,false,3);
  expect(partial.counts.gym).toBeUndefined();
 });
 it("requires recognized schema and nanostamp when more pages may exist",()=>{
  const scope=selectLogTypes(F["torn/logtypes"],F["key/info"]);
  expect(activityPage({log:[]},scope.types,start/1000,now/1000).valid).toBe(false);
  const raw=F["user/log"] as any, multi={...raw,_metadata:{links:{next:null,prev:"https://api.torn.com/v2/user/log?key=private"},nanostamp:"1234567890123456789"}};
  expect(activityPage(multi,scope.types,start/1000,now/1000)).toMatchObject({more:true,cursor:"1234567890123456789",valid:true});
  const unknown={...raw,log:[{...raw.log[0],details:{id:9900,title:"Private transfer unrelated",category:"Other"}}]};
  expect(activityPage(unknown,scope.types,start/1000,now/1000)).toMatchObject({valid:false,events:[]});
 });
 it("uses real comparable observation timestamps, leaves missing or reset counters unavailable",()=>{
  const metric=(name:string,value:number,timestamp:number)=>({name,value,timestamp});
  const a={personalstats:[metric("totalstats",1000,start/1000),metric("networth",500,start/1000),metric("criminaloffenses",2,start/1000)]};
  const b={personalstats:[metric("totalstats",900,start/1000-6*86400),metric("networth",600,start/1000-7*86400),metric("criminaloffenses",3,start/1000-7*86400)]};
  const result=compareProgress({progressCurrent:good(a),progress7:good(b)},7,now);
  expect(result.find(x=>x.name==="totalstats")).toMatchObject({change:100,days:6});
  expect(result.find(x=>x.name==="networth")).toMatchObject({change:-100,days:7});
  expect(result.find(x=>x.name==="criminaloffenses")?.change).toBeUndefined();
  expect(result.find(x=>x.name==="xantaken")?.current).toBeUndefined();
 });
 it("builds a baseline only after three complete observed days; never treats missing days as zero",()=>{
  const coverage=[{kind:"gym" as const,available:true}];
  const days=[100,300,200,1000].map((gymEnergy,i)=>{
    const dateStart=start-(i+1)*86400_000;
    return {id:"day"+i,day:utcDay(dateStart),dateStart,observedThrough:dateStart+86400_000-1000,capturedAt:now,complete:i!==3,coverage,counts:{gym:1},gymEnergy,unknownGymEnergy:0,ecstasyGymSequences:0};
  });
  expect(personalGymBaseline(days.slice(0,2),utcDay(now))).toBeUndefined();
  expect(personalGymBaseline(days,utcDay(now))).toMatchObject({target:200,days:3});
 });
});

import { rankTrackedHonors } from "../api/recommendations";
it("estimates merit pace only for an exact verified requirement and matching current counter",()=>{
 const observed={personalstats:[{name:"traveltimes",value:92,timestamp:start/1000}]};
 const older={personalstats:[{name:"traveltimes",value:72,timestamp:start/1000-30*86400}]};
 const tracked={id:11,name:"Travel",description:"Complete 100 journeys",category:"travel",unlocked:false,progress:92,requirement:100};
 const results=rankTrackedHonors([tracked,{...tracked,id:12,name:"Different target",description:"Complete 200 journeys"},{...tracked,id:13,name:"Mismatch",progress:91}],{progressCurrent:good(observed),progress30:good(older)},now,"pace");
 expect(results[0]).toMatchObject({id:11,estimatedDays:12});
 expect(results.find(x=>x.id===12)?.estimatedDays).toBeUndefined();
 expect(results.find(x=>x.id===13)?.estimatedDays).toBeUndefined();
});
