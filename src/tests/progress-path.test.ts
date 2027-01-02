import {describe,it,expect} from "vitest";
import {crimeCounters,crimeProgress,trainingPath,type CrimeObservation} from "../api/progress-path";
import {DEFAULT_PROFILE} from "../api/goal-profile";
import type {Sections} from "../api/account-sync";
const D=86400_000,now=Date.UTC(2027,0,2,12),ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
describe("observed goal paths",()=>{
 it("observes only known v2 counters, keeps missing fields unknown and rejects reset comparisons",()=>{
  expect(crimeCounters({criminalrecord:{version:"v1",total:50}})).toBeUndefined();
  const current={version:"v2",total:150,theft:80,fraud:2,unknownPrivate:"secret",vandalism:-1};
  expect(crimeCounters({criminalrecord:current})).toEqual({total:150,theft:80,fraud:2});
  const history:CrimeObservation[]=[{id:"old",capturedAt:now-D,version:"v2",counts:{total:100,theft:60,fraud:3}}];
  const p=crimeProgress({criminalrecord:ok({criminalrecord:current}),skills:ok({skills:[{slug:"shoplifting",name:"Shoplifting",level:40},{slug:"racing",name:"Racing",level:20}]})},history,[],1,now);
  expect(p.rows.find(r=>r.key==="total")?.change).toMatchObject({change:50,hours:24});expect(p.rows.find(r=>r.key==="fraud")?.change).toBeUndefined();expect(p.rows.find(r=>r.key==="vandalism")?.current).toBeUndefined();
  expect(p.skills.map(r=>r.slug)).toEqual(["shoplifting"]);
  expect(crimeProgress({},history,[],1,now).rows.find(r=>r.key==="total")?.current).toBeUndefined();
 });
 it("conditional stat duration requires two positive comparable recent time windows, not guessed gains",()=>{
  const point=(days:number,value:number)=>ok({personalstats:[{name:"totalstats",timestamp:(now-days*D)/1000,value}]});
  const extra:Sections={battlestats:ok({battlestats:{strength:25000,defense:25000,speed:25000,dexterity:25000}}),progressCurrent:point(0,100000),progress7:point(7,93000),progress30:point(30,40000)};
  const p={...DEFAULT_PROFILE,statTarget:110000};
  expect(trainingPath(extra,p,[],now)).toMatchObject({current:100000,remaining:10000,eta:{min:5,max:10}});
  extra.progress30=point(30,110000);expect(trainingPath(extra,p,[],now).eta).toBeUndefined();
  expect(trainingPath(extra,p,[],now,false).paces).toEqual([]);
  extra.battlestats={...ok({battlestats:{strength:25000}}),stale:true};
  expect(trainingPath(extra,p,[],now).remaining).toBeUndefined();
 });
});
