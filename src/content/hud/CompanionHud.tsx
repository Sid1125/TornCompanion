import { HappyJumpGuide } from "./HappyJumpGuide";
import { deriveJumpGuide, jumpPreferences, withJumpRun, type JumpPreferences, type JumpRun } from "../../api/jump-guide";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { buildDashboardSnapshot, formatDuration, remainingCooldownSeconds, type DashboardSnapshot } from "../../api/dashboard";
import { calculateJumpPlan } from "../../api/jump-planner";
import { summarizeInventory } from "../../api/inventory";
import { USER_INVENTORY_CATEGORIES } from "../../api/torn-endpoints";
import { findVerifiedHappyItem, VERIFIED_HAPPY_ITEMS } from "../../api/happy-items";
import { summarizeItemCatalogue, type ItemCatalogueEntry } from "../../api/item-catalogue";
import { calculateHappyJump } from "../../api/happy-jump";
import { calculateEnergyPrep } from "../../api/energy-prep";
import { calculateStatDelta } from "../../api/progress";
import { summarizeMarketPrice, type MarketPriceSummary } from "../../api/market";
import { summarizeTraining, trainingStatsRecord } from "../../api/training";
import { summarizeFinance } from "../../api/finance";
import { summarizeSymStock, summarizeStockPortfolio, type SymStockProgress } from "../../api/stocks";
import { calculateGoalProgress } from "../../api/progress";
import { prioritiseDailyActions } from "../../api/daily-command";
import { rankMeritCandidates, type MeritCandidate } from "../../api/merit-hunter";
import { mergeHonorData, type HonorEntry } from "../../api/honor-hunter";
import { compareMoneyOpportunities, type MoneyOpportunity, type OpportunityKind } from "../../api/money-advisor";
import { clearLocalRecords, getSymGoal, listFinanceSnapshots, listJumpHistory, listTrainingSnapshots, saveJumpHistory, saveSymGoal, listQuoteHistory, listSkillHistory, listActivityHistory, migrateLegacyHistory, type ActivityObservation, type QuoteObservation, type SkillObservation, type JumpHistoryRecord, type SymGoalRecord } from "../../shared/history-client";

import { body, HAPPY_CATEGORIES, rec, num, type Sections } from "../../api/account-sync";
import { DEFAULT_SETTINGS, type CompanionSettings } from "../../api/account-settings";
import { companyModifiers, detailedHonors, detailedMedals, rankTrackedHonors, moneyAdvice } from "../../api/recommendations";
import { PlannerPanel, HealthPanel, type Health } from "./PlannerPanel";
import { InsightsPanel, PortfolioIntelligencePanel, personalGymBaseline } from "./InsightsPanel";
import { utcDay, type ActivityDay } from "../../api/activity";
import { derivePlannerTasks, fresh } from "../../api/life-planner";
import type { ReminderRecord } from "../../api/reminders";
import { secondsUntilBarFull } from "../../api/intelligence";
import type { ReadResult } from "../../api/request-governor";
type ApiSection = ReadResult;
type ApiReply = {
  ok: boolean;
  connected?: boolean;
  error?: string;
  updatedAt?: number;
  data?: { basic: ApiSection; bars: ApiSection; cooldowns: ApiSection } & Sections;
  settings?: CompanionSettings; stale?: boolean;
  health?:Health;reminders?:Record<string,ReminderRecord>;jumpRun?:JumpRun;
  category?: string;
};
type Preset = { id: string; name: string; currentEnergy: number; targetEnergy: number; cashBudget: number; happinessMethod: string; notes: string; items: Array<{ id: string; name: string; quantity: number; unitPrice: number }> };
type JumpProgress = { presetId: string; checked: string[]; updatedAt: number };

const DEFAULT_PRESETS: Preset[] = [
  { id: "standard", name: "My first jump plan", currentEnergy: 0, targetEnergy: 1000, cashBudget: 0, happinessMethod: "Configure your method", notes: "Enter your own item quantities and current prices. No item effects are assumed.", items: [] }
];
const STEPS = [
  ["prep", "Check energy, cooldowns and available items"],
  ["stack", "Finish energy preparation"],
  ["happiness", "Complete your chosen happiness preparation"],
  ["drug", "Review drug cooldown and your own risk checklist"],
  ["train", "Train manually at the gym"],
  ["finish", "Record results and review expenditure"]
] as const;

function send<T extends ApiReply>(message: object): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

function pretty(value: unknown) {
  return JSON.stringify(value, null, 2) ?? String(value);
}

function BarCard({ label, metric, observedAt, now }: { label: string; metric?: DashboardSnapshot["bars"]["energy"]; observedAt?:number; now?:number }) {
  const full=metric&&metric.increment&&metric.interval?secondsUntilBarFull({...metric,increment:metric.increment,interval:metric.interval}):undefined;
  const remaining=full!==undefined&&observedAt&&now?Math.max(0,full-Math.floor((now-observedAt)/1000)):undefined;
  return (
    <div className={"tc-bar-card tc-bar-"+label.toLowerCase()}>
      <div className="tc-bar-heading"><strong>{label}</strong><span>{metric ? `${metric.current.toLocaleString()} / ${metric.maximum.toLocaleString()}` : "Unavailable"}</span></div>
      <div className="tc-progress-track"><div style={{ width: metric ? `${metric.percent}%` : "0%" }} /></div>
      <small>{metric ? remaining!==undefined&&metric.current<metric.maximum?"Est. "+formatDuration(remaining)+" to full":`${metric.percent}%` : "Unavailable"}</small>
    </div>
  );
}

function Trend({label,points}:{label:string;points:Array<{at:number;value:number}>}) {
  const rows=points.slice(0,12).reverse();
  if(rows.length<2)return <p className="tc-muted">Trend appears after two separate API observations.</p>;
  const max=Math.max(1,...rows.map(r=>r.value));
  return <figure className="tc-trend" aria-label={label}><figcaption>{label} · last {rows.length} observations</figcaption><div className="tc-trend-bars">{rows.map(p=><div key={p.at} title={new Date(p.at).toLocaleString()+" · "+p.value.toLocaleString()} style={{height:Math.max(2,p.value/max*100)+"%"}}/>)}</div><div className="tc-trend-labels"><small>{new Date(rows[0].at).toLocaleDateString()}</small><small>{new Date(rows[rows.length-1].at).toLocaleDateString()}</small></div></figure>;
}
function SectionError({ label, section }: { label: string; section?: ApiSection }) {
  if (!section) return null;
  if(section.ok)return section.stale?<div className="tc-section-warning">{label}: cached observation · {section.warning??"refresh pending"}</div>:null;
  return <div className="tc-section-warning"><strong>{label}</strong>: {section.error}</div>;
}

export function CompanionHud({ workspace = false }: {workspace?:boolean}) {
  const [expanded, setExpanded] = useState(workspace);
  const panelRef=useRef<HTMLElement>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [health,setHealth]=useState<Health>();
  const healthRef=useRef<Health|undefined>(undefined);
  const continuationAt=useRef(0);
  const [reminders,setReminders]=useState<Record<string,ReminderRecord>>({});
  const [quoteHistory,setQuoteHistory]=useState<QuoteObservation[]>([]);
  const [skillHistory,setSkillHistory]=useState<SkillObservation[]>([]);
  const [activityHistory,setActivityHistory]=useState<ActivityObservation[]>([]);
  const [migrationMessage,setMigrationMessage]=useState("");
  const [settings,setSettings]=useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [rememberKey,setRememberKey]=useState(false);
  const [extraSections,setExtraSections]=useState<Sections>({});
  const [happyData,setHappyData]=useState<unknown>();
  const [autoLoading,setAutoLoading]=useState(false);
  const [prefsReady,setPrefsReady]=useState(false);
  const refreshLock=useRef(false);
  const extraLock=useRef(false);
  const connectedRef=useRef(false);
  const epoch=useRef(0);
  const [apiKey, setApiKey] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reminderMessage, setReminderMessage] = useState("");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>();
  const [sections, setSections] = useState<ApiReply["data"]>();
  const [updatedAt, setUpdatedAt] = useState<number>();
  const [clockNow, setClockNow] = useState(Date.now());
  const [tab, setTab] = useState<"home" | "jump" | "inventory" | "training" | "finance" | "progress" | "daily" | "merits" | "advisor" | "planner" | "insights">("home");
  useEffect(()=>{panelRef.current?.scrollTo({top:0});},[tab]);
  const [inventoryCategory, setInventoryCategory] = useState("Candy");
  const [inventoryData, setInventoryData] = useState<unknown>();
  const [inventoryUpdatedAt, setInventoryUpdatedAt] = useState<number>();
  const [inventoryCoverage, setInventoryCoverage] = useState<string[]>([]);
  const [itemCatalogue, setItemCatalogue] = useState<ItemCatalogueEntry[]>([]);
  const [itemCatalogueLoading, setItemCatalogueLoading] = useState(false);
  const [itemCatalogueUpdatedAt, setItemCatalogueUpdatedAt] = useState<number>();
  const [itemCatalogueRaw, setItemCatalogueRaw] = useState<unknown>();
  const [itemCatalogueTruncated, setItemCatalogueTruncated] = useState(false);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [marketQuotes, setMarketQuotes] = useState<Record<number, MarketPriceSummary>>({});
  const [marketLoadingId, setMarketLoadingId] = useState<number>();
  const [bulkMarketLoading, setBulkMarketLoading] = useState(false);
  const [happyTarget, setHappyTarget] = useState(10000);
  const [happyMultiplier, setHappyMultiplier] = useState(1);
  const [ecstasyEnabled, setEcstasyEnabled] = useState(true);
  const [guidePrefs,setGuidePrefs]=useState<JumpPreferences>(()=>jumpPreferences(undefined));
  const [jumpRun,setJumpRun]=useState<JumpRun>();
  const [groceryAbsorption, setGroceryAbsorption] = useState(false);
  const [adultNoveltiesTenStar, setAdultNoveltiesTenStar] = useState(false);
  const [boosterCooldownReduction, setBoosterCooldownReduction] = useState(0);
  const [companySpecialGain, setCompanySpecialGain] = useState(0);
  const [companySpecialUses, setCompanySpecialUses] = useState(0);
  const [selectionData, setSelectionData] = useState<Record<string, unknown>>({});
  const [selectionErrors, setSelectionErrors] = useState<Record<string, string>>({});
  const [extraLoading, setExtraLoading] = useState(false);
  const [jumpHistory, setJumpHistory] = useState<JumpHistoryRecord[]>([]);
  const [symGoal, setSymGoalState] = useState<SymGoalRecord>({ id: "sym-ii-benefit", label: "SYM II benefit", current: 0, target: 300000000, updatedAt: Date.now(), notes: "Manually tracked goal; confirm the exact in-game requirement." });
  const [symCurrentInput, setSymCurrentInput] = useState("0");
  const [symTargetInput, setSymTargetInput] = useState("300000000");
  const [symStockProgress, setSymStockProgress] = useState<SymStockProgress>();
  const [symStockLoading, setSymStockLoading] = useState(false);
  const [trainingHistoryCount, setTrainingHistoryCount] = useState(0);
  const [trainingTrend,setTrainingTrend]=useState<Array<{at:number;value:number}>>([]);
  const [financeTrend,setFinanceTrend]=useState<Array<{at:number;value:number}>>([]);
  const [trainingDelta, setTrainingDelta] = useState<Record<string, number>>({});
  const [financeNetworthDelta, setFinanceNetworthDelta] = useState<number>();
  const [presets, setPresets] = useState<Preset[]>(DEFAULT_PRESETS);
  const [selectedPreset, setSelectedPreset] = useState("standard");
  const [progress, setProgress] = useState<JumpProgress>({ presetId: "standard", checked: [], updatedAt: Date.now() });
  const [newName, setNewName] = useState("");
  const [dailyReminderName,setDailyReminderName]=useState("Check energy and nerve");
  const [dailyReminderMinutes,setDailyReminderMinutes]=useState("60");
  const [meritCandidates,setMeritCandidates]=useState<MeritCandidate[]>([]);
  const [honorRows,setHonorRows]=useState<HonorEntry[]>([]);
  const [honorLoading,setHonorLoading]=useState(false);
  const [honorCategory,setHonorCategory]=useState("");
  const [meritSort,setMeritSort]=useState<"completion"|"pace">("pace");
  const [honorUpdatedAt,setHonorUpdatedAt]=useState<number>();
  const [meritAccountData,setMeritAccountData]=useState<unknown>();
  const [meritCatalogueData,setMeritCatalogueData]=useState<unknown>();
  const [advisorItemId,setAdvisorItemId]=useState("");
  const [advisorBuyCost,setAdvisorBuyCost]=useState("0");
  const [advisorQuantity,setAdvisorQuantity]=useState("1");
  const [advisorHours,setAdvisorHours]=useState("1");
  const [advisorFees,setAdvisorFees]=useState("0");
  const [meritName,setMeritName]=useState("");
  const [meritRequirement,setMeritRequirement]=useState("");
  const [meritRemaining,setMeritRemaining]=useState("1");
  const [meritEffort,setMeritEffort]=useState("15");
  const [moneyOpportunities,setMoneyOpportunities]=useState<MoneyOpportunity[]>([]);
  const [moneyName,setMoneyName]=useState("");
  const [moneyKind,setMoneyKind]=useState<OpportunityKind>("trading");
  const [moneyRisk,setMoneyRisk]=useState<"low"|"medium"|"high">("medium");
  const [moneyPrincipal,setMoneyPrincipal]=useState("1000000");
  const [moneyReturn,setMoneyReturn]=useState("0");
  const [moneyFees,setMoneyFees]=useState("0");
  const [moneyHours,setMoneyHours]=useState("1");

  useEffect(() => {
    send({ type: "COMPANION_GET_STATUS" }).then(r => {
      const ready = Boolean(r.connected);
      setConnected(ready); connectedRef.current=ready;
      if (r.settings) setSettings(r.settings);if(r.health){setHealth(r.health);healthRef.current=r.health;}if(r.reminders)setReminders(r.reminders);setJumpRun(r.jumpRun);
      if (!ready && workspace) setShowSettings(true);
    }).catch(() => setConnected(false));
    chrome.storage.local.get("jumpPresets").then(async result => {
      if(!Array.isArray(result.jumpPresets))try{const old=await chrome.storage.sync.get("jumpPresets");if(Array.isArray(old.jumpPresets)){result=old;await chrome.storage.local.set({jumpPresets:old.jumpPresets});}}catch{/* legacy migration is optional */}
      if (Array.isArray(result.jumpPresets) && result.jumpPresets.length) {
        const normalized: Preset[] = result.jumpPresets.map((raw: unknown) => {
          const saved = raw && typeof raw === "object" ? raw as Partial<Preset> : {};
          return {
            id: typeof saved.id === "string" ? saved.id : crypto.randomUUID(),
            name: typeof saved.name === "string" ? saved.name : "Saved jump plan",
            currentEnergy: Number.isFinite(saved.currentEnergy) ? Number(saved.currentEnergy) : 0,
            targetEnergy: Number.isFinite(saved.targetEnergy) ? Number(saved.targetEnergy) : 1000,
            cashBudget: Number.isFinite(saved.cashBudget) ? Number(saved.cashBudget) : 0,
            happinessMethod: typeof saved.happinessMethod === "string" ? saved.happinessMethod : "custom",
            notes: typeof saved.notes === "string" ? saved.notes : "",
            items: Array.isArray(saved.items) ? saved.items : []
          };
        });
        setPresets(normalized);
        setSelectedPreset(normalized[0].id);
        void chrome.storage.local.set({ jumpPresets: normalized });
      }
    });
    chrome.storage.local.get(["activeJump","meritCandidates","moneyOpportunities","happyPreferences"]).then(result => {
      if (Array.isArray(result.meritCandidates)) setMeritCandidates(result.meritCandidates);
      if (Array.isArray(result.moneyOpportunities)) setMoneyOpportunities(result.moneyOpportunities);
      const pref=jumpPreferences(result.happyPreferences);
      setGuidePrefs(pref);setHappyTarget(pref.target);setHappyMultiplier(pref.multiplier);setEcstasyEnabled(pref.ecstasy);
      setPrefsReady(true);
      if (result.activeJump) {
        setProgress(result.activeJump);
        setSelectedPreset(result.activeJump.presetId);
      }
    });
  }, []);

  async function refreshHistory(){
    const current=epoch.current;
    const [j,g,t,f,q,k,a]=await Promise.allSettled([listJumpHistory(),getSymGoal(),listTrainingSnapshots(),listFinanceSnapshots(),listQuoteHistory(),listSkillHistory(),listActivityHistory()]);
    if(current!==epoch.current)return;
    if(j.status==="fulfilled")setJumpHistory(j.value);
    if(g.status==="fulfilled"&&g.value){setSymGoalState(g.value);setSymCurrentInput(String(g.value.current));setSymTargetInput(String(g.value.target));}
    if(t.status==="fulfilled"){
      setTrainingHistoryCount(t.value.length);
      setTrainingTrend(t.value.map(r=>({at:r.capturedAt,value:Object.values(r.stats).reduce((a,b)=>a+b,0)})));
      setTrainingDelta(t.value.length>=2?calculateStatDelta(t.value[1].stats,t.value[0].stats):{});
    }
    if(f.status==="fulfilled"){
      const rows=f.value.flatMap(r=>{const value=summarizeFinance(undefined,r.networth).networthTotal;return value===undefined?[]:[{at:r.capturedAt,value}];});
      setFinanceTrend(rows);setFinanceNetworthDelta(rows.length>=2?rows[0].value-rows[1].value:undefined);
    }
    if(q.status==="fulfilled")setQuoteHistory(q.value);
    if(k.status==="fulfilled")setSkillHistory(k.value);
    if(a.status==="fulfilled")setActivityHistory(a.value);
  }
  async function refreshStatus(){
    try{const r=await send({type:"COMPANION_GET_STATUS"});if(r.health){setHealth(r.health);healthRef.current=r.health;}if(r.reminders)setReminders(r.reminders);setJumpRun(r.jumpRun);}catch{/* next status tick */}
  }
  async function alertAction(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number){
    const r=await send({type:"COMPANION_ALERT_ACTION",id,action,minutes});if(r.ok&&r.reminders)setReminders(r.reminders);else if(!r.ok)setError(r.error??"Could not update reminder.");
  }
  async function migrateHistory(){
    if(!connected||!window.confirm("Import old history from this surface into your currently connected Torn account? Unrecognized records will be left intact."))return;
    try{const r=await migrateLegacyHistory();setMigrationMessage(r.imported+" records imported. "+(r.skipped?r.skipped+" unrecognized records remain in the old store.":"Old store cleared."));await refreshHistory();}
    catch{setMigrationMessage("Could not complete import. Old records were retained.");}
  }
  useEffect(()=>{if(connected){void refreshHistory();void refreshStatus();}const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void refreshStatus();},30_000);return()=>clearInterval(timer);},[connected]);
  useEffect(()=>{
    connectedRef.current=connected;
    if(!connected||!settings.autoSync)return;
    const run=()=>{if(document.visibilityState==="visible"){
      void refresh(true);
      const h=healthRef.current, now=Date.now();
      if(h&&h.blockedUntil<=now&&Object.values(h.extras).some(s=>!s.ok&&s.errorCode===5||s.ok&&s.stale)&&now-continuationAt.current>=60_000){
        continuationAt.current=now;void syncAccount(true);
      }
    }};
    const load=()=>{if(document.visibilityState==="visible")void syncAccount(true);};
    run();load();
    const timer=window.setInterval(run,30_000);
    const slow=window.setInterval(load,5*60_000);
    document.addEventListener("visibilitychange",run);
    document.addEventListener("visibilitychange",load);
    return()=>{clearInterval(timer);clearInterval(slow);document.removeEventListener("visibilitychange",run);document.removeEventListener("visibilitychange",load);};
  },[connected,settings.autoSync]);
  useEffect(()=>{const listener=(changes:Record<string,chrome.storage.StorageChange>,area:string)=>{if(area==="local"&&changes["tc:settings"])setSettings(changes["tc:settings"].newValue??DEFAULT_SETTINGS);
    if(area==="local"&&changes.happyPreferences){const p=jumpPreferences(changes.happyPreferences.newValue);setGuidePrefs(p);setHappyTarget(p.target);setHappyMultiplier(p.multiplier);setEcstasyEnabled(p.ecstasy);}
    if(area==="local"&&changes["tc:connection-state"]){const state=changes["tc:connection-state"].newValue;
      if(state?.connected===false)resetAccountView();
      else if(state?.connected===true){setConnected(true);connectedRef.current=true;}
    }};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener);},[]);
  useEffect(()=>{const timer=window.setInterval(()=>setClockNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  function changeJumpPrefs(next:JumpPreferences){
    const pref=jumpPreferences(next);setGuidePrefs(pref);setHappyTarget(pref.target);setHappyMultiplier(pref.multiplier);setEcstasyEnabled(pref.ecstasy);
    void chrome.storage.local.set({happyPreferences:pref});
  }
  useEffect(()=>{
    if(!connected||!settings.autoSync||tab!=="inventory")return;
    void loadInventory();
  },[connected,settings.autoSync,tab,inventoryCategory]);
  async function changeSettings(next:CompanionSettings){
    setSettings(next);const r=await send({type:"COMPANION_SETTINGS",settings:next});if(r.settings)setSettings(r.settings);
  }
  function resetAccountView(){
    epoch.current++; connectedRef.current=false; setConnected(false);setSnapshot(undefined);setSections(undefined);setUpdatedAt(undefined);
    setJumpRun(undefined);setExtraSections({});setSelectionData({});setSelectionErrors({});setInventoryData(undefined);setHappyData(undefined);
    setInventoryCoverage([]);setHealth(undefined);healthRef.current=undefined;continuationAt.current=0;setReminders({});setQuoteHistory([]);setSkillHistory([]);setActivityHistory([]);setJumpHistory([]);setTrainingTrend([]);setTrainingHistoryCount(0);setTrainingDelta({});setFinanceTrend([]);setFinanceNetworthDelta(undefined);setMarketQuotes({});setHonorRows([]);setHonorUpdatedAt(undefined);setMeritAccountData(undefined);setMeritCatalogueData(undefined);setItemCatalogue([]);setItemCatalogueRaw(undefined);setSymStockProgress(undefined);
    setSymGoalState({id:"sym-ii-benefit",label:"SYM II benefit",current:0,target:300000000,updatedAt:Date.now(),notes:"Manually tracked goal; confirm the exact in-game requirement."});setSymCurrentInput("0");setSymTargetInput("300000000");
  }
  async function syncAccount(automatic=false){
    if(extraLock.current)return;
    extraLock.current=true;setAutoLoading(true);const e=epoch.current;
    try{
      const r=await send({type:"COMPANION_ACCOUNT_SYNC",automatic});
      if(epoch.current!==e)return;
      if(r.connected===false){resetAccountView();return;}
      if(!r.ok||!r.data){if(!automatic)setError(r.error??"Account sync unavailable.");return;}
      const next=r.data as Sections;setExtraSections(next);
      const selections=Object.fromEntries(Object.entries(next).filter(([k,v])=>v.ok&&!k.includes(":")).map(([k,v])=>[k,body(v)]));
      setSelectionData(old=>({...old,...selections}));
      setSelectionErrors(Object.fromEntries(Object.entries(next).filter(([,v])=>!v.ok||v.stale).map(([k,v])=>[k,v.ok?v.warning??"Cached data":v.error])));
      const cat=next.itemCatalogue;
      if(cat?.ok){setItemCatalogue(summarizeItemCatalogue(cat.data));setItemCatalogueRaw(cat.data);setItemCatalogueUpdatedAt(cat.updatedAt);}
      const inv=HAPPY_CATEGORIES.map(c=>next["inventory:"+c]);
      if(inv.every(r=>r?.ok&&!r.stale&&rec(r.data)?.schemaRecognised===true&&rec(r.data)?.truncated!==true)){
        const combined=inv.flatMap(r=>summarizeInventory(body(r)));
        const complete={inventory:combined,schemaRecognised:true,pagesFetched:inv.reduce((sum,r)=>sum+Number(rec(body(r))?.pagesFetched??0),0)};
        setHappyData(complete);setInventoryCoverage([...HAPPY_CATEGORIES]);
        setInventoryUpdatedAt(Math.min(...inv.map(r=>r.ok?r.updatedAt:0)));
      }else{setHappyData(undefined);}
      const quotes=Object.fromEntries(Object.entries(next).filter(([k,v])=>k.startsWith("quote:")&&v.ok).map(([k,v])=>[Number(k.slice(6)),body(v) as MarketPriceSummary]));
      setMarketQuotes(old=>({...old,...quotes}));
      const honors=[...detailedHonors(next),...detailedMedals(next)];setHonorRows(honors);
      const honorTimes=Object.entries(next).filter(([k,v])=>k.startsWith("honor:")&&v.ok).map(([,v])=>v.ok?v.updatedAt:0);
      if(honorTimes.length)setHonorUpdatedAt(Math.min(...honorTimes));
      setMeritAccountData(body(next.merits));setMeritCatalogueData(body(next.meritCatalogue));
      setSymStockProgress(summarizeSymStock(body(next.stocks),body(next.stockCatalogue)));
      await refreshHistory();void refreshStatus();
    }catch {if(!automatic)setError("Account sync failed; retry later.");}
    finally{extraLock.current=false;setAutoLoading(false);}
  }

  async function persistProgress(next: JumpProgress) {
    setProgress(next);
    await chrome.storage.local.set({ activeJump: next });
  }

  function updatePreset(patch: Partial<Preset>) {
    if (!activePreset) return;
    setPresets(current => current.map(p => p.id === activePreset.id ? { ...p, ...patch } : p));
  }

  async function savePresetEdits(next = presets) {
    try { await chrome.storage.local.set({ jumpPresets: next }); }
    catch { setError("Could not save preset. Local storage may be full."); }
  }

  async function addPlannedItem() {
    if (!activePreset) return;
    const next = presets.map(p => p.id === activePreset.id ? { ...p, items: [...p.items, { id: crypto.randomUUID(), name: "", quantity: 1, unitPrice: 0 }] } : p);
    setPresets(next);
    await savePresetEdits(next);
  }

  async function removePlannedItem(itemId: string) {
    if (!activePreset) return;
    const next = presets.map(p => p.id === activePreset.id ? { ...p, items: p.items.filter(item => item.id !== itemId) } : p);
    setPresets(next);
    await savePresetEdits(next);
  }

  async function connect() {
    setError("");
    const result = await send({ type: "COMPANION_SET_KEY", key: apiKey, remember:rememberKey });
    if (!result.ok) {
      setError(result.error ?? "Could not save API key.");
      return;
    }
    setApiKey("");
    setConnected(true);
    await refresh(); void syncAccount();
  }

  async function disconnect() {
    await send({ type: "COMPANION_CLEAR_KEY" });
    resetAccountView();
    setError("");
  }

  async function setCooldownReminder(label: string, seconds: number) {
    const result = await send<ApiReply & { reminderAt?: number }>({ type: "COMPANION_SET_REMINDER", label, seconds });
    if (!result.ok) setError(result.error ?? "Could not set reminder.");
    else setReminderMessage(label + " reminder set for " + new Date(result.reminderAt ?? Date.now() + seconds * 1000).toLocaleTimeString() + ".");
  }

  async function refresh(automatic=false) {
    if(refreshLock.current)return;refreshLock.current=true;const e=epoch.current;
    setLoading(true);
    if(!automatic)setError("");
    try {
      const result = await send({ type: "COMPANION_REFRESH",automatic });
      if(epoch.current!==e)return;
      if (!result.ok || !result.data) {
        if (result.connected === false) resetAccountView();
        throw new Error(result.error ?? "Refresh failed.");
      }

      setSections(result.data);
      setSelectionData(old=>({...old,money:body(result.data?.money),travel:body(result.data?.travel)}));
      const basic = result.data.basic.ok ? result.data.basic.data : {};
      const bars = result.data.bars.ok ? result.data.bars.data : {};
      const cooldowns = result.data.cooldowns.ok ? result.data.cooldowns.data : {};
      setUpdatedAt(result.updatedAt);
      setSnapshot(buildDashboardSnapshot(basic, bars, cooldowns, result.updatedAt));
      setConnected(true);
    } catch (e) {
      if(!automatic)setError(e instanceof Error ? e.message : "Could not refresh Torn data.");
    } finally {
      refreshLock.current=false;setLoading(false);
    }
  }

  async function loadInventory() {
    setInventoryLoading(true);
    setError("");
    try {
      const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_INVENTORY", category: inventoryCategory });
      if (!result.ok) {
        if (result.connected === false) setConnected(false);
        throw new Error(result.error ?? "Inventory request failed.");
      }
      setInventoryData(result.data);
      const recognised = Boolean((result.data as { schemaRecognised?: boolean } | undefined)?.schemaRecognised);
      setInventoryCoverage(recognised ? [inventoryCategory] : []);
      if (!recognised) throw new Error("Torn returned an inventory shape this version cannot safely interpret. The raw response is retained; no zero-quantity assumptions were made.");
      setInventoryUpdatedAt(result.updatedAt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load inventory.");
    } finally {
      setInventoryLoading(false);
    }
  }

  async function loadHappyInventory() {
    setInventoryLoading(true);
    setError("");
    try {
      const categories = ["Candy", "Booster", "Drug", "Special"];
      const pages: unknown[] = [];
      for (const category of categories) {
        const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_INVENTORY", category });
        if (!result.ok) throw new Error(result.error ?? "Could not load " + category + " inventory.");
        pages.push(result.data);
      }
      const combined = pages.flatMap(page => summarizeInventory(page));
      const schemaRecognised = pages.every(page => Boolean((page as { schemaRecognised?: boolean } | undefined)?.schemaRecognised) && rec(page)?.truncated!==true);
      setInventoryData({
        inventory: combined,
        schemaRecognised,
        pagesFetched: pages.reduce<number>((sum, page) => sum + (Number((page as { pagesFetched?: number })?.pagesFetched) || 0), 0),
        pagination: { total: combined.length },
        rawFirstPage: pages
      });
      setInventoryCoverage(schemaRecognised ? categories : []);
      if(schemaRecognised)setHappyData({inventory:combined,schemaRecognised:true});
      if (!schemaRecognised) throw new Error("At least one inventory category returned an unrecognised schema. The planner will not assume those items are absent.");
      setInventoryUpdatedAt(Date.now());
      setInventoryCategory("Candy");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load happy-jump inventory.");
    } finally { setInventoryLoading(false); }
  }

  async function loadItemCatalogue() {
    setItemCatalogueLoading(true);
    setError("");
    try {
      const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_TORN_SELECTION", selection: "items" });
      if (!result.ok) throw new Error(result.error ?? "Torn item catalogue unavailable.");
      setItemCatalogueRaw(result.data);
      const entries = summarizeItemCatalogue(result.data);
      setItemCatalogue(entries);
      setItemCatalogueTruncated(Boolean((result.data as { truncated?: boolean } | undefined)?.truncated));
      setItemCatalogueUpdatedAt(result.updatedAt);
      if (!entries.length) throw new Error("The item catalogue response was received, but no item IDs were recognised. Inspect the raw response.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load item catalogue.");
    } finally { setItemCatalogueLoading(false); }
  }

  async function loadHappyJumpData() {
    await loadHappyInventory();
    await loadItemCatalogue();
  }

  async function quoteAndAddTradingOpportunity() {
    const itemId = Number(advisorItemId), buyCost = Number(advisorBuyCost), quantity = Number(advisorQuantity), hours = Number(advisorHours), fees = Number(advisorFees);
    if (!Number.isSafeInteger(itemId) || itemId <= 0 || !Number.isFinite(buyCost) || buyCost < 0 || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(hours) || hours < 0 || !Number.isFinite(fees) || fees < 0) { setError("Enter valid item ID, buy cost, quantity, time and fees."); return; }
    setMarketLoadingId(itemId); setError("");
    try {
      const result = await send<ApiReply & {data?:MarketPriceSummary}>({type:"COMPANION_MARKET_PRICE",itemId});
      if (!result.ok || !result.data?.lowestListingPrice) throw new Error(result.error ?? "No current lowest listing quote was returned.");
      const opportunity: MoneyOpportunity = { id:crypto.randomUUID(),name:"Item #"+itemId+" market spread",kind:moneyKind,principal:buyCost*quantity,grossReturn:(result.data.lowestListingPrice-buyCost)*quantity,fees,hours,risk:"medium",updatedAt:result.data.cacheTimestamp!==undefined?(result.data.cacheTimestamp<1e12?result.data.cacheTimestamp*1000:result.data.cacheTimestamp):(result.updatedAt??Date.now()),source:"torn-api",notes:"Lowest public listing is a sell-price proxy, not a guaranteed sale; listing depth and competition can change." };
      setMarketQuotes(current=>({...current,[itemId]:result.data!}));
      setMoneyOpportunities(current=>{const next=[opportunity,...current];void chrome.storage.local.set({moneyOpportunities:next});return next;});
    } catch(e) { setError(e instanceof Error ? e.message : "Could not calculate market spread."); }
    finally { setMarketLoadingId(undefined); }
  }

  async function loadMarketQuote(itemId: number) {
    setMarketLoadingId(itemId);
    setError("");
    try {
      const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_MARKET_PRICE", itemId });
      if (!result.ok) {
        if (result.connected === false) setConnected(false);
        throw new Error(result.error ?? "Market quote unavailable.");
      }
      setMarketQuotes(current => ({ ...current, [itemId]: result.data as MarketPriceSummary }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load market quote.");
    } finally {
      setMarketLoadingId(undefined);
    }
  }

  async function loadMarketQuotesFor(items: Array<{ itemId: number }>) {
    const ids = [...new Set(items.map(item => item.itemId).filter(id => Number.isSafeInteger(id) && id > 0))];
    if (!ids.length) return;
    setBulkMarketLoading(true);
    setError("");
    try {
      // Sequential, user-triggered lookups stay comfortably below Torn's
      // per-key request limit and avoid a burst of parallel requests.
      for (const itemId of ids) {
        const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_MARKET_PRICE", itemId });
        if (!result.ok) {
          if (result.connected === false) setConnected(false);
          throw new Error(result.error ?? `Market quote unavailable for item ${itemId}.`);
        }
        setMarketQuotes(current => ({ ...current, [itemId]: result.data as MarketPriceSummary }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Some market quotes could not be loaded.");
    } finally {
      setBulkMarketLoading(false);
    }
  }

  async function loadSelection(selection: string, category?: string): Promise<unknown | undefined> {
    const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_SELECTION", selection, category });
    if (!result.ok) {
      if (result.connected === false) setConnected(false);
      setSelectionErrors(current => ({ ...current, [selection]: result.error ?? "Selection unavailable." }));
      return undefined;
    }
    setSelectionErrors(current => { const next = { ...current }; delete next[selection]; return next; });
    setSelectionData(current => ({ ...current, [selection]: result.data }));
    return result.data;
  }

  async function loadHonors() {
    setHonorLoading(true); setError("");
    try {
      const [catalogue, unlocked, meritAccount, meritCatalogue] = await Promise.all([
        send<ApiReply & {data?:unknown}>({type:"COMPANION_TORN_SELECTION",selection:"honors"}),
        loadSelection("honors"),
        loadSelection("merits"),
        send<ApiReply & {data?:unknown}>({type:"COMPANION_TORN_SELECTION",selection:"merits"})
      ]);
      if (meritAccount !== undefined) setMeritAccountData(meritAccount);
      if (meritCatalogue.ok) setMeritCatalogueData(meritCatalogue.data);
      if (!catalogue.ok) throw new Error(catalogue.error ?? "Honor catalogue unavailable.");
      if (unlocked === undefined) throw new Error("Your unlocked honors could not be read. Check that your API key includes Minimal access.");
      let merged = mergeHonorData(catalogue.data, unlocked);
      if (!merged.length) throw new Error("Torn returned an honor response shape this version does not recognize; no honor requirements were guessed.");
      if (honorCategory) {
        const detail = await loadSelection("honors", honorCategory);
        if (detail !== undefined) {
          const detailedRows = mergeHonorData(detail, unlocked);
          if (detailedRows.length) merged = merged.map(row => detailedRows.find(x=>x.id===row.id) ?? row);
        }
      }
      setHonorRows(merged);
      setHonorUpdatedAt(Date.now());
    } catch(e) { setError(e instanceof Error ? e.message : "Could not load honors."); }
    finally { setHonorLoading(false); }
  }

  async function loadTraining(){setExtraLoading(true);try{await syncAccount();}finally{setExtraLoading(false);}}
  async function loadFinance(){setExtraLoading(true);try{await refresh();await syncAccount();}finally{setExtraLoading(false);}}

  async function recordJumpResult() {
    if (!activePreset || !connected) return;
    const record: JumpHistoryRecord = {
      id: crypto.randomUUID(), createdAt: Date.now(), presetName: activePreset.name,
      energyBefore: activePreset.currentEnergy, energyAfter: snapshot?.bars.energy?.current,
      happyBefore: snapshot?.bars.happy?.current ?? 0, targetHappy: happyTarget,
      projectedHappy: happyPlan.projectedHappyAfterEcstasy,
      estimatedSpend: happyPlan.totalCost + energyPrep.estimatedCost + (planSummary?.totalCost ?? 0), notes: activePreset.notes
    };
    try{await saveJumpHistory(record);setJumpHistory(await listJumpHistory());}catch{setError("Could not save private jump history.");}
  }

  async function clearLocalProgress() {
    if (!window.confirm("Delete private history for your currently connected Torn account (including snapshots, skills and quotes)? This cannot be undone.")) return;
    try{await clearLocalRecords();}catch{setError("Connect your account to clear its private history.");return;}setTrainingTrend([]);setFinanceTrend([]);setQuoteHistory([]);setSkillHistory([]);setActivityHistory([]);
    await chrome.storage.local.remove("activeJump");
    setJumpHistory([]);
    setSymGoalState({ id: "sym-ii-benefit", label: "SYM II benefit", current: 0, target: 300000000, updatedAt: Date.now(), notes: "Manually tracked goal; confirm the exact in-game requirement." });
    setSymCurrentInput("0");
    setSymTargetInput("300000000");
    setTrainingHistoryCount(0);
    setTrainingDelta({});
    setFinanceNetworthDelta(undefined);
  }

  async function refreshSymStock() {
    setSymStockLoading(true);
    try {
      const userStocks = await loadSelection("stocks");
      if (!userStocks) throw new Error("Could not read your stock holdings. Check that your API key has Limited access to user/stocks.");
      const marketResult = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_TORN_SELECTION", selection: "stocks" });
      if (!marketResult.ok) throw new Error(marketResult.error ?? "Torn stock catalogue unavailable.");
      const progress = summarizeSymStock(userStocks, marketResult.data);
      if (!progress) throw new Error("SYM stock data was not present in the returned stock catalogue.");
      setSymStockProgress(progress);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh SYM holdings.");
    } finally { setSymStockLoading(false); }
  }

  async function persistSymGoal() {
    const next: SymGoalRecord = {
      ...symGoal, current: Math.max(0, Number(symCurrentInput) || 0),
      target: Math.max(0, Number(symTargetInput) || 0), updatedAt: Date.now()
    };
    try{await saveSymGoal(next);setSymGoalState(next);}catch{setError("Connect your account to save its private goal.");}
  }

  async function savePreset() {
    const preset: Preset = {
      id: crypto.randomUUID(),
      name: newName.trim() || "New jump preset",
      currentEnergy: 0,
      targetEnergy: 1000,
      cashBudget: 0,
      happinessMethod: "Configure method",
      notes: "Enter your own item quantities and current prices.",
      items: []
    };
    const next = [...presets, preset];
    setPresets(next);
    setSelectedPreset(preset.id);
    setNewName("");
    try {
      await chrome.storage.local.set({ jumpPresets: next });
    } catch {
      setError("Could not save preset. Local storage may be full.");
    }
  }

  const activePreset = useMemo(() => presets.find(p => p.id === selectedPreset) ?? presets[0], [presets, selectedPreset]);
  const checkedCount = progress.presetId === selectedPreset ? progress.checked.length : 0;
  const planSummary = activePreset ? calculateJumpPlan(activePreset) : undefined;
  const inventoryRows = summarizeInventory(inventoryData);
  const freshExtra=(key:string)=>extraSections[key]?.ok&&!extraSections[key].stale?body(extraSections[key]):undefined;
  const company=companyModifiers(freshExtra("job"),freshExtra("jobpoints"),freshExtra("companies"));
  const freshQuote=(id:number)=>{const q=marketQuotes[id];const at=q?.cacheTimestamp!==undefined?q.cacheTimestamp*1000:undefined;return at!==undefined&&clockNow>=at&&clockNow-at<=75*60_000?q:undefined;};
  const happyInventory = Boolean(happyData) && itemCatalogue.length>0
    ? VERIFIED_HAPPY_ITEMS.flatMap(known => {
        const matches=summarizeInventory(happyData).filter(item=>item.name.toLowerCase()===known.name.toLowerCase());
        const inventoryItem=matches[0];
        const catalogueItem = itemCatalogue.find(item => item.name.toLowerCase() === known.name.toLowerCase());
        const itemId = inventoryItem?.id ?? catalogueItem?.id;
        if (!itemId) return [];
        return [{
          itemId, name: known.name, happyGain: known.name === "Erotic DVD" && (company.confirmed?company.dvd:adultNoveltiesTenStar) ? 5000 : known.baseHappy,
          ownedQuantity: matches.reduce((sum,item)=>sum+(item.quantity??0),0),
          unitPrice: freshQuote(itemId)?.lowestListingPrice ?? 0,
          marketQuantity: freshQuote(itemId)?.lowestListingQuantity ?? 0,
          source: "verified-game-reference" as const,
          category: known.category,
          cooldownMinutes: known.cooldownMinutes
        }];
      })
    : [];
  const xanaxItem = happyInventory.find(item => item.name.toLowerCase() === "xanax");
  const ecstasyId=itemCatalogue.find(i=>i.name.toLowerCase()==="ecstasy")?.id;
  const ecstasyOwned=happyData?summarizeInventory(happyData).filter(i=>i.name.toLowerCase()==="ecstasy").reduce((sum,i)=>sum+(i.quantity??0),0):undefined;
  const ecstasyQuote=ecstasyId?freshQuote(ecstasyId):undefined;
  const ecstasyCost=ecstasyEnabled&&ecstasyOwned===0&&ecstasyQuote?.lowestListingPrice&&ecstasyQuote.lowestListingQuantity?ecstasyQuote.lowestListingPrice:0;
  const ecstasyKnown=!ecstasyEnabled||(ecstasyOwned!==undefined&&ecstasyOwned>0)||ecstasyCost>0;
  const energyPrep = calculateEnergyPrep(snapshot?.bars.energy?.current ?? activePreset?.currentEnergy ?? 0, activePreset?.targetEnergy ?? 1000, 250, xanaxItem?.ownedQuantity ?? 0, xanaxItem?.unitPrice ?? 0);
  const companyGain=company.confirmed?company.specialGain:companySpecialGain;
  const availableWallet=fresh(sections?.money,clockNow,10*60_000)?num(rec(rec(body(sections?.money))?.money)?.wallet):undefined;
  const walletBudget=activePreset?.cashBudget&&activePreset.cashBudget>0?activePreset.cashBudget:availableWallet;
  const suggestedCompanyUses=company.confirmed&&companyGain>0&&company.specialCost&&company.points!==undefined
    ?Math.min(Math.floor(company.points/company.specialCost),Math.ceil(Math.max(0,(ecstasyEnabled?Math.ceil(happyTarget/2):happyTarget)-(snapshot?.bars.happy?.current??0))/companyGain)):0;
  const uses=company.confirmed?Math.min(companySpecialUses,company.points!==undefined&&company.specialCost?Math.floor(company.points/company.specialCost):0):companySpecialUses;
  const planReady=!!(snapshot?.bars.energy&&snapshot?.bars.happy&&happyData&&itemCatalogue.length&&sections?.bars?.ok&&!sections.bars.stale);
  const currentBooster=sections?.cooldowns?.ok&&!sections.cooldowns.stale&&snapshot?.cooldowns.booster
    ? remainingCooldownSeconds(snapshot.cooldowns.booster.seconds,sections.cooldowns.updatedAt,clockNow):undefined;
  // Bucket the remaining room to minutes to avoid recalculating the bounded
  // optimization on every 1-second UI clock tick.
  const boosterRoom=currentBooster===undefined?undefined:Math.max(0,1440-Math.ceil(currentBooster/60));
  const planInput={
    currentHappy: energyPrep.xanaxNeeded>0?Math.min(snapshot?.bars.happy?.current??0,snapshot?.bars.happy?.maximum??0):snapshot?.bars.happy?.current??0,
    targetHappy: happyTarget, ecstasyEnabled, happyMultiplier,
    candyExtraMultiplier: (company.confirmed?company.grocery:groceryAbsorption) ? 1.1 : 1,
    otherHappyBonus: companyGain * uses,
    boosterCooldownReduction: company.confirmed?company.reduction:boosterCooldownReduction, cashBudget: walletBudget,
    additionalCost: energyPrep.estimatedCost+ecstasyCost, additionalCostKnown: energyPrep.priceKnown && (energyPrep.xanaxToBuy===0 || (xanaxItem?.marketQuantity??0)>=energyPrep.xanaxToBuy) && ecstasyKnown,
    items: happyInventory.filter(item => item.category !== "drug" && item.name!=="Yellow Easter Egg"),
    boosterRoomMinutes:energyPrep.xanaxNeeded===0?boosterRoom:undefined
  };
  const planKey=JSON.stringify(planInput);
  const happyPlan=useMemo(()=>calculateHappyJump(planInput),[planKey]);
  const drugSeconds=sections?.cooldowns?.ok&&!sections.cooldowns.stale&&snapshot?.cooldowns.drug?remainingCooldownSeconds(snapshot.cooldowns.drug.seconds,sections.cooldowns.updatedAt,clockNow):undefined;
  const happyResetSeconds=900-Math.floor(clockNow/1000)%900;
  const cooldownAt=sections?.cooldowns?.ok?sections.cooldowns.updatedAt:updatedAt??clockNow;
  const barAt=sections?.bars?.ok?sections.bars.updatedAt:updatedAt??clockNow;
  const finance=summarizeFinance(selectionData.money,selectionData.networth,clockNow);
  const travel=rec(rec(selectionData.travel)?.travel);
  const intelligenceMinute=Math.floor(clockNow/60_000);
  const meritRank=useMemo(()=>rankTrackedHonors(honorRows,settings.progressSync?extraSections:{},clockNow,meritSort),[honorRows,extraSections,settings.progressSync,intelligenceMinute,meritSort]);
  const advice=useMemo(()=>moneyAdvice(sections??{},extraSections,clockNow),[sections,extraSections,intelligenceMinute]);
  const plannerTasks=useMemo(()=>derivePlannerTasks(sections??{},extraSections,clockNow),[sections,extraSections,intelligenceMinute]);
  const actions=sections?.bars?.ok&&!sections.bars.stale?prioritiseDailyActions({
    energy:snapshot?.bars.energy?.current,energyMax:snapshot?.bars.energy?.maximum,
    nerve:snapshot?.bars.nerve?.current,nerveMax:snapshot?.bars.nerve?.maximum,
    cooldowns:(["drug","booster","medical"] as const).flatMap(name=>snapshot?.cooldowns[name]?[{name:name[0].toUpperCase()+name.slice(1),remainingSeconds:remainingCooldownSeconds(snapshot.cooldowns[name]!.seconds,cooldownAt,clockNow)}]:[]),
    now:clockNow
  }).filter(a=>a.category!=="cooldown"||a.dueAt!==clockNow):[];
  const rawJournal=extraSections.activityToday;
  const todayJournal=settings.activityLogs&&rawJournal?.ok&&(rawJournal.data as ActivityDay)?.day===utcDay(clockNow)?rawJournal.data as ActivityDay:undefined;
  const typicalGym=useMemo(()=>personalGymBaseline(activityHistory,utcDay(clockNow)),[activityHistory,utcDay(clockNow)]);
  const knownGymEnergy=todayJournal&&(todayJournal.gymEnergy>0||todayJournal.complete&&todayJournal.coverage.some(c=>c.kind==="gym"&&c.available)&&todayJournal.unknownGymEnergy===0)?todayJournal.gymEnergy:undefined;
  const jumpGuide=useMemo(()=>withJumpRun(deriveJumpGuide(sections??{},extraSections,guidePrefs,clockNow),jumpRun),[sections,extraSections,guidePrefs,jumpRun,Math.floor(clockNow/5000)]);
  const monitoring=settings.autoSync&&settings.notifications&&settings.jumpMonitoring&&settings.alerts.jump!==false;
  const guideProps={guide:jumpGuide,prefs:guidePrefs,now:clockNow,change:changeJumpPrefs,next:async()=>{const r=await send({type:"COMPANION_JUMP_NEXT"});if(r.ok)setJumpRun(undefined);},monitoring};
  const nextActions=[
    ...actions.filter(a=>a.id!=="energy"||!snapshot?.bars.energy||snapshot.bars.energy.current<=snapshot.bars.energy.maximum).map(a=>({...a,view:(a.id==="energy"?"training":a.id==="nerve"?"daily":"jump") as typeof tab})),
    ...plannerTasks.filter(t=>t.priority>=60).map(t=>({id:t.id,title:t.title,reason:t.detail,score:t.priority,view:"planner" as typeof tab})),
    ...advice.filter(a=>a.priority>=60).map(a=>({id:a.id,title:a.title,reason:a.detail,score:a.priority,view:"finance" as typeof tab})),
    ...(settings.activityLogs&&todayJournal&&rawJournal?.ok&&!rawJournal.stale&&typicalGym&&typicalGym.target>0&&knownGymEnergy!==undefined&&knownGymEnergy<typicalGym.target&&todayJournal.complete&&todayJournal.coverage.some(c=>c.kind==="gym"&&c.available)&&todayJournal.unknownGymEnergy===0&&snapshot?.bars.energy&&snapshot.bars.energy.current>=snapshot.bars.energy.maximum*.6&&snapshot.bars.energy.current<=snapshot.bars.energy.maximum?[{id:"training-reference",title:"Review today’s training",reason:knownGymEnergy.toLocaleString()+" E logged · "+typicalGym.target.toLocaleString()+" E personal reference",score:52,view:"insights" as typeof tab}]:[]),
    ...(meritRank[0]?[{id:"merit",title:meritRank[0].name,reason:meritRank[0].percent+"% complete · "+meritRank[0].remaining.toLocaleString()+" remaining",score:45+meritRank[0].percent/3,view:"merits" as typeof tab}]:[]),
    ...(jumpGuide.ready||jumpGuide.stage==="stack"||jumpGuide.stage==="buy"?[{id:"jump-ready",title:jumpGuide.title,reason:jumpGuide.detail,score:jumpGuide.ready?110:75,view:"jump" as typeof tab}]:[])
  ].sort((a,b)=>b.score-a.score);
  const actionList=(limit:number)=><div className="tc-action-list">{nextActions.slice(0,limit).map(a=><button key={a.id} className="tc-action-row" onClick={()=>setTab(a.view)}><span><strong>{a.title}</strong><small>{a.reason}</small></span><span aria-hidden>›</span></button>)}</div>;
  const currentPath = (window.location.pathname + window.location.search).toLowerCase();
  const pageContext = currentPath.includes("gym.php") ? "Gym" :
    currentPath.includes("item.php") ? "Items" :
    currentPath.includes("bank.php") ? "Bank" :
    currentPath.includes("page.php?sid=stocks") ? "Stocks" :
    currentPath.includes("company") ? "Company" : currentPath.includes("education.php")?"Education":currentPath.includes("mission.php")?"Missions":currentPath.includes("factions.php")?"Faction":currentPath.includes("sid=crimes")?"Crimes":currentPath.includes("museum.php")?"Museum":"Torn";
  const playerLabel = snapshot?.player.name
    ? `${snapshot.player.name}${snapshot.player.level !== undefined ? ` · Level ${snapshot.player.level}` : ""}`
    : "Player details unavailable";

  return (
    <aside className={"tc-hud"+(workspace?" tc-workspace":"")} aria-label="Torn Companion">
      {!workspace&&<button className="tc-pill" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} style={{ pointerEvents: "auto" }}>
        <span className={connected ? "tc-dot tc-dot-live" : "tc-dot"} /> <span>Companion</span>{jumpGuide.ready&&<span className="tc-jg-pill-ready">Jump ready</span>}{snapshot?.bars.energy&&<span className="tc-pill-metric">E {snapshot.bars.energy.current}</span>}<span aria-hidden>{expanded ? "⌃" : "⌄"}</span>
      </button>}
      {expanded && (
        <section ref={panelRef} className="tc-panel" style={{ pointerEvents: "auto" }}>
          <header>
            <div><strong>Torn Companion</strong><div className="tc-muted">{connected?autoLoading?"Syncing account…":"Account intelligence":"Connect to get started"}</div></div>
            {!workspace&&<button className="tc-secondary" onClick={()=>void send({type:"COMPANION_OPEN_WORKSPACE"})} aria-label="Open full workspace">↗ Workspace</button>}
            <button className="tc-icon-button" onClick={() => setShowSettings(v => !v)} aria-label="Settings">⚙</button>
          </header>

          <nav className="tc-tabs" aria-label="Companion sections">
            <button className={tab === "home" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("home")}>Overview</button>
            <button className={tab === "planner" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={()=>setTab("planner")}>Planner</button>
            <button className={tab === "insights" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={()=>setTab("insights")}>Insights</button>
            <button className={tab === "jump" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("jump")}>Happy Jump</button>
            <button className={tab === "inventory" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("inventory")}>Inventory</button>
            <button className={tab === "training" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("training")}>Training</button>
            <button className={tab === "finance" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("finance")}>Finance</button>
            <button className={tab === "progress" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("progress")}>Progress</button>
            <button className={tab === "daily" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("daily")}>Daily</button>
            <button className={tab === "merits" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("merits")}>Merits</button>
            <button className={tab === "advisor" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("advisor")}>Money</button>
          </nav>

          {showSettings && (
            <div className="tc-settings">
              <strong>Connection & automation</strong>
              <p className="tc-muted">API reads only; no gameplay actions. A Minimal key enables bars and inventory; Limited enables finances and battle stats. Higher access is optional.</p>
              {!connected&&workspace&&<><label className="tc-label">Torn API key<input className="tc-input" type="password" autoComplete="off" placeholder="16-character API key" value={apiKey} onChange={e=>setApiKey(e.target.value)}/></label><label className="tc-step"><input type="checkbox" checked={rememberKey} onChange={e=>setRememberKey(e.target.checked)}/>Remember on this device (extension-owned storage)</label><button className="tc-primary" onClick={connect} disabled={apiKey.trim().length!==16||loading}>Connect</button></>}
              {!connected&&!workspace&&<button className="tc-primary" onClick={()=>void send({type:"COMPANION_OPEN_WORKSPACE"})}>Connect securely in workspace</button>}
              {connected&&<button className="tc-secondary" onClick={disconnect}>Disconnect & clear account cache</button>}
              <a href="https://www.torn.com/preferences.php#tab=api" target="_blank" rel="noreferrer">Manage API key ↗</a>
              <label className="tc-step"><input type="checkbox" checked={settings.autoSync} onChange={e=>void changeSettings({...settings,autoSync:e.target.checked})}/>Automatically refresh on active Torn tabs</label>
              <label className="tc-step"><input type="checkbox" checked={settings.backgroundSync} disabled={!settings.autoSync} onChange={e=>void changeSettings({...settings,backgroundSync:e.target.checked})}/>Check account every 5 minutes in background</label>
              <label className="tc-step"><input type="checkbox" checked={settings.jumpMonitoring} disabled={!settings.autoSync||!settings.notifications} onChange={e=>void changeSettings({...settings,jumpMonitoring:e.target.checked})}/>Check Happy Jump even when Torn is closed</label>
              <label className="tc-step"><input type="checkbox" checked={settings.activityLogs} onChange={e=>void changeSettings({...settings,activityLogs:e.target.checked})}/>Selected activity journal (Full / Custom key)</label>
              <label className="tc-step"><input type="checkbox" checked={settings.progressSync} onChange={e=>void changeSettings({...settings,progressSync:e.target.checked})}/>Historical progress comparisons</label>
              <label className="tc-step"><input type="checkbox" checked={settings.notifications} onChange={e=>void changeSettings({...settings,notifications:e.target.checked})}/>Notifications enabled</label>
              <label className="tc-step"><input type="checkbox" checked={settings.quietEnabled} onChange={e=>void changeSettings({...settings,quietEnabled:e.target.checked})}/>Quiet hours (device time)</label>
              {settings.quietEnabled&&<div className="tc-plan-input-grid"><label className="tc-label">From<input className="tc-input" type="time" value={settings.quietStart} onChange={e=>void changeSettings({...settings,quietStart:e.target.value})}/></label><label className="tc-label">Until<input className="tc-input" type="time" value={settings.quietEnd} onChange={e=>void changeSettings({...settings,quietEnd:e.target.value})}/></label></div>}
              <details className="tc-advanced"><summary>Notification categories & request budget</summary>
                {Object.entries(settings.alerts).map(([id,on])=><label key={id} className="tc-step"><input type="checkbox" checked={on} onChange={e=>void changeSettings({...settings,alerts:{...settings.alerts,[id]:e.target.checked}})}/>{id[0].toUpperCase()+id.slice(1)}</label>)}
                <label className="tc-label">Bar warning lead (minutes)<input className="tc-input" type="number" min="0" max="30" value={settings.leadMinutes} onChange={e=>void changeSettings({...settings,leadMinutes:Number(e.target.value)})}/></label>
                <label className="tc-label">Companion requests / minute<input className="tc-input" type="number" min="10" max="70" value={settings.budget} onChange={e=>void changeSettings({...settings,budget:Number(e.target.value)})}/></label>
              </details>
              <details className="tc-advanced"><summary>Private history & sync health</summary>
                <HealthPanel health={health} now={clockNow}/>
                <button className="tc-secondary" disabled={!connected} onClick={()=>void migrateHistory()}>Import older history from this surface</button>
                {migrationMessage&&<p className="tc-muted">{migrationMessage}</p>}
                <p className="tc-muted">New observations are stored by verified Torn account in the extension only. Import is optional; open both HUD and workspace to recover old origin-specific records.</p>
              </details>
              <p className="tc-muted">Keys are sent only to official Torn API servers. No analytics, external services, scraping or key export. The session cache is cleared on disconnect.</p>
            </div>
          )}

          {tab === "home" ? (
            <>
              <div className="tc-status-row">
                <span className={connected ? "tc-status tc-status-on" : "tc-status"}>{connected ? settings.autoSync?"Auto-sync on":"Auto-sync paused" : "Not connected"}</span>
                <button className="tc-secondary" onClick={()=>{void refresh();void syncAccount();}} disabled={!connected || loading}>{loading ? "Syncing…" : "Sync now"}</button>
              </div>
              {connected&&prefsReady&&<HappyJumpGuide {...guideProps} compact open={()=>setTab("jump")}/>}
              <details className="tc-context-links tc-advanced"><summary>Quick links · {pageContext}</summary>
                <small>Current Torn page: <strong>{pageContext}</strong></small>
                <button className="tc-secondary" onClick={() => setTab(pageContext === "Gym" ? "training" : pageContext === "Items" ? "inventory" : pageContext === "Bank" ? "finance" : pageContext === "Stocks" ? "progress" : ["Education","Missions","Faction","Crimes","Museum"].includes(pageContext)?"planner":"jump")}>
                  Open {pageContext === "Gym" ? "training" : pageContext === "Items" ? "inventory & jump prep" : pageContext === "Bank" ? "financial dashboard" : pageContext === "Stocks" ? "SYM tracker" : ["Education","Missions","Faction","Crimes","Museum"].includes(pageContext)?"account planner":"jump planner"}
                </button>
                <div>
                  <a href="https://www.torn.com/gym.php" target="_blank" rel="noreferrer">Gym</a>
                  <a href="https://www.torn.com/item.php" target="_blank" rel="noreferrer">Items</a>
                  <a href="https://www.torn.com/bank.php" target="_blank" rel="noreferrer">Bank</a>
                  <a href="https://www.torn.com/page.php?sid=stocks" target="_blank" rel="noreferrer">Stocks</a>
                </div>
              </details>

              {snapshot && (
                <div className="tc-dashboard">
                  <div className="tc-player-card">
                    <div><small>ACCOUNT</small><strong>{playerLabel}</strong></div>
                    {snapshot.player.status && <span>{snapshot.player.status}</span>}
                  </div>
                  <div className="tc-section-title">Next up <small>Based on account data</small></div>{actionList(4)}<button className="tc-secondary" onClick={()=>setTab("planner")}>Open account planner · {plannerTasks.length} tasks</button>
                  {todayJournal&&<button className="tc-insights-shortcut" onClick={()=>setTab("insights")}><span><strong>Today’s activity</strong><small>{rawJournal?.ok&&rawJournal.stale?"Cached journal":todayJournal.complete?"Observed game day":"Partial journal"}</small></span><span>{knownGymEnergy===undefined?"Gym energy unknown":(todayJournal.unknownGymEnergy||!todayJournal.complete?"≥ ":"")+knownGymEnergy.toLocaleString()+" E logged"} <b>↗</b></span></button>}
                  <div className="tc-section-title">Resources</div>
                  <div className="tc-bars-grid">
                    <BarCard label="Energy" metric={snapshot.bars.energy} observedAt={barAt} now={clockNow} />
                    <BarCard label="Nerve" metric={snapshot.bars.nerve} observedAt={barAt} now={clockNow} />
                    <BarCard label="Happy" metric={snapshot.bars.happy} observedAt={barAt} now={clockNow} />
                    <BarCard label="Life" metric={snapshot.bars.life} observedAt={barAt} now={clockNow} />
                  </div>
                  <div className="tc-section-title">Cooldowns <small>Live estimate from last refresh</small></div>
                  <div className="tc-cooldown-grid">
                    {(["drug", "medical", "booster"] as const).map(key => (
                      <div className="tc-cooldown-card" key={key}>
                        <small>{key[0].toUpperCase() + key.slice(1)}</small>
                        <strong>{snapshot.cooldowns[key] && updatedAt ? formatDuration(remainingCooldownSeconds(snapshot.cooldowns[key]!.seconds, cooldownAt, clockNow)) : "Unavailable"}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="tc-plan-summary"><div><small>Wallet</small><strong>{finance.wallet===undefined?"Unavailable":"$"+finance.wallet.toLocaleString()}</strong></div><div><small>Travel</small><strong>{typeof travel?.destination==="string"?travel.destination:"Unavailable"}</strong></div><div><small>Bank maturity</small><strong>{finance.cityBankTimeLeft===undefined?"Unavailable":formatDuration(finance.cityBankTimeLeft)}</strong></div><div><small>SYM blocks</small><strong>{symStockProgress?.blocksOwned??"Unavailable"}</strong></div></div>
                  <small className="tc-muted">{autoLoading?"Loading inventory, merits and holdings…":settings.notifications?"Smart reminders enabled":"Reminders paused"}</small>
                  {snapshot.player.name === undefined && <SectionError label="Basic" section={sections?.basic} />}
                  <SectionError label="Bars" section={sections?.bars} />
                  <SectionError label="Cooldowns" section={sections?.cooldowns} />
                  <div className="tc-data-heading">Bars observed {updatedAt ? new Date(updatedAt).toLocaleTimeString() : "—"}</div>
                  <details className="tc-raw-data">
                    <summary>Inspect raw API responses</summary>
                    {sections?.basic?.ok && <details><summary>Basic</summary><pre>{pretty(sections.basic.data)}</pre></details>}
                    {sections?.bars?.ok && <details><summary>Bars</summary><pre>{pretty(sections.bars.data)}</pre></details>}
                    {sections?.cooldowns?.ok && <details><summary>Cooldowns</summary><pre>{pretty(sections.cooldowns.data)}</pre></details>}
                  </details>
                </div>
              )}

              {!connected && <button className="tc-primary" onClick={()=>workspace?setShowSettings(true):void send({type:"COMPANION_OPEN_WORKSPACE"})}>Connect account</button>}
              {!snapshot && (
                <div className="tc-grid">
                  <div className="tc-card"><small>Account data</small><b>{connected ? "Refresh to load" : "Connect API"}</b></div>
                  <div className="tc-card"><small>Jump plan</small><b>{activePreset?.name ?? "Not configured"}</b></div>
                  <div className="tc-card"><small>Checklist</small><b>{checkedCount}/{STEPS.length} completed</b></div>
                  <div className="tc-card"><small>SYM goal</small><b>{symStockProgress?.blocksOwned??"Not synced"}</b></div>
                </div>
              )}
            </>
          ) : tab === "planner" ? (
            <PlannerPanel core={sections??{}} extra={extraSections} now={clockNow} quotes={quoteHistory} skills={skillHistory} reminders={reminders} settings={settings} health={health} onAlert={(...args)=>void alertAction(...args)}/>
          ) : tab === "insights" ? (
            <InsightsPanel extra={extraSections} settings={settings} history={activityHistory} now={clockNow}/>
          ) : tab === "jump" ? (
            <div className="tc-jump">
              <HappyJumpGuide {...guideProps}/>
              <details className="tc-advanced tc-jg-legacy"><summary>Advanced calculator, presets & history</summary>
              <label className="tc-label">Saved jump preset</label>
              <select className="tc-input" value={selectedPreset} onChange={e => {
                setSelectedPreset(e.target.value);
                void persistProgress({ presetId: e.target.value, checked: [], updatedAt: Date.now() });
              }}>
                {presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {activePreset && (
                <div className="tc-plan-editor">
                  <details className="tc-advanced"><summary>Custom preset & manual item list</summary>
                  <label className="tc-label">Preset name
                    <input className="tc-input" value={activePreset.name} onChange={e => updatePreset({ name: e.target.value })} onBlur={() => void savePresetEdits()} />
                  </label>
                  <div className="tc-plan-input-grid">
                    <label className="tc-label">Current energy
                      <input className="tc-input" type="number" min="0" value={activePreset.currentEnergy} onChange={e => updatePreset({ currentEnergy: Math.max(0, Number(e.target.value) || 0) })} onBlur={() => void savePresetEdits()} />
                    </label>
                    <label className="tc-label">Target energy
                      <input className="tc-input" type="number" min="0" value={activePreset.targetEnergy} onChange={e => updatePreset({ targetEnergy: Math.max(0, Number(e.target.value) || 0) })} onBlur={() => void savePresetEdits()} />
                    </label>
                    <label className="tc-label">Cash budget
                      <input className="tc-input" type="number" min="0" value={activePreset.cashBudget} onChange={e => updatePreset({ cashBudget: Math.max(0, Number(e.target.value) || 0) })} onBlur={() => void savePresetEdits()} />
                    </label>
                    <label className="tc-label">Happiness method
                      <select className="tc-input" value={activePreset.happinessMethod} onChange={e => { const next = presets.map(p => p.id === activePreset.id ? { ...p, happinessMethod: e.target.value } : p); setPresets(next); void savePresetEdits(next); }}>
                        <option value="chocolate">Chocolate / candy</option>
                        <option value="dvd">Erotic DVDs</option>
                        <option value="mixed">Mixed items</option>
                        <option value="custom">Custom / other</option>
                      </select>
                    </label>
                  </div>
                  <div className="tc-plan-summary">
                    <div><small>Energy gap</small><strong>{planSummary?.energyGap.toLocaleString()}</strong></div>
                    <div><small>Planned item cost</small><strong>{'$'}{planSummary?.totalCost.toLocaleString()}</strong></div>
                    <div><small>Items planned</small><strong>{planSummary?.itemCount.toLocaleString()}</strong></div>
                    <div><small>Budget remaining</small><strong className={planSummary?.withinBudget ? "tc-budget-ok" : "tc-budget-over"}>{'$'}{planSummary?.remainingBudget.toLocaleString()}</strong></div>
                  </div>
                  <div className="tc-items-heading"><strong>Planned items</strong><button className="tc-secondary" onClick={() => void addPlannedItem()}>+ Add item</button></div>
                  {activePreset.items.map(item => (
                    <div className="tc-item-row" key={item.id}>
                      <input className="tc-input" aria-label="Item name" placeholder="Item name" value={item.name} onChange={e => { const next = presets.map(p => p.id === activePreset.id ? { ...p, items: p.items.map(i => i.id === item.id ? { ...i, name: e.target.value } : i) } : p); setPresets(next); }} onBlur={() => void savePresetEdits()} />
                      <input className="tc-input tc-item-number" aria-label="Quantity" type="number" min="0" value={item.quantity} onChange={e => { const next = presets.map(p => p.id === activePreset.id ? { ...p, items: p.items.map(i => i.id === item.id ? { ...i, quantity: Math.max(0, Number(e.target.value) || 0) } : i) } : p); setPresets(next); }} onBlur={() => void savePresetEdits()} />
                      <input className="tc-input tc-item-number" aria-label="Unit price" type="number" min="0" value={item.unitPrice} onChange={e => { const next = presets.map(p => p.id === activePreset.id ? { ...p, items: p.items.map(i => i.id === item.id ? { ...i, unitPrice: Math.max(0, Number(e.target.value) || 0) } : i) } : p); setPresets(next); }} onBlur={() => void savePresetEdits()} />
                      <button className="tc-remove-item" aria-label="Remove item" onClick={() => void removePlannedItem(item.id)}>×</button>
                    </div>
                  ))}
                  <label className="tc-label">Routine notes
                    <textarea className="tc-input" rows={2} value={activePreset.notes} onChange={e => updatePreset({ notes: e.target.value })} onBlur={() => void savePresetEdits()} />
                  </label>
                  <p className="tc-muted">Custom scenario only. The smart plan below uses observed energy and supplies.</p></details>
                  <div className="tc-happy-planner">
                    <div className="tc-plan-summary"><div><small>Observed energy</small><strong>{snapshot?.bars.energy?.current??"Unknown"}</strong></div><div><small>Observed happiness</small><strong>{snapshot?.bars.happy?.current??"Unknown"}</strong></div></div>
                    {!planReady&&<p className="tc-section-warning">{autoLoading?"Loading your bars, inventory and catalogue…":"A complete fresh inventory and bars snapshot is needed. No missing quantities assumed."}</p>}
                    {company.confirmed&&<p className="tc-muted">{company.company} · {company.rating}★ · job points {company.points??"unavailable"} · eligible company modifiers applied.</p>}
                    <div className="tc-items-heading"><strong>Happy jump planner</strong><button className="tc-secondary" onClick={() => { setTab("inventory"); if (!inventoryData) void loadInventory(); }}>Inventory</button></div>
                    <button className="tc-secondary" onClick={() => void loadMarketQuotesFor(happyInventory)} disabled={bulkMarketLoading || happyInventory.length === 0}>
                      {bulkMarketLoading ? "Loading market quotes…" : "Get market quotes for all recognised happy items"}
                    </button>
                    <div className="tc-plan-input-grid">
                      <label className="tc-label">Target happiness
                        <input className="tc-input" type="number" min="0" max="99999" value={happyTarget} onChange={e => setHappyTarget(Math.min(99999, Math.max(0, Number(e.target.value) || 0)))} onBlur={()=>changeJumpPrefs({...guidePrefs,target:happyTarget})} />
                      </label>
                      <label className="tc-label">Confirmed multiplier
                        <select className="tc-input" value={happyMultiplier} onChange={e => changeJumpPrefs({...guidePrefs,multiplier:Number(e.target.value)})}>
                          <option value="1">Base effects (×1)</option>
                          <option value="1.5">Faction candy bonus (×1.5)</option>
                          <option value="2">Book bonus (×2)</option>
                          <option value="3">Event or faction + book (×3)</option>
                          <option value="4.5">Faction + event (×4.5)</option>
                          <option value="6">Book + event (×6)</option>
                          <option value="9">Faction + book + event (×9)</option>
                        </select>
                      </label>
                    </div>
                    {planReady&&<><div className="tc-plan-summary">
                      <div><small>Energy gap</small><strong>{energyPrep.energyGap.toLocaleString()}</strong></div>
                      <div><small>Xanax doses (estimate)</small><strong>{energyPrep.xanaxNeeded}</strong></div>
                      <div><small>Owned / to buy</small><strong>{energyPrep.xanaxOwnedUsed} / {energyPrep.xanaxToBuy}</strong></div>
                      <div><small>Estimated Xanax cost</small><strong>{energyPrep.priceKnown ? "$" + energyPrep.estimatedCost.toLocaleString() : "Quote needed"}</strong></div>
                      <div><small>Xanax happy</small><strong>Not counted across cooldowns</strong></div>
                      <div><small>Projected energy</small><strong>{energyPrep.projectedEnergy.toLocaleString()} / 1,000</strong></div>
                      <div><small>Above 1,000 cap</small><strong>{energyPrep.overflowEnergy.toLocaleString()}</strong></div>
                    </div>
                    <p className="tc-muted">Xanax is a drug (+250 energy, +75 happy, 360–480 minute cooldown). Review cooldown, addiction, overdose risk and your own plan before doing anything in-game. Stacking takes multiple cooldowns; excess happiness is not carried forward, and future Xanax happiness is not included. Rare Yellow Easter Eggs are excluded from the automatic plan.</p>
                    {!company.confirmed&&<details className="tc-advanced"><summary>Unverified company modifiers (optional)</summary><label className="tc-step"><input type="checkbox" checked={groceryAbsorption} onChange={e => setGroceryAbsorption(e.target.checked)} /><span>7* Grocery Store Absorption (+10% candy happy; confirm you have it)</span></label>
                    <label className="tc-step"><input type="checkbox" checked={adultNoveltiesTenStar} onChange={e => setAdultNoveltiesTenStar(e.target.checked)} /><span>10* Adult Novelties: Erotic DVD gives 5,000 happy instead of 2,500</span></label>
                    <label className="tc-label">Booster cooldown reduction
                      <select className="tc-input" value={boosterCooldownReduction} onChange={e => setBoosterCooldownReduction(Number(e.target.value))}>
                        <option value="0">None</option>
                        <option value="0.1">3* Grocery Store Fast Metabolism (−10%)</option>
                        <option value="0.25">10* Restaurant Professional Metabolism (−25%)</option>
                      </select>
                    </label>
                    </details>}<div className="tc-plan-input-grid">
                      {!company.confirmed&&<label className="tc-label">Company special
                        <select className="tc-input" value={companySpecialGain} onChange={e => setCompanySpecialGain(Number(e.target.value))}>
                          <option value="0">None / not applicable</option>
                          <option value="1000">Sweet Shop 5*+ Gluttony (+1,000 happy / 10 job points; matches an 8* Sweet Shop)</option>
                          <option value="4500">Sweet Shop 10* only Voracious (+4,500 happy / 30 job points)</option>
                        </select>
                      </label>}
                      {suggestedCompanyUses>0&&<button className="tc-secondary" onClick={()=>setCompanySpecialUses(suggestedCompanyUses)}>Model up to {suggestedCompanyUses} company uses · {suggestedCompanyUses*(company.specialCost??0)} job points</button>}
                      <label className="tc-label">Special uses (optional)
                        <input className="tc-input" type="number" min="0" max="100" value={companySpecialUses} onChange={e => setCompanySpecialUses(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
                      </label>
                    </div>
                    <label className="tc-step"><input type="checkbox" checked={ecstasyEnabled} onChange={e => changeJumpPrefs({...guidePrefs,ecstasy:e.target.checked})} /><span>Model optional Ecstasy doubling (manual action; check cooldown and overdose risk)</span></label>
                    <div className="tc-plan-summary">
                      <div><small>Happy required before Ecstasy</small><strong>{happyPlan.happyRequiredBeforeEcstasy.toLocaleString()}</strong></div>
                      <div><small>Projected final happy</small><strong>{happyPlan.projectedHappyAfterEcstasy.toLocaleString()}</strong></div>
                      <div><small>Estimated purchase cost</small><strong>{'$'}{happyPlan.estimatedTotalCost.toLocaleString()}</strong></div>
                      <div><small>{activePreset?.cashBudget?"Cash budget":"Observed wallet ceiling"}</small><strong>{happyPlan.budgetConfigured&&walletBudget!==undefined ? '$' + walletBudget.toLocaleString() : "Unavailable"}</strong></div>
                      <div><small>Budget status</small><strong className={happyPlan.withinBudget ? "tc-budget-ok" : "tc-budget-over"}>{!happyPlan.budgetConfigured ? "Not configured" : happyPlan.withinBudget ? "Within budget" : '$' + happyPlan.budgetShortfall.toLocaleString() + " over"}</strong></div>

                      <div><small>Company special bonus</small><strong>{(companyGain * uses).toLocaleString()}</strong></div>
                      <div><small>Booster cooldown added</small><strong>{happyPlan.boosterCooldownMinutes.toLocaleString()} min</strong></div>
                      <div><small>Conservative booster room now</small><strong>{boosterRoom===undefined?"Unavailable":boosterRoom.toLocaleString()+" min"}</strong></div>
                      <div><small>Next drug opportunity</small><strong>{drugSeconds===undefined?"Unavailable":formatDuration(drugSeconds)}</strong></div>
                      <div><small>Next quarter-hour reset</small><strong>{formatDuration(happyResetSeconds)}</strong></div>
                      <div><small>Plan status</small><strong className={happyPlan.feasible ? "tc-budget-ok" : "tc-budget-over"}>{happyPlan.feasible && energyPrep.priceKnown ? "Verified priced estimate" : "Review room / items / quotes"}</strong></div>
                      <div><small>Existing booster cooldown</small><strong>{snapshot?.cooldowns.booster?formatDuration(remainingCooldownSeconds(snapshot.cooldowns.booster.seconds,cooldownAt,clockNow)):"Unknown"}</strong></div>
                    </div>
                    {happyPlan.lines.map(line => (
                      <div className="tc-happy-line" key={line.itemId}>
                        <span>{line.name}</span>
                        <span>{'Own ' + line.quantityOwnedUsed + ' · Buy ' + line.quantityToBuy}</span>
                        <span>{line.priceKnown ? '$' + line.subtotal.toLocaleString() : "Price needed"}</span>
                      </div>
                    ))}
                    {happyPlan.warnings.map(warning => <p className="tc-muted" key={warning}>{warning}</p>)}
                    {energyPrep.xanaxToBuy > 0 && !energyPrep.priceKnown && <p className="tc-section-warning">Xanax purchase price is unknown. Request a market quote before relying on the total.</p>}
                    {ecstasyEnabled&&<p className="tc-muted">Ecstasy: {ecstasyOwned===undefined?"inventory unknown":ecstasyOwned+" owned"} · {ecstasyKnown?ecstasyCost?"purchase estimate $"+ecstasyCost.toLocaleString():"no purchase needed":"quote needed"}. Confirm drug cooldown, available items and game conditions.</p>}
                    <button className="tc-secondary" onClick={() => void recordJumpResult()}>Record jump result</button></>}
                    {!planReady&&<button className="tc-secondary" disabled={!connected||autoLoading} onClick={()=>{void refresh();void syncAccount();}}>Sync jump supplies</button>}
                    <p className="tc-muted">Sources: <a href="https://wiki.torn.com/wiki/Candy" target="_blank" rel="noreferrer">Candy effects</a> · <a href="https://wiki.torn.com/wiki/Drug" target="_blank" rel="noreferrer">Drug effects</a> · <a href="https://wiki.torn.com/wiki/Sweet_Shop" target="_blank" rel="noreferrer">Sweet Shop specials</a>. Company specials are applied only from confirmed account and catalogue data, or your explicit override. Public market quotes may be cached by Torn for one hour.</p>
                  </div>
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: (checkedCount / STEPS.length * 100) + "%" }} /></div>
              {STEPS.map(([id, label]) => {
                const checked = progress.presetId === selectedPreset && progress.checked.includes(id);
                return <label className="tc-step" key={id}>
                  <input type="checkbox" checked={checked} onChange={e => {
                    const base = progress.presetId === selectedPreset ? progress.checked : [];
                    const next = e.target.checked ? [...base, id] : base.filter(x => x !== id);
                    void persistProgress({ presetId: selectedPreset, checked: next, updatedAt: Date.now() });
                  }} />
                  <span>{label}</span>
                </label>;
              })}
              <div className="tc-create-preset">
                <input className="tc-input" placeholder="New preset name" value={newName} onChange={e => setNewName(e.target.value)} />
                <button className="tc-secondary" onClick={savePreset}>Save preset</button>
              </div>
              <p className="tc-muted">Planning checklist only. Confirm each gameplay action yourself.</p>
              </details>
            </div>
          ) : tab === "inventory" ? (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Choose an inventory category. Sync uses Torn’s 15-minute category cache.</p>
              <label className="tc-label">Torn inventory category
                <select className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)}>
                  {USER_INVENTORY_CATEGORIES.map(category => <option value={category} key={category}>{category}</option>)}
                </select>
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              <button className="tc-primary" onClick={() => void loadHappyInventory()} disabled={!connected || inventoryLoading}>{inventoryLoading ? "Loading jump inventory…" : "Load happy-jump inventory (Candy + Booster + Drug + Special)"}</button>
              <button className="tc-secondary" onClick={() => void loadItemCatalogue()} disabled={itemCatalogueLoading}>{itemCatalogueLoading ? "Loading item IDs…" : itemCatalogue.length ? "Refresh public item catalogue" : "Load public item catalogue"}</button>
              {itemCatalogue.length > 0 && <p className="tc-muted">{itemCatalogue.length.toLocaleString()} item IDs loaded · {itemCatalogueUpdatedAt ? new Date(itemCatalogueUpdatedAt).toLocaleTimeString() : "—"}{itemCatalogueTruncated ? " · catalogue capped at 2,500 rows" : ""}</p>}
              {itemCatalogueRaw !== undefined && itemCatalogue.length === 0 && <details className="tc-raw-data"><summary>Inspect raw public item catalogue</summary><pre>{pretty(itemCatalogueRaw)}</pre></details>}
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCoverage.length > 1 ? inventoryCoverage.join(" + ") : inventoryCategory} · Observed {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {(() => {
                    const meta = inventoryData && typeof inventoryData === "object" ? inventoryData as { pagesFetched?: number; truncated?: boolean; pagination?: { total?: number } } : {};
                    return <p className="tc-muted">{meta.pagesFetched ?? 0} API pages loaded · {meta.pagination?.total ?? summarizeInventory(inventoryData).length} items reported{meta.truncated ? " · result capped; quantities may be incomplete" : ""}</p>;
                  })()}
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => {
                        const known = findVerifiedHappyItem(item.name);
                        const quote = item.id ? marketQuotes[item.id] : undefined;
                        return (
                          <div className="tc-inventory-row" key={item.id ?? item.name + index}>
                            <div><strong>{item.name}</strong><small>{known ? known.baseHappy + " base happy" + (known.energyGain ? " · +" + known.energyGain + " energy" : "") + (known.cooldownMinutes ? " · " + known.cooldownMinutes + "m cooldown" : "") : "No verified happy effect"}</small></div>
                            <span>{item.quantity === undefined ? "Qty unavailable" : "×" + item.quantity.toLocaleString()}</span>
                            {known && item.id && <button className="tc-secondary" onClick={() => void loadMarketQuote(item.id!)} disabled={marketLoadingId === item.id}>{marketLoadingId === item.id ? "…" : quote?.lowestListingPrice ? "$" + quote.lowestListingPrice.toLocaleString() : "Quote"}</button>}
                          </div>
                        );
                      })}
                    </div>
                  ) : <p className="tc-muted">No items reported for this category. Check the response status and cache age.</p>}
                  {happyInventory.length > 0 && (
                    <div className="tc-inventory-list">
                      <strong>Verified happy-jump catalogue</strong>
                      {happyInventory.map(item => (
                        <div className="tc-inventory-row" key={item.itemId}>
                          <div><strong>{item.name}</strong><small>{item.happyGain} happy per item{item.name === "Xanax" ? " · 250 energy" : ""}{item.cooldownMinutes ? " · " + item.cooldownMinutes + "m cooldown" : ""}</small></div>
                          <span>Owned ×{item.ownedQuantity.toLocaleString()}</span>
                          <button className="tc-secondary" onClick={() => void loadMarketQuote(item.itemId)} disabled={marketLoadingId === item.itemId}>{marketLoadingId === item.itemId ? "…" : marketQuotes[item.itemId]?.lowestListingPrice ? "$" + marketQuotes[item.itemId]!.lowestListingPrice!.toLocaleString() : marketQuotes[item.itemId]?.averagePrice ? "Avg $" + marketQuotes[item.itemId]!.averagePrice!.toLocaleString() : "Quote"}</button>
                        </div>
                      ))}
                    </div>
                  )}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          ) : tab === "training" ? (
            <div className="tc-module">
              <div className="tc-items-heading"><strong>Training dashboard</strong><button className="tc-primary" onClick={() => void syncAccount()} disabled={!connected || extraLoading}>{extraLoading ? "Loading…" : "Refresh training data"}</button></div>
              <p className="tc-muted">Read-only snapshots. Training actions remain manual. Battle-stat data requires the appropriate API key permission.</p>
              {(() => {
                const summary = summarizeTraining(selectionData.battlestats, selectionData.gym);
                return <div className="tc-plan-summary">
                  {(["strength", "defense", "speed", "dexterity", "total"] as const).map(key => <div key={key}><small>{key[0].toUpperCase() + key.slice(1)}</small><strong>{summary[key] === undefined ? "Unavailable" : summary[key]!.toLocaleString()}</strong></div>)}
                  <div><small>Current gym</small><strong>{summary.gymName ?? "Unavailable"}</strong></div>
                  <div><small>Gym dots</small><strong>{summary.gymDots ?? "Unavailable"}</strong></div>
                </div>;
              })()}
              {["battlestats", "gym", "jobpoints"].map(key => selectionErrors[key] && <div className="tc-section-warning" key={key}>{key}: {selectionErrors[key]}</div>)}
              <details className="tc-raw-data"><summary>Inspect training API data</summary>{["battlestats", "gym", "jobpoints"].map(key => selectionData[key] !== undefined && <details key={key}><summary>{key}</summary><pre>{pretty(selectionData[key])}</pre></details>)}</details>
              <p className="tc-muted">{trainingHistoryCount} local training snapshots saved.</p><Trend label="Battle stats" points={trainingTrend}/>
              {Object.keys(trainingDelta).length > 0 && <div className="tc-plan-summary">{Object.entries(trainingDelta).map(([key, delta]) => <div key={key}><small>{key} change since previous snapshot</small><strong className={delta >= 0 ? "tc-budget-ok" : "tc-budget-over"}>{delta >= 0 ? "+" : ""}{delta.toLocaleString()}</strong></div>)}</div>}
            </div>
          ) : tab === "finance" ? (
            <div className="tc-module">
              <div className="tc-items-heading"><strong>Financial dashboard</strong><button className="tc-primary" onClick={() => {void refresh();void syncAccount();}} disabled={!connected || extraLoading}>{extraLoading ? "Loading…" : "Refresh finances"}</button></div>
              <p className="tc-muted">Wallet, bank, networth and stock data are read-only. Some selections require Limited access.</p>
              {(() => {
                const summary = summarizeFinance(selectionData.money, selectionData.networth);
                return <div className="tc-plan-summary">
                  <div><small>Wallet</small><strong>{summary.wallet === undefined ? "Unavailable" : "$" + summary.wallet.toLocaleString()}</strong></div>
                  <div><small>City bank</small><strong>{summary.cityBank === undefined && summary.bank === undefined ? "Unavailable" : "$" + (summary.cityBank ?? summary.bank)!.toLocaleString()}</strong></div>
                  {summary.cityBankInvested !== undefined && <div><small>Bank principal</small><strong>{"$"+summary.cityBankInvested.toLocaleString()}</strong></div>}
                  {summary.cityBankProjectedProfit !== undefined && <div><small>Bank maturity profit</small><strong>{"$"+summary.cityBankProjectedProfit.toLocaleString()}</strong></div>}
                  {summary.cityBankTimeLeft !== undefined && <div><small>Bank time left</small><strong>{formatDuration(summary.cityBankTimeLeft)}</strong></div>}
                  {summary.cityBankRate !== undefined && <div><small>Bank rate</small><strong>{summary.cityBankRate+"%"}</strong></div>}
                  <div><small>Vault</small><strong>{summary.vault === undefined ? "Unavailable" : "$" + summary.vault.toLocaleString()}</strong></div>
                  <div><small>Cayman bank</small><strong>{summary.caymanBank === undefined ? "Unavailable" : "$" + summary.caymanBank.toLocaleString()}</strong></div>
                  <div><small>Company balance</small><strong>{summary.company === undefined ? "Unavailable" : "$" + summary.company.toLocaleString()}</strong></div>
                  <div><small>Points</small><strong>{summary.points === undefined ? "Unavailable" : summary.points.toLocaleString()}</strong></div>
                  <div><small>Networth</small><strong>{summary.networthTotal === undefined ? "Unavailable" : "$" + summary.networthTotal.toLocaleString()}</strong></div>
                  {financeNetworthDelta !== undefined && <div><small>Networth change vs previous snapshot</small><strong className={financeNetworthDelta >= 0 ? "tc-budget-ok" : "tc-budget-over"}>{financeNetworthDelta >= 0 ? "+" : ""}${financeNetworthDelta.toLocaleString()}</strong></div>}
                  <div><small>Stock market value</small><strong>{summary.stockMarketValue === undefined ? "Unavailable" : "$" + summary.stockMarketValue.toLocaleString()}</strong></div>
                  {summarizeStockPortfolio(selectionData.stocks, selectionData.stockCatalogue).slice(0,8).map(stock=><div key={stock.id}><small>{stock.name} · {stock.shares.toLocaleString()} shares</small><strong>{stock.marketValue===undefined?"Price unavailable":"$"+stock.marketValue.toLocaleString()}</strong></div>)}
                </div>;
              })()}
              <Trend label="Networth" points={financeTrend}/>{["money", "networth", "stocks", "travel", "travelinventory"].map(key => selectionErrors[key] && <div className="tc-section-warning" key={key}>{key}: {selectionErrors[key]}</div>)}
              <details className="tc-raw-data"><summary>Inspect financial API data & public bank rates</summary>{["money", "networth", "stocks", "travel", "travelinventory", "bankRates", "stockCatalogue"].map(key => selectionData[key] !== undefined && <details key={key}><summary>{key}</summary><pre>{pretty(selectionData[key])}</pre></details>)}</details>
            </div>
          ) : tab === "progress" ? (
            <div className="tc-module">
              <strong>Progress & history</strong>
              <div className="tc-plan-editor">
                <div className="tc-items-heading"><b>SYM benefit-block tracker</b><button className="tc-secondary" onClick={() => void syncAccount()} disabled={!connected || symStockLoading}>{symStockLoading ? "Loading…" : "Refresh SYM holdings"}</button></div>
                {symStockProgress ? (
                  <div className="tc-plan-summary">
                    <div><small>Completed blocks</small><strong>{symStockProgress.blocksOwned}</strong></div>
                    <div><small>Shares owned</small><strong>{symStockProgress.sharesOwned.toLocaleString()}</strong></div>
                    <div><small>Next block increment</small><strong>{symStockProgress.nextBlockShares.toLocaleString()}</strong></div>
                    <div><small>Shares remaining</small><strong>{symStockProgress.sharesRemaining.toLocaleString()}</strong></div>
                    <div><small>Current share price</small><strong>{symStockProgress.currentSharePrice === undefined ? "Unavailable" : "$" + symStockProgress.currentSharePrice.toLocaleString()}</strong></div>
                    <div><small>Estimated next block cost</small><strong>{symStockProgress.estimatedNextBlockCost === undefined ? "Unavailable" : "$" + symStockProgress.estimatedNextBlockCost.toLocaleString()}</strong></div>
                    <div><small>Benefit</small><strong>{symStockProgress.benefitDescription ?? "Unavailable"}</strong></div>
                    <div><small>Payout frequency</small><strong>{symStockProgress.frequencyDays === undefined?"Unavailable":symStockProgress.frequencyDays+" days"}</strong></div>
                  </div>
                ) : <p className="tc-muted">Connect a Limited-access key and refresh SYM holdings to calculate your real share count, next increment and current estimated cost.</p>}
                <details className="tc-advanced"><summary>Optional manual SYM budget goal</summary>
                <p className="tc-muted">Track cash earmarked for the next SYM block. Share requirements and estimated cost above are calculated from the read-only stock APIs; this cash goal is your own manual budget.</p>
                <label className="tc-label">Current amount<input className="tc-input" type="number" min="0" value={symCurrentInput} onChange={e => setSymCurrentInput(e.target.value)} /></label>
                <label className="tc-label">Target amount<input className="tc-input" type="number" min="0" value={symTargetInput} onChange={e => setSymTargetInput(e.target.value)} /></label>
                <div className="tc-progress-track"><div style={{ width: calculateGoalProgress(symGoal.current, symGoal.target).percent + "%" }} /></div>
                <div className="tc-data-heading"><span>{calculateGoalProgress(symGoal.current, symGoal.target).percent}% complete</span><span>{calculateGoalProgress(symGoal.current, symGoal.target).remaining.toLocaleString()} remaining</span></div>
                <button className="tc-primary" onClick={() => void persistSymGoal()}>Save SYM II progress</button></details>
              </div>
              {todayJournal&&<div className="tc-intel-card"><div className="tc-intel-heading"><strong>Automatic training journal</strong><span>Today · TCT</span></div><div className="tc-mini-grid"><div><small>Gym energy logged</small><strong>{knownGymEnergy===undefined?"—":knownGymEnergy.toLocaleString()}</strong></div><div><small>Observed Ecstasy → gym</small><strong>{todayJournal.ecstasyGymSequences}</strong></div></div><p className="tc-muted">Observed sequences are not a confirmed Happy Jump or measured gain. Your log journal is updated automatically; manual result notes remain optional.</p><button className="tc-secondary" onClick={()=>setTab("insights")}>Review activity history</button></div>}
              <div className="tc-items-heading"><strong>Jump history</strong><span>{jumpHistory.length} records</span></div>
              {jumpHistory.length === 0 ? <p className="tc-muted">No jump results recorded yet. Use “Record jump result” in the planner after a session.</p> : jumpHistory.slice(0, 20).map(row => (
                <div className="tc-history-row" key={row.id}>
                  <strong>{row.presetName}</strong>
                  <span>{new Date(row.createdAt).toLocaleString()}</span>
                  <small>{'Energy ' + row.energyBefore.toLocaleString() + ' → ' + (row.energyAfter === undefined ? '—' : row.energyAfter.toLocaleString()) + ' · Happy target ' + row.targetHappy.toLocaleString() + ' · Est. spend $' + row.estimatedSpend.toLocaleString()}</small>
                </div>
              ))}
              <button className="tc-secondary" onClick={() => void clearLocalProgress()}>Clear local history and snapshots</button>
            </div>
          ) : tab === "daily" ? (
            <div className="tc-module"><strong>Daily Command Center</strong><p className="tc-muted">Suggested actions from latest bars and local goals. Gameplay stays manual.</p>
              <div className="tc-plan-summary"><div><small>Energy</small><strong>{snapshot?.bars.energy ? snapshot.bars.energy.current.toLocaleString()+" / "+snapshot.bars.energy.maximum.toLocaleString() : "Unavailable"}</strong></div><div><small>Nerve</small><strong>{snapshot?.bars.nerve ? snapshot.bars.nerve.current.toLocaleString()+" / "+snapshot.bars.nerve.maximum.toLocaleString() : "Unavailable"}</strong></div><div><small>Last refresh</small><strong>{updatedAt ? new Date(updatedAt).toLocaleTimeString() : "Never"}</strong></div></div>
              {actionList(12)}
              <details className="tc-advanced"><summary>Optional manual reminder</summary><label className="tc-label">Name<input className="tc-input" value={dailyReminderName} onChange={e=>setDailyReminderName(e.target.value)}/></label><label className="tc-label">Minutes<input className="tc-input" type="number" min="1" value={dailyReminderMinutes} onChange={e=>setDailyReminderMinutes(e.target.value)}/></label><button className="tc-primary" onClick={()=>void setCooldownReminder(dailyReminderName,Math.max(60,Number(dailyReminderMinutes)||60)*60)}>Set reminder</button></details>
              <p className="tc-muted">Freshness: {updatedAt ? Math.max(0,Math.round((clockNow-updatedAt)/60000))+" min old" : "unknown"}. {settings.backgroundSync?"Background sync on":"Background sync off"}.</p></div>
          ) : tab === "merits" ? (
            <div className="tc-module"><div className="tc-items-heading"><strong>Merit Hunter</strong><button className="tc-secondary" disabled={autoLoading||!connected} onClick={()=>void syncAccount()}>{autoLoading?"Syncing…":"Sync"}</button></div>
              <div className="tc-plan-summary"><div><small>Available merits</small><strong>{String(rec(rec(meritAccountData)?.merits)?.available??"Unavailable")}</strong></div><div><small>Tracked remaining</small><strong>{meritRank.length}</strong></div></div>
              <p className="tc-muted">Ranks verified progress. Pace estimates appear only when the award’s exact requirement and current progress match a historical account counter; the rest use completion order. Past pace is not a prediction. {Object.entries(extraSections).filter(([k,v])=>k.startsWith("honor:")&&v.ok).length}/18 honor categories synced. {Object.entries(extraSections).filter(([k,v])=>k.startsWith("medal:")&&v.ok).length}/7 medal categories synced.</p>
              <label className="tc-label">Sort by<select className="tc-input" value={meritSort} onChange={e=>setMeritSort(e.target.value as "pace"|"completion")}><option value="pace">Observed pace, then completion</option><option value="completion">Completion</option></select></label>
              <label className="tc-label">Filter category<select className="tc-input" value={honorCategory} onChange={e=>setHonorCategory(e.target.value)}><option value="">All categories</option>{[...new Set(honorRows.map(h=>h.category).filter((x):x is string=>!!x))].map(c=><option key={c}>{c}</option>)}</select></label>
              {meritRank.filter(h=>!honorCategory||h.category===honorCategory).slice(0,60).map(h=><div className="tc-history-row" key={(h.kind??"honor")+":"+h.id}><strong>{h.name} <span className="tc-percent">{h.percent}%</span></strong><div className="tc-progress-track"><div style={{width:h.percent+"%"}}/></div><small>{h.progressLabel} · {h.remaining.toLocaleString()} left · {h.category}</small><small>{h.effort}</small>{h.estimatedDays!==undefined&&<small className="tc-positive">At observed pace: ~{h.estimatedDays<1?"<1":h.estimatedDays.toFixed(1)}d ({h.paceInterval?.toFixed(0)}d sample)</small>}</div>)}
              {!meritRank.length&&<p className="tc-muted">{autoLoading?"Syncing honor and medal progress…":"No verified progress yet. Untracked honors and medals are not ranked."}</p>}
              <details className="tc-advanced"><summary>Honors without API progress</summary>{honorRows.filter(h=>!h.unlocked&&h.remaining===undefined&&(!honorCategory||h.category===honorCategory)).slice(0,100).map(h=><div key={(h.kind??"honor")+":"+h.id} className="tc-history-row"><strong>{h.name}</strong><small>{h.description??"Progress not supplied"}</small></div>)}</details>
              <details className="tc-advanced"><summary>Optional manual honor notes</summary>
              <div className="tc-plan-editor"><input className="tc-input" value={meritName} onChange={e=>setMeritName(e.target.value)} placeholder="Honor name"/><input className="tc-input" value={meritRequirement} onChange={e=>setMeritRequirement(e.target.value)} placeholder="Requirement"/><input className="tc-input" type="number" min="1" value={meritRemaining} onChange={e=>setMeritRemaining(e.target.value)}/><input className="tc-input" type="number" min="0" value={meritEffort} onChange={e=>setMeritEffort(e.target.value)}/><button className="tc-primary" onClick={()=>{if(!meritName.trim())return;setMeritCandidates(v=>{const next=[...v,{id:crypto.randomUUID(),name:meritName.trim(),requirement:meritRequirement,remaining:Number(meritRemaining),effortMinutes:Number(meritEffort),status:"user-entered" as const,unlocked:false}];void chrome.storage.local.set({meritCandidates:next});return next;});setMeritName("");}}>Add honor</button></div>
              {rankMeritCandidates(meritCandidates).map(m=><div className="tc-history-row" key={m.id}><strong>{m.name}</strong><small>{m.requirement} · {m.remaining} remaining · ~{m.effortMinutes} min · {m.confidence} confidence</small></div>)}</details></div>
          ) : tab === "advisor" ? (
            <div className="tc-module"><div className="tc-items-heading"><strong>Money Advisor</strong><button className="tc-secondary" disabled={!connected||autoLoading} onClick={()=>{void refresh();void syncAccount();}}>{autoLoading?"Syncing…":"Sync"}</button></div>
              <p className="tc-muted">Account-backed opportunities. Gross values are not guaranteed sale proceeds or net profit.</p>
              {advice.slice(0,2).map(a=><div className="tc-advice" key={a.id}><div className="tc-items-heading"><strong>{a.title}</strong>{a.value!==undefined&&<b>${a.value.toLocaleString()}<small className="tc-value-label">{a.valueLabel}</small></b>}</div><small>{a.detail}</small><p className="tc-muted">{a.note}</p><a href={a.url} target="_blank" rel="noreferrer">Review in Torn ↗</a></div>)}
              <PortfolioIntelligencePanel core={sections??{}} extra={extraSections} now={clockNow}/>
              {advice.length>2&&<details className="tc-advanced"><summary>More bank, stock, travel &amp; shop scenarios · {advice.length-2}</summary>{advice.slice(2).map(a=><div className="tc-advice" key={a.id}><div className="tc-items-heading"><strong>{a.title}</strong>{a.value!==undefined&&<b>${a.value.toLocaleString()}<small className="tc-value-label">{a.valueLabel}</small></b>}</div><small>{a.detail}</small><p className="tc-muted">{a.note}</p><a href={a.url} target="_blank" rel="noreferrer">Review in Torn ↗</a></div>)}</details>}
              {!advice.length&&<p className="tc-muted">{autoLoading?"Loading financial data…":"No verified opportunities available with current data."}</p>}
              <details className="tc-advanced"><summary>Optional scenario calculator</summary>
              <div className="tc-plan-editor"><b>Live item-market spread</b><input className="tc-input" type="number" min="1" value={advisorItemId} onChange={e=>setAdvisorItemId(e.target.value)} placeholder="Torn item ID"/><input className="tc-input" type="number" min="0" value={advisorBuyCost} onChange={e=>setAdvisorBuyCost(e.target.value)} placeholder="Your buy cost per item"/><input className="tc-input" type="number" min="1" value={advisorQuantity} onChange={e=>setAdvisorQuantity(e.target.value)} placeholder="Quantity"/><input className="tc-input" type="number" min="0" value={advisorFees} onChange={e=>setAdvisorFees(e.target.value)} placeholder="Total fees"/><input className="tc-input" type="number" min="0" value={advisorHours} onChange={e=>setAdvisorHours(e.target.value)} placeholder="Hours committed"/><button className="tc-primary" onClick={()=>void quoteAndAddTradingOpportunity()} disabled={!connected||marketLoadingId!==undefined}>{marketLoadingId!==undefined?"Quoting…":"Fetch market quote & compare"}</button></div>
              <div className="tc-plan-summary"><div><small>Travel status</small><strong>{typeof travel?.destination==="string"?travel.destination:"Unknown"}</strong></div><div><small>Travel inventory</small><strong>{selectionData.travelinventory===undefined?"Not synced":"Synced · inspect details"}</strong></div><div><small>Stock holdings</small><strong>{selectionData.stocks===undefined?"Not synced":"Synced · inspect details"}</strong></div></div>
              <div className="tc-plan-editor"><input className="tc-input" value={moneyName} onChange={e=>setMoneyName(e.target.value)} placeholder="Opportunity"/><select className="tc-input" value={moneyKind} onChange={e=>setMoneyKind(e.target.value as OpportunityKind)}><option value="bank">Bank</option><option value="stock">Stocks</option><option value="travel">Travel</option><option value="trading">Item trading</option></select><select className="tc-input" value={moneyRisk} onChange={e=>setMoneyRisk(e.target.value as "low"|"medium"|"high")}><option value="low">Low risk</option><option value="medium">Medium risk</option><option value="high">High risk</option></select><input className="tc-input" type="number" min="0" value={moneyPrincipal} onChange={e=>setMoneyPrincipal(e.target.value)} placeholder="Capital"/><input className="tc-input" type="number" min="0" value={moneyReturn} onChange={e=>setMoneyReturn(e.target.value)} placeholder="Gross return"/><input className="tc-input" type="number" min="0" value={moneyFees} onChange={e=>setMoneyFees(e.target.value)} placeholder="Fees"/><input className="tc-input" type="number" min="0" value={moneyHours} onChange={e=>setMoneyHours(e.target.value)} placeholder="Hours"/><button className="tc-primary" onClick={()=>{if(!moneyName.trim())return;setMoneyOpportunities(v=>{const next=[...v,{id:crypto.randomUUID(),name:moneyName.trim(),kind:moneyKind,principal:Number(moneyPrincipal),grossReturn:Number(moneyReturn),fees:Number(moneyFees),hours:Number(moneyHours),risk:moneyRisk,updatedAt:Date.now(),source:"manual" as const}];void chrome.storage.local.set({moneyOpportunities:next});return next;});setMoneyName("");}}>Compare</button></div>
              {compareMoneyOpportunities(moneyOpportunities,clockNow).map(o=><div className="tc-history-row" key={o.id}><strong>{o.name} · {o.kind}</strong><small>Net: {"$"+o.netProfit.toLocaleString()} · ROI {o.roiPercent.toFixed(2)}% · {"$"+o.profitPerHour.toFixed(2)}/hour · {o.freshness} · {o.uncertainty} uncertainty</small></div>)}</details></div>
          ) : null}
          {error && <div className="tc-error" role="alert">{error}</div>}
          {reminderMessage && <p className="tc-muted">{reminderMessage}</p>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}

