import {describe,it,expect} from "vitest";
import fixture from "../../fixtures/account.json";
import {derivePlannerTasks,educationPlan,museumSets,stockBenefits,gymOptions,skillRows} from "../api/life-planner";
import {deriveSignals,reconcileReminders,observedPlannerCategories} from "../api/reminders";
import {DEFAULT_SETTINGS} from "../api/account-settings";
import type {Sections} from "../api/account-sync";
const F=fixture.responses as Record<string,unknown>,now=fixture.fixtureTimestamp*1000;
const ok=(data:unknown,at=now)=>({ok:true as const,data,updatedAt:at,stale:false});
const core:Sections=Object.fromEntries(["basic","bars","cooldowns","money","travel"].map(k=>[k,ok(F["user/"+k])]));
const extra:Sections=Object.fromEntries(["education","missions","organizedcrime","virus","skills","criminalrecord","property","workstats","stocks","gym","refills"].map(k=>[k,ok(F["user/"+k])]));
for(const [k,v] of [["educationCatalogue","education"],["museumCatalogue","museum"],["gymCatalogue","gyms"],["calendarCatalogue","calendar"],["stockCatalogue","stocks"],["itemCatalogue","items"]])extra[k]=ok(F["torn/"+v]);
extra["inventory:Flower"]=ok({inventory:[{id:501,name:"Fixture Flower",quantity:3}],schemaRecognised:true,truncated:false});
extra["inventory:Plushie"]=ok({inventory:[{id:502,name:"Fixture Plushie",quantity:0}],schemaRecognised:true,truncated:false});
describe("account planner",()=>{
 it("derives education, missions, OC supply, virus, claimable stock and museum actions with observed time",()=>{
  const tasks=derivePlannerTasks(core,extra,now);
  for(const id of ["education:completion","organized:item:10","organized:ready:10","virus:completion","stock:43","museum:Fixture Flower Collection"])expect(tasks.some(t=>t.id===id),id).toBe(true);
  expect(tasks.find(t=>t.id==="education:completion")?.dueAt).toBe(now+7200000);
  expect(tasks.some(t=>t.id==="stock:42")).toBe(false);
  expect(tasks.find(t=>t.id==="organized:item:10")?.detail).toContain("Xanax");
  expect(tasks.every(t=>t.url.startsWith("https://www.torn.com/"))).toBe(true);
 });
 it("checks prerequisites, not assumed locked course availability",()=>{
  const plan=educationPlan(F["user/education"],F["torn/education"]);
  expect(plan?.currentName).toBe("Advanced Training");expect(plan?.eligible.map(c=>c.id)).toEqual([4]);
  expect(educationPlan({education:{current:null}},F["torn/education"])).toBeUndefined();
 });
 it("never counts unknown, stale, incomplete or missing inventory categories as zero",()=>{
  const sets=museumSets(extra,now);expect(sets.find(s=>s.name==="Fixture Flower Collection")).toMatchObject({completeSets:3,missing:0});
  expect(sets.find(s=>s.name==="Fixture Mixed Collection")).toMatchObject({completeSets:0,missing:1});
  const stale={...extra,"inventory:Plushie":ok({inventory:[],schemaRecognised:true,truncated:true})};
  expect(museumSets(stale,now).find(s=>s.name==="Fixture Mixed Collection")?.completeSets).toBeUndefined();
 });
 it("checks cost basis and gym availability",()=>{
  expect(stockBenefits(F["user/stocks"],F["torn/stocks"]).find(s=>s.id===43)).toMatchObject({basis:1000000,net:1198800,unrealized:198800,available:true});
  expect(gymOptions(F["user/gym"],F["torn/gyms"]).map(g=>g.id)).toEqual([9,10]);
  expect(skillRows(F["user/skills"])[0].name).toBe("Search for Cash");
 });
 it("does not recommend stale mission/stock/status observations",()=>{
  const stale={...extra,missions:ok(F["user/missions"],now-3600_000),stocks:ok(F["user/stocks"],now-3600_000)};
  const tasks=derivePlannerTasks(core,stale,now);
  expect(tasks.some(t=>t.category==="mission"||t.category==="stock")).toBe(false);
  expect(observedPlannerCategories(core,stale,now).has("mission")).toBe(false);
 });
 it("reconciles category controls for dynamic alerts",()=>{
  const signal={id:"mission:fixture",label:"Mission",dueAt:now,event:"mission:test",ready:true,url:"https://www.torn.com/mission.php"};
  const active=reconcileReminders({},[signal],new Set([signal.id]),DEFAULT_SETTINGS,now);
  expect(active[signal.id]).toBeDefined();
  expect(reconcileReminders(active,[signal],new Set([signal.id]),{...DEFAULT_SETTINGS,alerts:{...DEFAULT_SETTINGS.alerts,mission:false}},now)).toEqual({});
  expect(reconcileReminders(active,[],new Set([signal.id]),DEFAULT_SETTINGS,now)).toEqual({});
 });
});
