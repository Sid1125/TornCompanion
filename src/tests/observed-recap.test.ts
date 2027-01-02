import {describe,it,expect} from "vitest";
import {recap,observedChange} from "../api/observed-recap";
import type {TrainingSnapshot,FinanceSnapshot,ActivityObservation} from "../shared/history-client";
const D=86400000,now=Date.UTC(2027,0,2,12);
describe("evidence-backed recap",()=>{
 it("uses actual intervals, excludes missing or future/outdated comparisons",()=>{
  expect(observedChange([{at:now-D+3600000,value:100},{at:now,value:120},{at:now+D,value:999}],1,now)).toMatchObject({change:20,hours:23});
  expect(observedChange([{at:now-4*D,value:100},{at:now,value:120}],1,now)).toBeUndefined();
 });
 it("distinguishes wallet observations from wealth and excludes missing log days",()=>{
  const training:TrainingSnapshot[]=[{id:"a",capturedAt:now-D,source:"torn-api",stats:{strength:1,defense:2,speed:3,dexterity:4}},{id:"b",capturedAt:now,source:"torn-api",stats:{strength:2,defense:3,speed:4,dexterity:5}}];
  const finance:FinanceSnapshot[]=[{id:"a",capturedAt:now-D,source:"torn-api",money:{money:{wallet:100}},walletAt:now-D,networth:{networth:{total:1000}},stocks:undefined},{id:"b",capturedAt:now,source:"torn-api",money:{money:{wallet:80}},walletAt:now,networth:{networth:{total:1100}},stocks:undefined}];
  const midnight=Math.floor(now/D)*D,activity:ActivityObservation[]=[{id:"a",capturedAt:now,dateStart:midnight-D,day:"2027-01-01",observedThrough:midnight-1000,complete:true,coverage:[{kind:"gym",available:true}],counts:{gym:1},gymEnergy:75,unknownGymEnergy:0,ecstasyGymSequences:0}];
  const r=recap(training,finance,activity,[],1,now);expect(r.stats?.change).toBe(4);expect(r.wallet?.change).toBe(-20);expect(r.networth?.change).toBe(100);expect(r.gym).toMatchObject({days:1,total:75});
  delete finance[0].walletAt;expect(recap(training,finance,activity,[],1,now).wallet).toBeUndefined();
  activity[0].unknownGymEnergy=1;expect(recap(training,finance,activity,[],1,now).gym.total).toBeUndefined();
 });
});
