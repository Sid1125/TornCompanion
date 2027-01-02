import {describe,it,expect} from "vitest";
import {crimeCatalogue,subcrimeCatalogue,parseCrimeStats,crimeStatRows,sanitizeCrimeStatObservation,observeCrimeDelta} from "../api/crime-stats";
import {projectRaces,projectRacingRecords,raceSummary} from "../api/racing-evidence";
import {chainStatus} from "../api/chain-status";
import {deriveSignals,reconcileReminders} from "../api/reminders";
import {DEFAULT_SETTINGS} from "../api/account-settings";
import {normalizeManualPlans} from "../api/manual-plans";
import {normalizeProfile,exportProfile,importProfile} from "../api/goal-profile";
import {crimeScope,crimePage,summarizeCrime} from "../api/crime-evidence";
import {sanitizeHistory} from "../shared/history-store";
import {tripConflicts} from "../api/travel-planning";
import type {Sections} from "../api/account-sync";
import type {JumpGuide} from "../api/jump-guide";
import F from "../../fixtures/account.json";
const now=Date.now(),day=86400000,ok=(data:unknown,updatedAt=now)=>({ok:true as const,data,updatedAt,stale:false});
const catalogue={crimes:[{id:1,name:"Search for Cash",unique_outcomes_count:10,enhancer_id:25,enhancer_name:"Tool"}]},sub={subcrimes:[{id:11,name:"Search the trash",nerve_cost:2}]};
const stats={crimes:{skill:57.5,nerve_spent:400,rewards:{money:2000,items:["PRIVATE"]},attempts:{total:200,success:180,fail:20,critical_fail:4,subcrimes:[{id:11,total:180,success:170,fail:10}]},uniques:[{id:4,rewards:{money:1000}},{id:5},{id:4}],miscellaneous:{secret:"PRIVATE"}}};
const paused:JumpGuide={stage:"paused",title:"Paused",detail:"",ready:false,energyTarget:1000,happyTarget:10000,warnings:[],supplies:[],steps:[]};
describe("documented own-crime counters",()=>{
 it("strictly validates catalogue IDs, duplicate identities, and subcrime costs",()=>{
  expect(crimeCatalogue(catalogue)).toMatchObject([{id:1,uniqueTarget:10}]);
  expect(crimeCatalogue({crimes:[...catalogue.crimes,...catalogue.crimes]})).toBeUndefined();
  expect(subcrimeCatalogue(sub)).toEqual([{id:11,name:"Search the trash",nerve:2}]);
  expect(subcrimeCatalogue({subcrimes:[{id:1,name:"Bad",nerve_cost:0}]})).toBeUndefined();
 });
 it("extracts aggregate cash, nerve, skill, and unique outcomes without raw reward detail",()=>{
  const p=parseCrimeStats(stats)!;expect(p).toMatchObject({total:200,success:180,fail:20,critical:4,nerve:400,cashReward:2000,skill:57.5,uniqueCount:2});
  expect(parseCrimeStats({summary:p})).toEqual(p);
  expect(JSON.stringify(p)).not.toContain("PRIVATE");
  expect(parseCrimeStats({crimes:{...stats.crimes,attempts:{...stats.crimes.attempts,total:1}}})).toBeUndefined();
 });
 it("does not treat missing reward or uniques data as zero or stale stats as current",()=>{
  const p=parseCrimeStats({crimes:{...stats.crimes,rewards:null,uniques:null}})!;expect(p.cashReward).toBeUndefined();expect(p.uniqueCount).toBeUndefined();
  const extra:Sections={crimeCatalogue:ok(catalogue),"crimeStat:1":ok(stats,now-3*3600000),"subcrime:1":ok(sub)};
  expect(crimeStatRows(extra,now,10)[0].stats).toBeUndefined();
  extra["crimeStat:1"]=ok(stats);
  expect(crimeStatRows(extra,now,1)[0].review).toBeUndefined();
  expect(crimeStatRows(extra,now,10)[0]).toMatchObject({cashPerNerve:5,uniquesRemaining:8,review:{id:11,nerve:2,affordable:true}});
 });
 it("uses nearest comparable daily observations with exact dates; rejects resets and missing baseline",()=>{
  const cur=sanitizeCrimeStatObservation({...parseCrimeStats(stats),crimeId:1,capturedAt:now})!;
  const old=sanitizeCrimeStatObservation({...cur,capturedAt:now-7*day,total:190,success:172,fail:18,critical:3,nerve:380,cashReward:1900,uniqueCount:1})!;
  expect(observeCrimeDelta(cur,[old],7)).toMatchObject({total:10,success:8,fail:2,critical:1,nerve:20,cashReward:100,unique:1,days:7,cashPerNerve:5});
  expect(observeCrimeDelta(cur,[old],30)).toBeUndefined();
  expect(observeCrimeDelta({...cur,total:1},[old],7)).toBeUndefined();
  expect(sanitizeHistory("crimeStats",{...cur,raw:"PRIVATE"})).toEqual(cur);
  expect(sanitizeCrimeStatObservation({...cur,capturedAt:9e15})).toBeUndefined();
 });
 it("recognizes only evidenced additional crime actions and explicit unique marker",()=>{
  const types=crimeScope({logtypes:[{id:9015,title:"Crime success money gain (new)"}]},F.responses["key/info"]).types;
  const row=(id:string,crime_action:string,unique:string)=>({id,timestamp:Math.floor(now/1000),details:{id:9015,title:"Crime success money gain (new)",category:"Crimes"},data:{crime_action,unique,outcome:1,nerve:2,money_gained:5}});
  const p=crimePage({log:[row("a","spraying graffiti in the North Side","(unique)"),row("b","searching the trash","?")],_metadata:{links:{prev:null}}},types,Math.floor(now/1000)-5,Math.floor(now/1000)+5);
  expect(p.events).toMatchObject([{group:"Graffiti",unique:true},{group:"Search for Cash",unique:undefined}]);
  expect(summarizeCrime(p.events,Math.floor(now/day)*day,now,true,1,7,p.invalid,1).rows[0]).toMatchObject({attempts:2,unique:1,uniqueSamples:1});
 });
});
describe("own faction chain",()=>{
 const core:Sections={bars:ok({bars:{chain:{id:123,current:12,max:25,timeout:60,start:Math.floor(now/1000)-300,end:0,cooldown:0}}})};
 it("only reports current observed chain or verify state, never infers completion",()=>{
  expect(chainStatus(core,now)).toMatchObject({state:"active",current:12,max:25,until:now+60000});
  expect(chainStatus(core,now+65000).state).toBe("verify");
  expect(chainStatus(core,now+96000).state).toBe("unknown");
  expect(chainStatus({bars:ok({bars:{chain:null}})},now).state).toBe("none");
  expect(chainStatus({bars:ok({})},now).state).toBe("unknown");
  expect(tripConflicts(core,paused,[],48,now)).toContain("Own faction chain timer overlaps the trip; check faction commitments.");
 });
 it("defaults off; deduplicates by chain identity and cancels if expired against current evidence",()=>{
  expect(deriveSignals(core,{},DEFAULT_SETTINGS,undefined,paused).some(s=>s.id==="chain")).toBe(false);
  const settings={...DEFAULT_SETTINGS,alerts:{...DEFAULT_SETTINGS.alerts,chain:true}};
  const signals=deriveSignals(core,{},settings,undefined,paused),first=reconcileReminders({},signals,new Set(["chain"]),settings,now);
  expect(first.chain).toMatchObject({event:"chain:123:"+String(Math.floor(now/1000)-300),ready:true});
  first.chain.delivered=true;
  expect(reconcileReminders(first,signals,new Set(["chain"]),settings,now).chain.delivered).toBe(true);
  expect(reconcileReminders(first,[],new Set(["chain"]),settings,now).chain).toBeUndefined();
 });
});
describe("account-local manual plans",()=>{
 it("normalizes bounded notes and signed manual returns, omits private plans from portability",()=>{
  const plans=normalizeManualPlans({presets:[{id:"x",name:"Private plan",items:[]}],progress:{presetId:"x",checked:["prep","unknown","prep"],updatedAt:now},merits:[{id:"m",name:"Private merit",remaining:2,effortMinutes:1,status:"verified"}],money:[{id:"z",name:"Private loss",kind:"trading",principal:100,grossReturn:-10,fees:1,hours:1,updatedAt:now,risk:"medium"}]});
  expect(plans.progress?.checked).toEqual(["prep"]);expect(plans.merits[0].status).toBe("user-entered");expect(plans.money[0].grossReturn).toBe(-10);
  const p=normalizeProfile({manual:plans,focus:"training"});expect(exportProfile(p)).not.toContain("Private");expect(importProfile(exportProfile(p),p)?.manual).toEqual(p.manual);
 });
});

describe("personal racing evidence",()=>{
 const race={id:1,title:"PRIVATE_TITLE",track_id:7,status:"finished",is_official:true,schedule:{start:Math.floor(now/1000)-1200},skill_gain:0.125,results:[{driver_id:123,position:1,car_class:"C",has_crashed:false,car_id:2000},{driver_id:999,position:2,car_class:"B",has_crashed:false,car_item_name:"OTHER_PRIVATE"}]};
 it("projects only the verified owner's actual result and observed skill gain",()=>{
  const r=projectRaces({races:[race,{...race,id:2,status:"in_progress"},{...race,id:3,results:[race.results[1]]}],_metadata:{links:{next:"private"}}},123)!;
  expect(r).toMatchObject({returned:3,finished:2,unknown:1,more:true,sample:[{trackId:7,position:1,carClass:"C",crashed:false,skillGain:.125}]});
  expect(JSON.stringify(r)).not.toMatch(/PRIVATE|driver_id|car_id|999/);
  expect(raceSummary({racing:ok(r)},now)).toMatchObject({wins:1,crashes:0,skillGain:.125,skillSamples:1,placementSamples:1});
  expect(raceSummary({racing:ok(r,now-3*3600000)},now)).toBeUndefined();
 });
 it("does not infer missing placement, class, or gain, records shortest raw value per track",()=>{
  const r=projectRaces({races:[{...race,skill_gain:null,results:[{driver_id:123,position:null,has_crashed:null}]}]},123)!;
  expect(raceSummary({racing:ok(r)},now)).toMatchObject({skillSamples:0,placementSamples:0,crashSamples:0});
  expect(projectRacingRecords({racingrecords:[{track:{id:7,name:"Track"},records:[{car_id:1,car_name:"Car A",lap_time:3500},{car_id:2,car_name:"Car B",lap_time:3200}]}]})).toEqual([{id:7,name:"Track",cars:2,bestCar:"Car B",bestRaw:3200}]);
  expect(projectRacingRecords({racingrecords:[{track:{id:7,name:"Track"},records:[{car_id:1,car_name:"Car A",lap_time:null}]}]})).toBeUndefined();
 });
});
