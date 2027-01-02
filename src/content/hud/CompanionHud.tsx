import {accountLease,setAccountLease} from "../../shared/account-lease";
import {DEFAULT_PRESETS,normalizeManualPlans,type ManualPlans,type Preset,type JumpProgress} from "../../api/manual-plans";
import {CrimeProgressPanel,TrainingPathPanel} from "./ProgressPath";
import {MarketHistory} from "./MarketHistory";
import {TradeReviewPanel} from "./TradeReview";
import {RecapPanel} from "./RecapPanel";
import type {TrainingSnapshot,FinanceSnapshot} from "../../shared/history-client";
import {DEFAULT_PROFILE,normalizeProfile,toggleKeep,MAX_KEEP,FOCUS_LABELS,type GoalProfile} from "../../api/goal-profile";
import {FocusPicker,GoalSettings,GoalProgressCards,TrainingDirectionCard,SpendingCard,PersonalWatchlist} from "./GoalPanel";
import {capitalPlan,stockBudget} from "../../api/capital-plan";
import {MeritAllocation} from "./MeritAllocation";
import {RacingFactionPanel} from "./RacingPanel";
import {CrimeStatistics} from "./CrimeStatistics";
import {CrimeEvidencePanel} from "./CrimeEvidence";
import {useCompanionTheme} from "../native-theme";
import {redactedDiagnostics} from "../../api/diagnostics";
import {Mark,NavIcon,CommandSearch} from "./Design";
import {QuickNavigation} from "./QuickNavigation";
import { ContextualCompanion } from "../ContextualCompanion";
import {NativeDiagnostics} from "./NativeDiagnostics";
import type {NativeDiagnostic} from "../../api/native-health";
import type { ContextView } from "../../api/page-context";
import {ResourceRegister,JumpNext,CompactAction,CompactLinks,ReminderRows,InventoryTable,GameIcon} from "./Glance";
import { ActionCard, ActionQueue, nearAlerts } from "./ActionHome";
import { deriveActionQueue, primaryAction, syncMode } from "../../api/action-queue";
import { ownedInventoryValues,reservedInventoryIds } from "../../api/portfolio-intelligence";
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
import { clearLocalRecords, getSymGoal, listFinanceSnapshots, listJumpHistory, listTrainingSnapshots, saveJumpHistory, saveSymGoal, listQuoteHistory, listSkillHistory, listActivityHistory, listCrimeHistory,listCrimeEvidence,listCrimeStats, type CrimeObservation, migrateLegacyHistory, type ActivityObservation, type QuoteObservation, type SkillObservation, type JumpHistoryRecord, type SymGoalRecord } from "../../shared/history-client";

import { body, HAPPY_CATEGORIES, rec, num, staleObservations, type Sections } from "../../api/account-sync";
import { DEFAULT_SETTINGS, INLINE_MODULES, INLINE_LABELS, inlinePreset, type CompanionSettings, type CompanionTheme } from "../../api/account-settings";
import { companyModifiers, detailedHonors, detailedMedals, rankTrackedHonors, moneyAdvice } from "../../api/recommendations";
import { PlannerPanel, HealthPanel, AlertPanel, MarketWatch, type Health } from "./PlannerPanel";
import { InsightsPanel, PortfolioIntelligencePanel, personalGymBaseline } from "./InsightsPanel";
import { utcDay, type ActivityDay } from "../../api/activity";
import { derivePlannerTasks, fresh, stockBenefits } from "../../api/life-planner";
import type { ReminderRecord } from "../../api/reminders";
import { secondsUntilBarFull } from "../../api/intelligence";
import {retrySummary} from "../../api/sync-snapshot";
import {failureFrom,FAILURE_LABELS,type ReadResult,type FailureKind} from "../../api/request-governor";
type ApiSection = ReadResult;
type ApiReply = {
  ok: boolean;
  connected?: boolean;
  error?: string;
  updatedAt?: number;
  data?: { basic: ApiSection; bars: ApiSection; cooldowns: ApiSection } & Sections;
  settings?: CompanionSettings; profile?:GoalProfile; stale?: boolean;lease?:string;legacyManualAvailable?:boolean;
  health?:Health;reminders?:Record<string,ReminderRecord>;jumpRun?:JumpRun;
  category?: string;
  snapshot?:{core:Sections;extras:Sections;updatedAt?:number};
};
const STEPS = [
  ["prep", "Check energy, cooldowns and available items"],
  ["stack", "Finish energy preparation"],
  ["happiness", "Complete your chosen happiness preparation"],
  ["drug", "Review drug cooldown and your own risk checklist"],
  ["train", "Train manually at the gym"],
  ["finish", "Record results and review expenditure"]
] as const;

function send<T extends ApiReply>(message: object): Promise<T> {
  return chrome.runtime.sendMessage({...message,lease:accountLease()}) as Promise<T>;
}

function pretty(value: unknown) {
  return JSON.stringify(value,(k,v)=>/key|token|auth|secret|password/i.test(k)?"[redacted]":typeof v==="string"?v.replace(/([?&](?:key|api_key|apikey)=)[^&#\s]*/gi,"$1[redacted]"):v,2)??"Unavailable";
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

  const [diagnosticReport,setDiagnosticReport]=useState("");
  const [nativeDiagnostic,setNativeDiagnostic]=useState<NativeDiagnostic>();
  const [health,setHealth]=useState<Health>();
  const statusLock=useRef(false),statusAgain=useRef(false),historyAt=useRef(0),statusSeen=useRef(false);

  const [reminders,setReminders]=useState<Record<string,ReminderRecord>>({});
  const [quoteHistory,setQuoteHistory]=useState<QuoteObservation[]>([]);
  const [skillHistory,setSkillHistory]=useState<SkillObservation[]>([]);
  const [crimeStatsHistory,setCrimeStatsHistory]=useState<import("../../api/crime-stats").CrimeStatObservation[]>([]);
  const [crimeEvidenceHistory,setCrimeEvidenceHistory]=useState<import("../../shared/history-client").CrimeEvidenceObservation[]>([]);
  const [crimeHistory,setCrimeHistory]=useState<CrimeObservation[]>([]);
  const [activityHistory,setActivityHistory]=useState<ActivityObservation[]>([]);
  const [trainingRecords,setTrainingRecords]=useState<TrainingSnapshot[]>([]),[financeRecords,setFinanceRecords]=useState<FinanceSnapshot[]>([]);
  const [migrationMessage,setMigrationMessage]=useState("");
  const [settings,setSettings]=useState<CompanionSettings>(DEFAULT_SETTINGS);
  const settingsRevision=useRef(0),pendingSettings=useRef(0),autoSyncRef=useRef(settings.autoSync);autoSyncRef.current=settings.autoSync;
  const displayTheme=useCompanionTheme(settings.theme??"dark",workspace);
  const [profile,setProfile]=useState<GoalProfile>(DEFAULT_PROFILE);
  const [profileReady,setProfileReady]=useState(false),[profileBusy,setProfileBusy]=useState(false);
  const [profileMessage,setProfileMessage]=useState("");
  const [legacyManualAvailable,setLegacyManualAvailable]=useState(false);
  const profileLock=useRef(false);
  const acceptProfile=(p:GoalProfile|undefined)=>{if(p){setProfile(old=>p.revision>=old.revision?normalizeProfile(p):old);setProfileReady(true);}};
  function acceptConnection(r:ApiReply){
    if(!r.ok)return false;
    if(r.legacyManualAvailable!==undefined)setLegacyManualAvailable(r.legacyManualAvailable);
    if(r.connected===false){resetAccountView();return false;}
    if(r.lease){
      const old=accountLease();if(old&&old!==r.lease){resetAccountView();setAccountLease(r.lease);connectedRef.current=true;setConnected(true);acceptProfile(r.profile);return false;}
      setAccountLease(r.lease);
    }
    return true;
  }

  const [rememberKey,setRememberKey]=useState(false);
  const [extraSections,setExtraSections]=useState<Sections>({});
  const [happyData,setHappyData]=useState<unknown>();
  const [autoLoading,setAutoLoading]=useState(false);
  const [prefsReady,setPrefsReady]=useState(false);
  const [legacyJumpPrefs,setLegacyJumpPrefs]=useState<JumpPreferences>();
  const refreshLock=useRef(false);
  const extraLock=useRef(false);
  const quoteLock=useRef(false);
  const connectedRef=useRef(false);
  const epoch=useRef(0);
  const [apiKey, setApiKey] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [coreFault,setCoreFault]=useState("");
  const [extraFault,setExtraFault]=useState("");
  const syncFault=[coreFault,extraFault].filter(Boolean).join(" · ");
  const [reminderMessage, setReminderMessage] = useState("");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>();
  const [sections, setSections] = useState<ApiReply["data"]>();
  const [updatedAt, setUpdatedAt] = useState<number>();
  const [clockNow, setClockNow] = useState(Date.now());
  type View="home"|"jump"|"inventory"|"training"|"finance"|"progress"|"daily"|"merits"|"advisor"|"planner"|"insights"|"settings";
  const [tab, setTab] = useState<View>("home");
  const [activityView,setActivityView]=useState("Crimes");
  const [inventorySort,setInventorySort]=useState<"name"|"quantity"|"value">("name"),[inventoryDesc,setInventoryDesc]=useState(false);
  const [inventorySearch,setInventorySearch]=useState(""),[inventoryFilter,setInventoryFilter]=useState("all"),[inventoryLimit,setInventoryLimit]=useState(30);
  const [meritSearch,setMeritSearch]=useState(""),[meritFilter,setMeritFilter]=useState("top"),[meritLimit,setMeritLimit]=useState(5);
  const [dock,setDock]=useState<"left"|"right">("right");
  useEffect(()=>{void chrome.storage.local.get("hudDock").then(r=>setDock(r.hudDock==="left"?"left":"right"));},[]);
  const groups:{label:string;views:{id:View;label:string}[]}[]=[
    {label:"Home",views:[{id:"home",label:"Home"}]},
    {label:"Training",views:[{id:"jump",label:"Happy Jump"},{id:"training",label:"Training & journal"}]},
    {label:"Money",views:[{id:"finance",label:"Money & stocks"},{id:"inventory",label:"Owned inventory"},{id:"advisor",label:"Advanced scenarios"}]},
    {label:"Merits & progress",views:[{id:"merits",label:"Merit Hunter"},{id:"progress",label:"Progress"}]},
    {label:"Activities",views:[{id:"planner",label:"Education, crimes & missions"}]},
    {label:"Inbox",views:[{id:"daily",label:"Notifications"}]},
    {label:"Settings",views:[{id:"settings",label:"Settings"}]}
  ];
  const group=groups.find(g=>g.views.some(v=>v.id===tab))??groups[0];
  const go=(v:View)=>{if(!workspace&&!["home","jump","daily","settings"].includes(v)){void send({type:"COMPANION_OPEN_WORKSPACE",view:v});return;}setTab(v);};
  useEffect(()=>{if(!workspace)return;const v=new URLSearchParams(location.search).get("view") as View;if(groups.some(g=>g.views.some(x=>x.id===v)))setTab(v);},[]);
  const previousTab=useRef(tab),scrollByTab=useRef(new Map<View,number>());
  useEffect(()=>{const el=panelRef.current;if(!el)return;el.scrollTo({top:scrollByTab.current.get(tab)??0});if(previousTab.current!==tab)el.focus({preventScroll:true});previousTab.current=tab;const save=()=>scrollByTab.current.set(tab,el.scrollTop);el.addEventListener("scroll",save,{passive:true});return()=>el.removeEventListener("scroll",save);},[tab]);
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
  const [meritSort,setMeritSort]=useState<"completion"|"pace"|"effort">("effort");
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
    void refreshStatus(true);
    chrome.storage.local.get("happyPreferences").then(result=>{if(result.happyPreferences)setLegacyJumpPrefs(jumpPreferences(result.happyPreferences));});
  }, []);

  const manualKey=JSON.stringify(profile.manual??null);
  useEffect(()=>{
    const manual=normalizeManualPlans(profile.manual);
    setPresets(manual.presets);setMeritCandidates(manual.merits);setMoneyOpportunities(manual.money);
    setProgress(manual.progress??{presetId:manual.presets[0].id,checked:[],updatedAt:Date.now()});
    setSelectedPreset(old=>manual.progress?.presetId??(manual.presets.some(p=>p.id===old)?old:manual.presets[0].id));
  },[manualKey]);
  async function saveManual(patch:Partial<ManualPlans>){
    const e=epoch.current;const next=normalizeManualPlans({...normalizeManualPlans(profile.manual),...patch});
    const ok=await saveProfile({...profile,manual:next});
    if(!ok&&epoch.current===e)setError("Manual plan not saved. Reconnect or review another tab's changes and retry.");
    return ok&&epoch.current===e;
  }
  async function adoptLegacyManual(){
    if(!profileReady||profileBusy||!legacyManualAvailable||profile.manual||!window.confirm("Adopt older shared manual plans, checklist, merit notes and money scenarios into this verified account? Only do this if they belong to this account."))return;
    const e=epoch.current;setProfileBusy(true);
    try{const r=await send({type:"COMPANION_PROFILE",action:"adoptManual",expectedRevision:profile.revision});if(e!==epoch.current)return;if(r.ok&&acceptConnection(r)){acceptProfile(r.profile);setLegacyManualAvailable(false);}else setProfileMessage(r.error??"Could not adopt old plans.");}
    catch{if(e===epoch.current)setProfileMessage("Legacy plan migration unavailable. Try again.");}
    finally{setProfileBusy(false);}
  }

  async function refreshHistory(){
    const current=epoch.current;
    const [j,g,t,f,q,k,a,c,ce,cs]=await Promise.allSettled([listJumpHistory(),getSymGoal(),listTrainingSnapshots(),listFinanceSnapshots(),listQuoteHistory(),listSkillHistory(),listActivityHistory(),listCrimeHistory(),listCrimeEvidence(),listCrimeStats()]);
    if(current!==epoch.current)return;
    if(j.status==="fulfilled")setJumpHistory(j.value);
    if(g.status==="fulfilled"&&g.value){setSymGoalState(g.value);setSymCurrentInput(String(g.value.current));setSymTargetInput(String(g.value.target));}
    if(t.status==="fulfilled"){
      setTrainingRecords(t.value);setTrainingHistoryCount(t.value.length);
      setTrainingTrend(t.value.map(r=>({at:r.capturedAt,value:Object.values(r.stats).reduce((a,b)=>a+b,0)})));
      setTrainingDelta(t.value.length>=2?calculateStatDelta(t.value[1].stats,t.value[0].stats):{});
    }
    if(f.status==="fulfilled"){
      setFinanceRecords(f.value);const rows=f.value.flatMap(r=>{const value=summarizeFinance(undefined,r.networth).networthTotal;return value===undefined?[]:[{at:r.capturedAt,value}];});
      setFinanceTrend(rows);setFinanceNetworthDelta(rows.length>=2?rows[0].value-rows[1].value:undefined);
    }
    if(q.status==="fulfilled")setQuoteHistory(q.value);
    if(k.status==="fulfilled")setSkillHistory(k.value);
    if(a.status==="fulfilled")setActivityHistory(a.value);
    if(c.status==="fulfilled")setCrimeHistory(c.value);if(ce.status==="fulfilled")setCrimeEvidenceHistory(ce.value);if(cs.status==="fulfilled")setCrimeStatsHistory(cs.value);
  }
  async function refreshStatus(active=false){
    if(statusLock.current){statusAgain.current=true;return;}
    statusLock.current=true;
    const e=epoch.current,settingsAt=settingsRevision.current;
    try{
      const r=await send({type:"COMPANION_SNAPSHOT",active:active&&document.visibilityState==="visible"&&document.hasFocus()});
      if(e!==epoch.current)return;
      if(!r.ok)return;
      const first=!statusSeen.current;statusSeen.current=true;
      if(r.connected===false){const wasConnected=connectedRef.current;if(wasConnected)resetAccountView();if(workspace&&(first||wasConnected))setTab("settings");return;}
      const accepted=acceptConnection(r);
      if(!accepted&&r.lease!==accountLease())return;
      if(r.settings&&settingsAt===settingsRevision.current&&pendingSettings.current===0)setSettings(r.settings);
      if(r.connected===true){setConnected(true);connectedRef.current=true;}
      acceptProfile(r.profile);if(r.health)setHealth(r.health);if(r.reminders)setReminders(r.reminders);setJumpRun(r.jumpRun);
      if(r.snapshot){
       const c=r.snapshot.core as ApiReply["data"];
       if(c&&Object.keys(c).length){setSections(c);setUpdatedAt(r.snapshot.updatedAt);setSnapshot(buildDashboardSnapshot(body(c.basic),body(c.bars),body(c.cooldowns),r.snapshot.updatedAt));setSelectionData(old=>({...old,money:body(c.money),travel:body(c.travel)}));setCoreFault("");}
       const next=r.snapshot.extras;if(next){applyExtras(next);setExtraFault("");}
       // Only retrieve private historical lists occasionally, not per data signal.
       if(r.profile&&Date.now()-historyAt.current>=5*60_000){historyAt.current=Date.now();void refreshHistory();}
      }
    }catch{/* next cache status check; keep usable observations */}finally{statusLock.current=false;if(statusAgain.current){statusAgain.current=false;void refreshStatus();}}
  }
  async function alertAction(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number){
    const e=epoch.current,r=await send({type:"COMPANION_ALERT_ACTION",id,action,minutes});if(e!==epoch.current)return;if(r.ok&&r.reminders)setReminders(r.reminders);else if(!r.ok)setError(r.error??"Could not update reminder.");
  }
  async function migrateHistory(){
    if(!connected||!window.confirm("Import old history from this surface into your currently connected Torn account? Unrecognized records will be left intact."))return;
    try{const r=await migrateLegacyHistory();setMigrationMessage(r.imported+" records imported. "+(r.skipped?r.skipped+" unrecognized records remain in the old store.":"Old store cleared."));await refreshHistory();}
    catch{setMigrationMessage("Could not complete import. Old records were retained.");}
  }
  // Foreground presence and cache subscription only. The worker owns every
  // automatic refresh, including after navigation and multi-tab focus changes.
  useEffect(()=>{
    const read=()=>{if(document.visibilityState==="visible")void refreshStatus(true);};
    const timer=window.setInterval(read,25_000);
    window.addEventListener("focus",read);document.addEventListener("visibilitychange",read);
    return()=>{clearInterval(timer);window.removeEventListener("focus",read);document.removeEventListener("visibilitychange",read);};
  },[]);
  useEffect(()=>{const listener=(changes:Record<string,chrome.storage.StorageChange>,area:string)=>{if(area==="local"&&changes["tc:settings"]&&pendingSettings.current===0){settingsRevision.current++;setSettings(changes["tc:settings"].newValue??DEFAULT_SETTINGS);}
    if(area==="local"&&(changes["tc:profile-revision"]||changes["tc:snapshot-revision"]))void refreshStatus();
    if(area==="local"&&changes.hudDock)setDock(changes.hudDock.newValue==="left"?"left":"right");

    if(area==="local"&&changes["tc:connection-state"]){const state=changes["tc:connection-state"].newValue;
      if(state?.connected===false)resetAccountView();
      else if(state?.connected===true){setConnected(true);connectedRef.current=true;void refreshStatus();}
    }};chrome.storage.onChanged.addListener(listener);return()=>chrome.storage.onChanged.removeListener(listener);},[]);
  useEffect(()=>{const timer=window.setInterval(()=>{if(document.visibilityState==="visible")setClockNow(Date.now());},1000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{const p=jumpPreferences(profile.jump);setGuidePrefs(p);setHappyTarget(p.target);setHappyMultiplier(p.multiplier);setEcstasyEnabled(p.ecstasy);setPrefsReady(profileReady);},[profile.jump,profileReady]);
  function changeJumpPrefs(next:JumpPreferences){
    const pref=jumpPreferences(next);if(!profileReady||profileBusy||JSON.stringify(pref)===JSON.stringify(guidePrefs))return;
    void saveProfile({...profile,jump:pref});
  }
  async function changeSettings(next:CompanionSettings){
    const revision=++settingsRevision.current;pendingSettings.current++;autoSyncRef.current=next.autoSync;setSettings(next);
    try{const r=await send({type:"COMPANION_SETTINGS",settings:next});if(revision===settingsRevision.current&&r.settings)setSettings(r.settings);if(!r.ok)setError("Preferences could not be saved; check sync settings.");}catch{setError("Preferences could not be saved; retry.");}finally{pendingSettings.current--;if(pendingSettings.current===0)void refreshStatus();}
  }
  async function saveProfile(next:GoalProfile):Promise<boolean>{
    if(profileLock.current||!connectedRef.current||!profileReady||!accountLease())return false;
    profileLock.current=true;setProfileBusy(true);setProfileMessage("");const e=epoch.current;
    try{
      const r=await send({type:"COMPANION_PROFILE",action:"save",profile:next,expectedRevision:next.revision});
      if(e!==epoch.current)return false;
      if(r.ok&&!acceptConnection(r))return false;acceptProfile(r.profile);
      if(!r.ok){setProfileMessage(r.error??"Preferences could not be saved.");return false;}
      if(next.watch.some(w=>!profile.watch.some(old=>old.id===w.id))&&settings.autoSync)void syncAccount(true);
      return true;
    }catch{if(e===epoch.current)setProfileMessage("Preference update unavailable. Retry when connected.");return false;}
    finally{profileLock.current=false;setProfileBusy(false);}
  }
  function resetAccountView(){setDiagnosticReport("");
    epoch.current++; setAccountLease(undefined); connectedRef.current=false; setConnected(false);setSnapshot(undefined);setSections(undefined);setUpdatedAt(undefined);setCoreFault("");setExtraFault("");
    setProfile(DEFAULT_PROFILE);setPresets(DEFAULT_PRESETS);setSelectedPreset("standard");setProgress({presetId:"standard",checked:[],updatedAt:Date.now()});setMoneyOpportunities([]);setMeritCandidates([]);setNewName("");setMoneyName("");setMeritName("");setMeritRequirement("");setProfileReady(false);setPrefsReady(false);setGuidePrefs(jumpPreferences(undefined));setProfileMessage("");setJumpRun(undefined);setExtraSections({});setSelectionData({});setSelectionErrors({});setInventoryData(undefined);setHappyData(undefined);
    setInventoryCoverage([]);setHealth(undefined);historyAt.current=0;setReminders({});setQuoteHistory([]);setSkillHistory([]);setCrimeHistory([]);setCrimeEvidenceHistory([]);setCrimeStatsHistory([]);setActivityHistory([]);setTrainingRecords([]);setFinanceRecords([]);setJumpHistory([]);setTrainingTrend([]);setTrainingHistoryCount(0);setTrainingDelta({});setFinanceTrend([]);setFinanceNetworthDelta(undefined);setMarketQuotes({});setHonorRows([]);setHonorUpdatedAt(undefined);setMeritAccountData(undefined);setMeritCatalogueData(undefined);setItemCatalogue([]);setItemCatalogueRaw(undefined);setSymStockProgress(undefined);
    setSymGoalState({id:"sym-ii-benefit",label:"SYM II benefit",current:0,target:300000000,updatedAt:Date.now(),notes:"Manually tracked goal; confirm the exact in-game requirement."});setSymCurrentInput("0");setSymTargetInput("300000000");
  }
  function applyExtras(next:Sections){
    setExtraSections(next);
      const selections=Object.fromEntries(Object.entries(next).filter(([k,v])=>v.ok&&!k.includes(":")).map(([k,v])=>[k,body(v)]));
      setSelectionData(old=>({...Object.fromEntries(Object.entries(old).filter(([k])=>!(k in next))),...selections}));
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
  }
  async function syncAccount(automatic=false){
    if(extraLock.current)return;
    extraLock.current=true;setAutoLoading(true);const e=epoch.current;
    try{
      const r=await send({type:"COMPANION_ACCOUNT_SYNC",automatic});
      if(epoch.current!==e)return;
      if(r.connected===false){resetAccountView();return;}
      if(!r.ok||!r.data){if(r.error==="Automatic sync is paused.")return;setExtraFault(r.error??"Optional account sync unavailable; retained previous observations.");setExtraSections(old=>staleObservations(old));return;}
      if(!acceptConnection(r))return;acceptProfile(r.profile);const next=r.data as Sections;setExtraSections(next);setExtraFault("");
      applyExtras(next);
      await refreshHistory();void refreshStatus();
    }catch {if(epoch.current===e){setExtraFault("Optional account response unavailable. Previous observations retained; retry or reload Torn.");setExtraSections(old=>staleObservations(old));}}
    finally{extraLock.current=false;setAutoLoading(false);}
  }

  async function persistProgress(next: JumpProgress) {
    if(await saveManual({progress:next}))setProgress(next);
  }

  function updatePreset(patch: Partial<Preset>) {
    if (!activePreset) return;
    setPresets(current => current.map(p => p.id === activePreset.id ? { ...p, ...patch } : p));
  }

  async function savePresetEdits(next = presets) {
    await saveManual({presets:next});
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
    acceptConnection(result);acceptProfile(result.profile);connectedRef.current=true;setConnected(true);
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
        if (result.connected === false) {resetAccountView();return;}
        if(result.error==="Automatic sync is paused.")return;setCoreFault(result.error??"Account refresh unavailable; previous observations retained.");setSections(old=>old?staleObservations(old):old);return;
      }

      if(!acceptConnection(result))return;acceptProfile(result.profile);setSections(result.data);setCoreFault("");
      setSelectionData(old=>({...old,money:body(result.data?.money),travel:body(result.data?.travel)}));
      const basic=body(result.data.basic),bars=body(result.data.bars),cooldowns=body(result.data.cooldowns);
      setUpdatedAt(result.updatedAt);
      setSnapshot(buildDashboardSnapshot(basic, bars, cooldowns, result.updatedAt));
      setConnected(true);
    } catch {
      if(epoch.current===e){setCoreFault("Extension worker unavailable. Last observed values retained; retry or reload Torn.");setSections(old=>old?staleObservations(old):old);}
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
      if(result.updatedAt!==undefined)setExtraSections(old=>({...old,["inventory:"+inventoryCategory]:{ok:true,data:result.data,updatedAt:result.updatedAt!,stale:!!result.stale}}));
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
    setMarketLoadingId(itemId); setError("");const e=epoch.current;
    try {
      const result = await send<ApiReply & {data?:MarketPriceSummary}>({type:"COMPANION_MARKET_PRICE",itemId});
      if(e!==epoch.current)return;
      if (!result.ok || !result.data?.lowestListingPrice || !result.data.lowestListingQuantity) throw new Error(result.error ?? "No current executable listing-depth proxy was returned.");
      const quoteAt=(result.data.cacheTimestamp??0)*1000;
      if(!quoteAt||quoteAt>Date.now()+5000||Date.now()-quoteAt>75*60_000)throw new Error("Listing observation is stale or missing its server timestamp; review a fresh quote.");
      if(!Number.isSafeInteger(quantity)||quantity>result.data.lowestListingQuantity)throw new Error("Quantity exceeds observed lowest-price listing depth; resale demand is unknown.");
      const opportunity: MoneyOpportunity = { id:crypto.randomUUID(),name:"Item #"+itemId+" market spread",kind:"trading",principal:buyCost*quantity,grossReturn:(result.data.lowestListingPrice-buyCost)*quantity,fees:Math.max(fees,Math.ceil(result.data.lowestListingPrice*quantity*.05)),hours,risk:"medium",updatedAt:quoteAt,source:"torn-api",notes:"Manual cost and time with a public listing sell-price proxy; at least 5% selling fee assumed. Listing depth is supply, not demand; sale not guaranteed." };
      setMarketQuotes(current=>({...current,[itemId]:result.data!}));
      await saveManual({money:[opportunity,...moneyOpportunities]});
    } catch(err) { if(e===epoch.current)setError(err instanceof Error ? err.message : "Could not calculate market spread."); }
    finally { setMarketLoadingId(undefined); }
  }

  async function loadMarketQuote(itemId: number,automatic=false):Promise<boolean> {
    if(quoteLock.current||!connectedRef.current||automatic&&!autoSyncRef.current)return false;
    quoteLock.current=true;const e=epoch.current;
    setMarketLoadingId(itemId);
    setError("");
    try {
      const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_MARKET_PRICE", itemId, automatic });
      if(epoch.current!==e)return false;
      if (!result.ok) {
        if (result.connected === false) resetAccountView();
        throw new Error(result.error ?? "Market quote unavailable.");
      }
      setMarketQuotes(current => ({ ...current, [itemId]: result.data as MarketPriceSummary }));
      if(result.updatedAt!==undefined)setExtraSections(old=>({...old,["quote:"+itemId]:{ok:true,data:result.data,updatedAt:result.updatedAt!,stale:!!result.stale}}));
      return !result.stale;
    } catch (err) {
      if(epoch.current===e&&!automatic)setError(err instanceof Error ? err.message : "Could not load market quote.");
      return false;
    } finally {
      quoteLock.current=false;setMarketLoadingId(undefined);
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
      if(result.updatedAt!==undefined)setExtraSections(old=>({...old,["quote:"+itemId]:{ok:true,data:result.data,updatedAt:result.updatedAt!,stale:!!result.stale}}));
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
    const e=epoch.current;try{await saveJumpHistory(record);if(e!==epoch.current)return;const history=await listJumpHistory();if(e===epoch.current)setJumpHistory(history);}catch{if(e===epoch.current)setError("Could not save private jump history.");}
  }

  async function clearLocalProgress() {
    if (!window.confirm("Delete private history for your currently connected Torn account (including snapshots, skills and quotes)? This cannot be undone.")) return;
    const e=epoch.current;try{await clearLocalRecords();}catch{if(e===epoch.current)setError("Connect your account to clear its private history.");return;}if(e!==epoch.current)return;setTrainingTrend([]);setFinanceTrend([]);setQuoteHistory([]);setSkillHistory([]);setCrimeHistory([]);setCrimeEvidenceHistory([]);setCrimeStatsHistory([]);setActivityHistory([]);
    await saveManual({progress:undefined});if(e!==epoch.current)return;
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
    const e=epoch.current;try{await saveSymGoal(next);if(e===epoch.current)setSymGoalState(next);}catch{if(e===epoch.current)setError("Connect your account to save its private goal.");}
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
    await saveManual({presets:next,progress:{presetId:preset.id,checked:[],updatedAt:Date.now()}});
  }

  const activePreset = useMemo(() => presets.find(p => p.id === selectedPreset) ?? presets[0], [presets, selectedPreset]);
  const checkedCount = progress.presetId === selectedPreset ? progress.checked.length : 0;
  const planSummary = activePreset ? calculateJumpPlan(activePreset) : undefined;
  const inventoryRows = summarizeInventory(inventoryData);
  const freshExtra=(key:string)=>extraSections[key]?.ok&&!extraSections[key].stale?body(extraSections[key]):undefined;
  const company=companyModifiers(freshExtra("job"),freshExtra("jobpoints"),freshExtra("companies"));
  const freshQuote=(id:number)=>{const q=marketQuotes[id];const at=q?.cacheTimestamp!==undefined?q.cacheTimestamp*1000:undefined;return fresh(extraSections["quote:"+id],clockNow,15*60_000)&&at!==undefined&&clockNow>=at&&clockNow-at<=75*60_000?q:undefined;};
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
  const walletBudget=activePreset?.cashBudget&&activePreset.cashBudget>0?activePreset.cashBudget:availableWallet===undefined?undefined:Math.max(0,availableWallet-profile.cashFloor);
  const suggestedCompanyUses=company.confirmed&&companyGain>0&&company.specialCost&&company.points!==undefined
    ?Math.min(Math.floor(company.points/company.specialCost),Math.ceil(Math.max(0,(ecstasyEnabled?Math.ceil(happyTarget/2):happyTarget)-(snapshot?.bars.happy?.current??0))/companyGain)):0;
  const uses=company.confirmed?Math.min(companySpecialUses,company.points!==undefined&&company.specialCost?Math.floor(company.points/company.specialCost):0):companySpecialUses;
  const planReady=!!(snapshot?.bars.energy&&snapshot?.bars.happy&&happyData&&itemCatalogue.length&&fresh(sections?.bars,clockNow,95_000)&&HAPPY_CATEGORIES.every(c=>fresh(extraSections["inventory:"+c],clockNow,16*60_000)));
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
    boosterRoomMinutes:energyPrep.xanaxNeeded===0?boosterRoom??1440:1440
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
  const jumpGuide=useMemo(()=>withJumpRun(deriveJumpGuide(sections??{},extraSections,profileReady?guidePrefs:{...guidePrefs,enabled:false},clockNow,profile.cashFloor),jumpRun),[sections,extraSections,guidePrefs,jumpRun,profile.cashFloor,profileReady,Math.floor(clockNow/5000)]);
  const monitoring=settings.autoSync&&settings.notifications&&settings.jumpMonitoring&&settings.alerts.jump!==false;
  const guideProps={guide:jumpGuide,prefs:guidePrefs,now:clockNow,change:changeJumpPrefs,next:async()=>{const r=await send({type:"COMPANION_JUMP_NEXT"});if(r.ok)setJumpRun(undefined);},monitoring};
  const queue=useMemo(()=>deriveActionQueue(sections??{},extraSections,jumpGuide,clockNow,profile),[sections,extraSections,jumpGuide,profile,Math.floor(clockNow/5000)]);
  const best=primaryAction(queue,jumpGuide);
  const goalProps={profile,ready:profileReady,busy:profileBusy,save:saveProfile,core:sections??{},extra:extraSections,jump:jumpGuide,now:clockNow};
  const capital=capitalPlan(sections??{},extraSections,jumpGuide,profile,clockNow);
  const symBudget=symStockProgress?.stockId!==undefined?stockBudget(capital,symStockProgress.stockId):capital.discretionary.available;
  const advice=useMemo(()=>moneyAdvice(sections??{},extraSections,clockNow,jumpGuide,profile.cashFloor,queue,profile),[sections,extraSections,intelligenceMinute,jumpGuide,profile,queue]);
  const alerts=nearAlerts(reminders,clockNow);
  const inventoryValues=useMemo(()=>ownedInventoryValues(extraSections,clockNow,profile.keepIds,reservedInventoryIds(sections??{},extraSections)),[sections,extraSections,intelligenceMinute,profile.keepIds]);
  const neededIds=new Set(jumpGuide.supplies.map(x=>x.id));
  const visibleInventory=inventoryValues.filter(x=>x.name.toLowerCase().includes(inventorySearch.toLowerCase())&&(inventoryFilter==="all"||inventoryFilter==="needed"&&neededIds.has(x.id)||inventoryFilter==="protected"&&x.protected||inventoryFilter==="review"&&!x.protected));
  const barsFresh=fresh(sections?.bars,clockNow,95_000);
  const records=Object.values({...sections,...extraSections});
  const staleCount=records.filter(x=>!x.ok||x.stale).length;
  const failureCounts=new Map<FailureKind,number>();
  for(const r of records){const f=failureFrom(r);if(f)failureCounts.set(f.kind,(failureCounts.get(f.kind)??0)+1);}
  const syncReasons=[...failureCounts].filter(([k])=>k!=="budget"&&k!=="permission").sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>FAILURE_LABELS[k]+" ("+n+")").join(" · ");
  const queued=retrySummary(sections??{},extraSections,clockNow,health?.blockedUntil??0);
  const syncLabel=!connected?"Not connected":loading||autoLoading?"Checking now":!barsFresh?"Account readings pending":queued.queued?"Core ready · extras queued":staleCount?"Core ready · partial":"Account data observed";
  const syncAll=async()=>{await refresh();await syncAccount();};
  const playerLabel = snapshot?.player.name
    ? `${snapshot.player.name}${snapshot.player.level !== undefined ? ` · Level ${snapshot.player.level}` : ""}`
    : "Player details unavailable";

  const [syncOpen,setSyncOpen]=useState(false);
  const syncControl=<div className="tc-syncbar tc-sync-compact"><button className="tc-icon-button tc-sync-indicator" aria-label="Sync status and diagnostics" title={syncLabel+(updatedAt?" · observed "+new Date(updatedAt).toLocaleTimeString():"")} onClick={()=>setSyncOpen(v=>!v)} aria-expanded={syncOpen}><span aria-hidden className={"tc-sync-dot "+(connected&&barsFresh?"tc-sync-ok":"tc-sync-pending")}/> <span aria-hidden>↻</span></button>{syncOpen&&<div className="tc-sync-drawer"><button className="tc-secondary tc-sync-now" disabled={!connected||loading||autoLoading} onClick={()=>void syncAll()}>Sync / retry</button><strong>{syncLabel}</strong><small>{syncMode(settings)}{updatedAt?" · observed "+new Date(updatedAt).toLocaleTimeString():""}</small>{queued.queued>0&&<small>{queued.queued} optional sections queued{queued.nextEligibleAt?" · next eligible check ~"+formatDuration(Math.max(0,(queued.nextEligibleAt-clockNow)/1000)):""} (not completion ETA)</small>}{queued.permissions>0&&<small>{queued.permissions} sections lack permission</small>}<HealthPanel health={health} now={clockNow}/><button className="tc-secondary" onClick={()=>{setSyncOpen(false);setTab("settings");}}>Settings</button></div>}</div>;
  const openContext=(view:ContextView)=>{
    if(view==="jump"||view==="home"){setTab(view);setExpanded(true);}
    else void send({type:"COMPANION_OPEN_WORKSPACE",view});
  };
  return (<>
    {!workspace&&<ContextualCompanion onDiagnostic={setNativeDiagnostic} enabled={settings.inlinePages!==false} modules={settings.inlineModules} nativeBadges={settings.nativeBadges!==false} compact={settings.compactMode===true} theme={displayTheme} autoSync={settings.autoSync} connected={connected} loading={loading||autoLoading} core={sections??{}} extra={extraSections} jump={jumpGuide} queue={queue} now={clockNow} profile={profile} profileReady={profileReady} profileBusy={profileBusy} saveProfile={saveProfile} open={openContext} quote={loadMarketQuote} quoteLoading={marketLoadingId}/>}
    <aside className={"tc-hud"+(tab==="home"?" tc-glance-home":"")+(workspace?" tc-workspace":" tc-dock-"+dock)} data-theme={displayTheme} data-minimal={settings.minimalHud===true} aria-label="Torn Companion" onWheel={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==="Escape"&&!workspace){if(tab!=="home")setTab("home");else setExpanded(false);}}}>
      {!workspace&&<button className="tc-pill" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} style={{ pointerEvents: "auto" }}>
        <Mark/><span>Companion</span><span className={connected ? "tc-dot tc-dot-live" : "tc-dot"} aria-label={connected?"Connected":"Not connected"}/>{jumpGuide.ready&&<span className="tc-jg-pill-ready">Jump ready</span>}{snapshot?.bars.energy&&<span className="tc-pill-metric">E {snapshot.bars.energy.current}</span>}<span aria-hidden>{expanded ? "⌃" : "⌄"}</span>
      </button>}
      {expanded && (
        <section className="tc-panel" style={{ pointerEvents: "auto" }}>
          <header className="tc-shell-header">
            <div className="tc-brand"><Mark/><div><strong>Torn Companion</strong><div className="tc-muted">{connected?playerLabel:"Connect to get started"}</div></div></div>
            <div className="tc-head-actions">{workspace&&syncControl}{workspace&&<CommandSearch views={groups.flatMap(g=>g.views.map(v=>({...v,group:g.label})))} go={go}/>} {!workspace&&<>{syncControl}<button className="tc-icon-button" onClick={()=>setTab("daily")} aria-label={"Notification inbox, "+alerts.length+" near-term alerts"}><GameIcon name="bell"/>{alerts.length||""}</button><button className="tc-secondary" onClick={()=>void send({type:"COMPANION_OPEN_WORKSPACE"})} aria-label="Open full workspace">Workspace</button><button className="tc-icon-button" onClick={()=>setTab("settings")} aria-label="Settings"><NavIcon name="Settings"/></button></>}</div>
          </header>

          <div className="tc-shell-layout">
          {workspace?<nav className="tc-work-nav" aria-label="Workspace sections">{groups.map(g=><button key={g.label} aria-current={g===group?"page":undefined} className={g===group?"tc-tab-active":""} onClick={()=>setTab(g.views[0].id)}><NavIcon name={g.label}/><span>{g.label}</span>{g.label==="Inbox"&&alerts.length>0&&<span className="tc-nav-count">{alerts.length}</span>}</button>)}</nav>:tab!=="home"&&<button className="tc-back tc-secondary" onClick={()=>setTab("home")}>← Home</button>}
          <div className="tc-main-view">
          {workspace&&group.views.length>1&&<nav className="tc-subnav" aria-label={group.label+" views"}>{group.views.map(v=><button key={v.id} aria-current={tab===v.id?"page":undefined} className={tab===v.id?"tc-tab-active":""} onClick={()=>setTab(v.id)}>{v.label}</button>)}</nav>}
          <div ref={panelRef as React.Ref<HTMLDivElement>} className="tc-view-scroll" tabIndex={0} aria-label="Companion view">
          {workspace&&["jump","planner","progress","daily","insights"].includes(tab)&&<div className="tc-view-header"><h1>{group.views.find(v=>v.id===tab)?.label??group.label}</h1></div>}
          {tab==="settings" && (
            <div className="tc-settings">
              <h2>Connection & automation</h2><p className="tc-muted">{syncMode(settings)}</p>{(syncFault||syncReasons)&&<p role="status" className="tc-section-warning">{syncFault||syncReasons}</p>}<section className="tc-setting-section" aria-labelledby="tc-settings-account"><h3 id="tc-settings-account">Account connection</h3><p className="tc-muted">API reads only; no gameplay actions. Start with a restricted key; Companion checks its actual permitted selections. Full or custom log access is optional for the activity journal.</p>
              {!connected&&workspace&&<><label className="tc-label">Torn API key<input className="tc-input" type="password" autoComplete="off" placeholder="16-character API key" value={apiKey} onChange={e=>setApiKey(e.target.value)}/></label><label className="tc-step"><input type="checkbox" checked={rememberKey} onChange={e=>setRememberKey(e.target.checked)}/>Remember on this device (extension-owned storage)</label><button className="tc-primary" onClick={connect} disabled={apiKey.trim().length!==16||loading}>Connect</button></>}
              {!connected&&!workspace&&<button className="tc-primary" onClick={()=>void send({type:"COMPANION_OPEN_WORKSPACE"})}>Connect securely in workspace</button>}
              {connected&&<button className="tc-secondary" onClick={disconnect}>Disconnect & clear account cache</button>}
              <a href="https://www.torn.com/preferences.php#tab=api" target="_blank" rel="noreferrer">Manage API key</a>
              </section><section className="tc-setting-section" aria-labelledby="tc-settings-appearance"><h3 id="tc-settings-appearance">Appearance & placement</h3><label className="tc-label">HUD position<select className="tc-input" value={dock} onChange={e=>{const v=e.target.value as "left"|"right";setDock(v);void chrome.storage.local.set({hudDock:v});}}><option value="right">Right edge</option><option value="left">Left edge</option></select></label>
              <label className="tc-label">Appearance<select className="tc-input" value={settings.theme??"dark"} onChange={e=>void changeSettings({...settings,theme:e.target.value as CompanionTheme})}><option value="dark">Dark</option><option value="light">Light</option><option value="native">Match Torn on active pages / system in workspace</option></select></label>
              <label className="tc-step"><input type="checkbox" checked={settings.minimalHud===true} onChange={e=>void changeSettings({...settings,minimalHud:e.target.checked})}/>Minimal HUD (hide secondary links and preferences)</label>
              </section>
              {connected&&<GoalSettings {...goalProps}/>}
              {connected&&legacyManualAvailable&&!profile.manual&&<button className="tc-secondary" disabled={!profileReady||profileBusy} onClick={()=>void adoptLegacyManual()}>Adopt older shared manual plans into this account</button>}
              {connected&&legacyJumpPrefs&&!profile.jump&&<button className="tc-secondary" disabled={!profileReady||profileBusy} onClick={()=>{if(window.confirm("Adopt your old shared Happy Jump preferences for this verified account?"))void saveProfile({...profile,jump:legacyJumpPrefs});}}>Import older shared jump preferences</button>}
              <section className="tc-setting-section" aria-labelledby="tc-settings-native"><h3 id="tc-settings-native">In-page assistance</h3><label className="tc-step"><input type="checkbox" checked={settings.inlinePages!==false} onChange={e=>void changeSettings({...settings,inlinePages:e.target.checked})}/>Show companion inside supported Torn pages</label>
              <label className="tc-step"><input type="checkbox" checked={settings.compactMode===true} onChange={e=>void changeSettings({...settings,compactMode:e.target.checked})}/>Compact in-page panels (collapsed initially)</label><label className="tc-step"><input type="checkbox" checked={settings.nativeBadges!==false} onChange={e=>void changeSettings({...settings,nativeBadges:e.target.checked})}/>In-row companion badges (actively viewed pages only)</label><details className="tc-advanced"><summary>In-page modules & compatibility</summary><p className="tc-muted">Presets change placement only, not the underlying account sync. Other independent extensions share Torn's user-level request cap; reduce the Companion budget if using several tools.</p><div className="tc-plan-input-grid">{(["all","trainer","money","minimal"] as const).map(p=><button key={p} className="tc-secondary" onClick={()=>void changeSettings({...settings,inlineModules:inlinePreset(p)})}>{p==="all"?"All pages":p==="trainer"?"Trainer":p==="money"?"Trader":"Minimal"}</button>)}</div>
              {INLINE_MODULES.map(k=><label className="tc-step" key={k}><input type="checkbox" checked={settings.inlineModules?.[k]!==false} disabled={settings.inlinePages===false} onChange={e=>void changeSettings({...settings,inlineModules:{...settings.inlineModules,[k]:e.target.checked}})}/>{INLINE_LABELS[k]}</label>)}</details><NativeDiagnostics workspace={workspace} status={nativeDiagnostic} settings={settings} connected={connected} loading={loading||autoLoading} core={sections??{}} extra={extraSections} now={clockNow}/>
              </section><section className="tc-setting-section" aria-labelledby="tc-settings-sync"><h3 id="tc-settings-sync">Sync & evidence</h3><label className="tc-step"><input type="checkbox" checked={settings.autoSync} onChange={e=>void changeSettings({...settings,autoSync:e.target.checked})}/>Automatically refresh on active Torn tabs</label>
              <label className="tc-step"><input type="checkbox" checked={settings.backgroundSync} disabled={!settings.autoSync} onChange={e=>void changeSettings({...settings,backgroundSync:e.target.checked})}/>Check account every 5 minutes in background</label>
              <label className="tc-step"><input type="checkbox" checked={settings.jumpMonitoring} disabled={!settings.autoSync||!settings.notifications} onChange={e=>void changeSettings({...settings,jumpMonitoring:e.target.checked})}/>Check Happy Jump even when Torn is closed</label>
              <div className="tc-action-buttons"><button className="tc-secondary" onClick={()=>void changeSettings({...settings,activityLogs:false,crimeEvidence:false,progressSync:false})}>Basic reads</button><button className="tc-secondary" onClick={()=>void changeSettings({...settings,activityLogs:true,progressSync:true})}>Detailed insights</button></div><small>Basic reads skips optional activity-log and historical progress and personal crime statistics queries. Detailed insights enables both when the key permits.</small>
              <label className="tc-step"><input type="checkbox" checked={settings.activityLogs} onChange={e=>void changeSettings({...settings,activityLogs:e.target.checked})}/>Selected activity journal (Full / Custom key)</label>
              <label className="tc-step"><input type="checkbox" disabled={!settings.activityLogs} checked={settings.crimeEvidence===true} onChange={e=>void changeSettings({...settings,crimeEvidence:e.target.checked})}/>Selected crime outcome evidence (optional Full / Custom log reads)</label>
              <label className="tc-step"><input type="checkbox" checked={settings.progressSync} onChange={e=>void changeSettings({...settings,progressSync:e.target.checked})}/>Historical progress comparisons</label>
              </section><section className="tc-setting-section" aria-labelledby="tc-settings-alerts"><h3 id="tc-settings-alerts">Notifications</h3><label className="tc-step"><input type="checkbox" checked={settings.notifications} onChange={e=>void changeSettings({...settings,notifications:e.target.checked})}/>Notifications enabled</label>
              <label className="tc-step"><input type="checkbox" checked={settings.quietEnabled} onChange={e=>void changeSettings({...settings,quietEnabled:e.target.checked})}/>Quiet hours (device time)</label>
              {settings.quietEnabled&&<div className="tc-plan-input-grid"><label className="tc-label">From<input className="tc-input" type="time" value={settings.quietStart} onChange={e=>void changeSettings({...settings,quietStart:e.target.value})}/></label><label className="tc-label">Until<input className="tc-input" type="time" value={settings.quietEnd} onChange={e=>void changeSettings({...settings,quietEnd:e.target.value})}/></label></div>}
              <details className="tc-advanced"><summary>Notification categories & request budget</summary>
                {Object.entries(settings.alerts).map(([id,on])=><label key={id} className="tc-step"><input type="checkbox" checked={on} onChange={e=>void changeSettings({...settings,alerts:{...settings.alerts,[id]:e.target.checked}})}/>{id[0].toUpperCase()+id.slice(1)}</label>)}
                <label className="tc-label">Bar warning lead (minutes)<input className="tc-input" type="number" min="0" max="30" value={settings.leadMinutes} onChange={e=>void changeSettings({...settings,leadMinutes:Number(e.target.value)})}/></label>
                <label className="tc-label">Companion requests / minute<input className="tc-input" type="number" min="10" max="70" value={settings.budget} onChange={e=>void changeSettings({...settings,budget:Number(e.target.value)})}/></label>
              </details>
              </section>
              <details className="tc-advanced"><summary>Private history & sync health</summary>
                <HealthPanel health={health} now={clockNow}/><details className="tc-advanced"><summary>Redacted response shapes</summary>{Object.entries({...sections,...extraSections}).map(([k,r])=><div key={k} className="tc-health-row"><span>{k}</span><small>{r.ok?"Fields: "+Object.keys(rec(r.data)??{}).filter(k=>!/key|token|auth|secret/i.test(k)).join(", "):"Unavailable"}</small></div>)}</details>{workspace&&<details className="tc-advanced"><summary>Redacted sync support report</summary><p className="tc-muted">Share only this allowlisted report when sync fails. It contains section status, failure categories, age, API/HTTP codes and request budget — no key, account ID, values, identifiers or raw responses.</p><button className="tc-secondary" onClick={()=>setDiagnosticReport(redactedDiagnostics(health,settings,connected,clockNow,chrome.runtime.getManifest?.().version_name??"1.0.0-rc.16",{coreReplyFailed:!!coreFault,extraReplyFailed:!!extraFault}))}>Prepare redacted report</button>{diagnosticReport&&<label className="tc-label">Redacted diagnostics JSON<textarea className="tc-input" readOnly rows={7} value={diagnosticReport} onFocus={e=>e.currentTarget.select()}/></label>}</details>}<button className="tc-secondary" onClick={()=>void clearLocalProgress()}>Clear local history and snapshots</button>
                <button className="tc-secondary" disabled={!connected} onClick={()=>void migrateHistory()}>Import older history from this surface</button>
                {migrationMessage&&<p className="tc-muted">{migrationMessage}</p>}
                <p className="tc-muted">New observations are stored by verified Torn account in the extension only. Import is optional; open both HUD and workspace to recover old origin-specific records.</p>
              </details>
              <p className="tc-muted">Keys are sent only to official Torn API servers. No analytics, external services, scraping or key export. The private account cache is cleared on disconnect.</p>
            </div>
          )}

          {tab === "home" ? (
            <div className={"tc-home"+(workspace?" tc-home-workspace":"")+(best?.id==="jump"?" tc-home-jump-first":"")}>
              {!connected?<div className="tc-next-card tc-onboarding"><h2>Connect your Torn account</h2><p>Read-only account guidance. Your API key stays in extension storage.</p><div className="tc-action-buttons"><button className="tc-primary" onClick={()=>workspace?setTab("settings"):void send({type:"COMPANION_OPEN_WORKSPACE",view:"settings"})}>Connect securely</button></div></div>:<>
              <div className="tc-overview-head">{workspace&&<h1>Home</h1>}
                <ResourceRegister snapshot={snapshot} barAt={barAt} cooldownAt={cooldownAt} barFresh={barsFresh} cooldownFresh={fresh(sections?.cooldowns,clockNow,95_000)} wallet={finance.wallet} walletFresh={fresh(sections?.money,clockNow,5*60_000)} now={clockNow}/>
              </div>
              <section className="tc-home-decision" aria-labelledby="tc-next-heading">
                <h2 id="tc-next-heading" className="tc-view-title">Next action</h2>
                {best&&best.id!=="jump"?<CompactAction action={best} primary now={clockNow} open={()=>go(best.view)}/>:prefsReady?<JumpNext guide={jumpGuide} now={clockNow} open={()=>setTab("jump")}/>:<p className="tc-muted">Waiting for account readings.</p>}
              </section>
              <div className="tc-home-support">
                {prefsReady&&best?.id!=="jump"&&jumpGuide.stage!=="paused"&&<JumpNext guide={jumpGuide} now={clockNow} open={()=>setTab("jump")}/>}
                <ReminderRows rows={alerts.filter(r=>r.id!=="jump")} now={clockNow} open={()=>setTab("daily")}/>
                {!settings.minimalHud&&<CompactLinks pins={settings.pinnedLinks}/>}
                {workspace&&<><GoalProgressCards {...goalProps}/><details className="tc-advanced"><summary>Personal focus & pinned links</summary><FocusPicker {...goalProps} compact/><QuickNavigation pinned={settings.pinnedLinks} onPins={pinnedLinks=>void changeSettings({...settings,pinnedLinks})}/></details></>}
              </div>
              {workspace&&<div className="tc-home-agenda"><section aria-label="Other actions"><h3>Also worth reviewing</h3>{queue.filter(a=>a.id!==best?.id&&a.id!=="jump"&&(a.phase==="now"||a.phase==="next")).slice(0,3).map(a=><CompactAction key={a.id} action={a} now={clockNow} open={()=>go(a.view)}/>)}{queue.some(a=>a.phase==="upcoming")&&<><h3>Upcoming</h3>{queue.filter(a=>a.phase==="upcoming").slice(0,3).map(a=><CompactAction key={a.id} action={a} now={clockNow} open={()=>go(a.view)}/>)}</>}</section><details className="tc-advanced"><summary>Full action queue & evidence</summary><ActionQueue queue={queue} open={a=>go(a.view)} now={clockNow}/></details></div>}
              </>}
            </div>
          ) : tab === "planner" ? (
            <div className="tc-module"><nav className="tc-subnav" aria-label="Activity categories">{["Crimes","Education","Missions","Faction & racing","Collections & skills","All actions"].map(v=><button key={v} aria-pressed={activityView===v} onClick={()=>setActivityView(v)}>{v}</button>)}</nav>
              {activityView==="Crimes"?<><CrimeEvidencePanel history={crimeEvidenceHistory} extra={extraSections} enabled={settings.activityLogs&&settings.crimeEvidence===true} now={clockNow}/><CrimeStatistics extra={extraSections} history={crimeStatsHistory} now={clockNow} nerve={barAt&&clockNow-barAt<=95_000?snapshot?.bars.nerve?.current:undefined} enabled={settings.progressSync} focus={profile.focus} blocked={jumpGuide.ready||(snapshot?.bars.energy?.current??0)>(snapshot?.bars.energy?.maximum??Infinity)||rec(rec(body(sections?.basic))?.profile)?.status===undefined||rec(rec(rec(body(sections?.basic))?.profile)?.status)?.state!=="Okay"}/><CrimeProgressPanel extra={extraSections} history={crimeHistory} skills={skillHistory} now={clockNow}/></>:activityView==="Faction & racing"?<><ActionQueue queue={queue.filter(a=>a.view==="planner"&&a.id.startsWith("organized"))} open={a=>a.url?window.open(a.url,"_blank","noopener,noreferrer"):undefined} now={clockNow} initialPhase="all"/><RacingFactionPanel core={sections??{}} extra={extraSections} now={clockNow} enabled={settings.progressSync}/></>:activityView==="Education"||activityView==="Collections & skills"?<PlannerPanel section={activityView==="Education"?"education":"other"} available={capital.discretionary.available} core={sections??{}} extra={extraSections} now={clockNow} quotes={quoteHistory} skills={skillHistory} reminders={reminders} settings={settings} health={health} onAlert={(...args)=>void alertAction(...args)}/>:<ActionQueue queue={queue.filter(a=>a.view==="planner"&&(activityView!=="Missions"||a.id.startsWith("mission")))} open={a=>a.url?window.open(a.url,"_blank","noopener,noreferrer"):undefined} now={clockNow} initialPhase="all"/>}
            </div>
          ) : tab === "insights" ? (
            <><RecapPanel training={trainingRecords} finance={financeRecords} activity={activityHistory} skills={skillHistory} settings={settings} now={clockNow}/><InsightsPanel mode="progress" extra={extraSections} settings={settings} history={activityHistory} now={clockNow}/></>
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
                    <div className="tc-items-heading"><strong>Happy jump planner</strong><button className="tc-secondary" onClick={() => { go("inventory"); }}>Inventory</button></div>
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
                    {happyPlan.feasible&&happyPlan.lines.map(line => (
                      <div className="tc-happy-line" key={line.itemId}>
                        <span>{line.name}</span>
                        <span>{'Own ' + line.quantityOwnedUsed + ' · Buy ' + line.quantityToBuy}</span>
                        <span>{line.priceKnown ? '$' + line.subtotal.toLocaleString() : "Price needed"}</span>
                      </div>
                    ))}
                    {happyPlan.warnings.map(warning => <p className="tc-muted" key={warning}>{warning}</p>)}
                    {energyPrep.xanaxToBuy > 0 && !energyPrep.priceKnown && <p className="tc-section-warning">Xanax purchase price is unknown. Request a market quote before relying on the total.</p>}
                    {ecstasyEnabled&&<p className="tc-muted">Ecstasy: {ecstasyOwned===undefined?"inventory unknown":ecstasyOwned+" owned"} · {ecstasyKnown?ecstasyCost?"purchase estimate $"+ecstasyCost.toLocaleString():"no purchase needed":"quote needed"}. Confirm drug cooldown, available items and game conditions.</p>}
                    <button className="tc-secondary" onClick={() => void recordJumpResult()}>Optional manual result note</button></>}
                    {!planReady&&<p className="tc-muted">Awaiting automatic jump supply sync.</p>}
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
            <div className="tc-module"><h2>Owned inventory</h2><p className="tc-muted">Automatically synced observed categories. Missing or stale categories are not zero stock.</p>
              <div className="tc-plan-input-grid"><label className="tc-label">Search owned items<input className="tc-input" value={inventorySearch} onChange={e=>{setInventorySearch(e.target.value);setInventoryLimit(30);}}/></label><label className="tc-label">Group<select className="tc-input" value={inventoryFilter} onChange={e=>{setInventoryFilter(e.target.value);setInventoryLimit(30);}}><option value="all">All observed</option><option value="needed">Needed for jump</option><option value="protected">Protected</option><option value="review">Reviewable for sale</option></select></label></div>
              <p className="tc-muted">{visibleInventory.length} matching item types · inventory cache may lag 15 minutes.</p><details className="tc-advanced"><summary>Inventory coverage & freshness</summary>{Object.entries(extraSections).filter(([k])=>k.startsWith("inventory:")).map(([k,r])=><div className="tc-health-row" key={k}><span>{k.slice(10)}</span><small>{r.ok?(fresh(r,clockNow,30*60_000)&&rec(r.data)?.schemaRecognised===true&&rec(r.data)?.truncated!==true?"Observed ":"Partial / cached ")+new Date(r.updatedAt).toLocaleTimeString():"Unavailable"}</small></div>)}</details>
              <InventoryTable rows={visibleInventory} limit={inventoryLimit} sort={inventorySort} desc={inventoryDesc} onSort={(k,d)=>{setInventorySort(k);setInventoryDesc(d);}} now={clockNow} needed={neededIds} kept={profile.keepIds} canKeep={id=>profileReady&&!profileBusy&&(profile.keepIds.includes(id)||profile.keepIds.length<MAX_KEEP)} toggle={id=>void saveProfile(toggleKeep(profile,id))}/>
              {!visibleInventory.length&&<p className="tc-muted">No matching fresh observed items. Check sync coverage in Settings.</p>}
              {visibleInventory.length>inventoryLimit&&<button className="tc-secondary" onClick={()=>setInventoryLimit(v=>v+30)}>Show 30 more</button>}
              <details className="tc-advanced"><summary>Additional categories & catalogue</summary><label className="tc-label">Request a specific category<select className="tc-input" value={inventoryCategory} onChange={e=>setInventoryCategory(e.target.value)}>{USER_INVENTORY_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><button className="tc-secondary" disabled={!connected||inventoryLoading} onClick={()=>void loadInventory()}>Load selected category</button><p className="tc-muted">{itemCatalogue.length} catalogue items; not personal inventory.</p>{happyInventory.map(x=><div className="tc-health-row" key={x.itemId}><span>{x.name}</span><small>{x.ownedQuantity} observed · {x.happyGain} base happy</small></div>)}</details>
            </div>
          ) : tab === "training" ? (
            <div className="tc-module">
              <h2>Training & verified progress</h2><div className="tc-cash-card"><small>Observed total battle stats</small><strong>{summarizeTraining(selectionData.battlestats,selectionData.gym).total?.toLocaleString()??"Unavailable"}</strong><small>{fresh(extraSections.battlestats,clockNow,60*60_000)?"Observed · ":"Cached / unavailable · "}{trainingDelta.total!==undefined?(trainingDelta.total>=0?"+":"")+trainingDelta.total.toLocaleString()+" since previous snapshot":"No comparable total snapshot"}</small></div><ActionCard action={queue.find(a=>a.id==="jump"&&a.phase!=="completed")??queue.find(a=>a.id==="energy")??{id:"training",title:"Review gym when ready",reason:"No immediate verified training recommendation.",phase:"next",score:0,view:"training",url:"https://www.torn.com/gym.php"}} open={()=>setTab("jump")}/>
              <div className="tc-stat-register" aria-label="Observed battle stats">{(()=>{const t=summarizeTraining(selectionData.battlestats,selectionData.gym);return (["strength","defense","speed","dexterity"] as const).map(k=><div key={k}><GameIcon name={k}/><span>{k[0].toUpperCase()+k.slice(1)}</span><strong>{t[k]?.toLocaleString()??"—"}</strong><div className="tc-glance-track"><i style={{width:(t[k]!==undefined&&t.total?100*t[k]!/t.total:0)+"%"}}/></div></div>);})()}</div><TrainingDirectionCard profile={profile} extra={extraSections} now={clockNow}/><TrainingPathPanel extra={extraSections} profile={profile} history={trainingRecords} activity={settings.activityLogs?activityHistory:[]} now={clockNow} enabled={settings.progressSync}/><GoalProgressCards {...goalProps}/><InsightsPanel mode="training" extra={extraSections} settings={settings} history={activityHistory} now={clockNow}/>
              <details className="tc-advanced"><summary>Battle stat details & history</summary>
              {(() => {
                const summary = summarizeTraining(selectionData.battlestats, selectionData.gym);
                return <div className="tc-plan-summary">
                  {(["strength", "defense", "speed", "dexterity", "total"] as const).map(key => <div key={key}><small>{key[0].toUpperCase() + key.slice(1)}</small><strong>{summary[key] === undefined ? "Unavailable" : summary[key]!.toLocaleString()}</strong></div>)}
                  <div><small>Current gym</small><strong>{summary.gymName ?? "Unavailable"}</strong></div>
                  {summary.gymDots!==undefined&&<div><small>Gym dots</small><strong>{summary.gymDots}</strong></div>}
                </div>;
              })()}
              {["battlestats", "gym", "jobpoints"].map(key => selectionErrors[key] && <div className="tc-section-warning" key={key}>{key}: {selectionErrors[key]}</div>)}

              <p className="tc-muted">{trainingHistoryCount} local training snapshots saved.</p><Trend label="Battle stats" points={trainingTrend}/>
              {Object.keys(trainingDelta).length > 0 && <div className="tc-plan-summary">{Object.entries(trainingDelta).map(([key, delta]) => <div key={key}><small>{key} change since previous snapshot</small><strong className={delta >= 0 ? "tc-budget-ok" : "tc-budget-over"}>{delta >= 0 ? "+" : ""}{delta.toLocaleString()}</strong></div>)}</div>}
            </details>              <div className="tc-items-heading"><strong>Jump history</strong><span>{jumpHistory.length} records</span></div>
              {jumpHistory.length === 0 ? <p className="tc-muted">No saved manual notes yet. Verified gym evidence appears in the guide and journal automatically.</p> : jumpHistory.slice(0, 20).map(row => (
                <div className="tc-history-row" key={row.id}>
                  <strong>{row.presetName}</strong>
                  <span>{new Date(row.createdAt).toLocaleString()}</span>
                  <small>{'Energy ' + row.energyBefore.toLocaleString() + ' → ' + (row.energyAfter === undefined ? '—' : row.energyAfter.toLocaleString()) + ' · Happy target ' + row.targetHappy.toLocaleString() + (row.evidence==="gym-log"?" · "+row.verifiedGymEnergy?.toLocaleString()+" E verified in gym logs; gains and spend unknown":row.estimatedSpend!==undefined?' · Est. spend $' + row.estimatedSpend.toLocaleString():" · Spend unknown")}</small>
                </div>
              ))}

            </div>
          ) : tab === "finance" ? (
            <div className="tc-module">
              <h2>Money & stocks</h2><div className="tc-cash-card"><small>Cash available now · wallet only</small><strong>{availableWallet===undefined?"Unavailable":"$"+availableWallet.toLocaleString()}</strong><p className="tc-muted">Bank, stock and inventory values are not spendable cash.</p><button className="tc-secondary" onClick={()=>setTab("inventory")}>Review owned inventory →</button></div><SpendingCard {...goalProps}/>
              {queue.some(a=>a.id==="bank"||a.id==="sell-review"||a.id.startsWith("stock:")||a.id==="goal:stock")&&<ActionQueue queue={queue.filter(a=>a.id==="bank"||a.id==="sell-review"||a.id.startsWith("stock:")||a.id==="goal:stock")} open={a=>go(a.view==="finance"?"advisor":a.view)} now={clockNow} title="Financial actions" initialPhase="all"/>}
              <div className="tc-plan-editor">
                <div className="tc-items-heading"><b>SYM benefit-block tracker</b><small>{fresh(extraSections.stocks,clockNow,15*60_000)&&fresh(extraSections.stockCatalogue,clockNow,15*60_000)?"Fresh observed holdings and price":"Cached or unavailable price / holdings"}</small></div>
                {symStockProgress ? (
                  <><div className="tc-stat-register"><div><GameIcon name="cash"/><span>Shares owned / next target</span><strong>{symStockProgress.sharesOwned.toLocaleString()} / {symStockProgress.nextTargetShares.toLocaleString()}</strong><div className="tc-glance-track"><i style={{width:Math.min(100,100*symStockProgress.sharesOwned/Math.max(1,symStockProgress.nextTargetShares))+"%"}}/></div><small>{symStockProgress.sharesRemaining.toLocaleString()} remaining · {symBudget===undefined||symStockProgress.estimatedNextBlockCost===undefined?"Shortfall unknown":"$"+Math.max(0,Math.ceil(symStockProgress.estimatedNextBlockCost-symBudget)).toLocaleString()+" short"}</small></div></div><details className="tc-advanced"><summary>Share requirements & cost details</summary><div className="tc-plan-summary">
                    <div><small>Completed blocks</small><strong>{symStockProgress.blocksOwned}</strong></div>
                    <div><small>Shares owned</small><strong>{symStockProgress.sharesOwned.toLocaleString()}</strong></div>
                    <div><small>Next block increment</small><strong>{symStockProgress.nextBlockShares.toLocaleString()}</strong></div>
                    <div><small>Total next target</small><strong>{symStockProgress.nextTargetShares.toLocaleString()}</strong></div><div><small>Shares remaining</small><strong>{symStockProgress.sharesRemaining.toLocaleString()}</strong></div>
                    <div><small>Current share price</small><strong>{symStockProgress.currentSharePrice === undefined ? "Unavailable" : "$" + symStockProgress.currentSharePrice.toLocaleString()}</strong></div>
                    <div><small>Estimated next block cost</small><strong>{symStockProgress.estimatedNextBlockCost === undefined ? "Unavailable" : "$" + symStockProgress.estimatedNextBlockCost.toLocaleString()}</strong></div>
                    <div><small>Shortfall after reserves</small><strong>{symBudget===undefined||symStockProgress.estimatedNextBlockCost===undefined?"Unavailable":"$"+Math.max(0,Math.ceil(symStockProgress.estimatedNextBlockCost-symBudget)).toLocaleString()}</strong></div><div><small>Benefit</small><strong>{symStockProgress.benefitDescription ?? "Unavailable"}</strong></div>
                    <div><small>Payout frequency</small><strong>{symStockProgress.frequencyDays === undefined?"Unavailable":symStockProgress.frequencyDays+" days"}</strong></div>
                  </div></details></>
                ) : <p className="tc-muted">A Limited-access key enables automatic SYM holdings sync to calculate your real share count, next increment and current estimated cost.</p>}
                <details className="tc-advanced"><summary>Optional manual SYM budget goal</summary>
                <p className="tc-muted">Track cash earmarked for the next SYM block. Share requirements and estimated cost above are calculated from the read-only stock APIs; this cash goal is your own manual budget.</p>
                <label className="tc-label">Current amount<input className="tc-input" type="number" min="0" value={symCurrentInput} onChange={e => setSymCurrentInput(e.target.value)} /></label>
                <label className="tc-label">Target amount<input className="tc-input" type="number" min="0" value={symTargetInput} onChange={e => setSymTargetInput(e.target.value)} /></label>
                <div className="tc-progress-track"><div style={{ width: calculateGoalProgress(symGoal.current, symGoal.target).percent + "%" }} /></div>
                <div className="tc-data-heading"><span>{calculateGoalProgress(symGoal.current, symGoal.target).percent}% complete</span><span>{calculateGoalProgress(symGoal.current, symGoal.target).remaining.toLocaleString()} remaining</span></div>
                <button className="tc-primary" onClick={() => void persistSymGoal()}>Save SYM II progress</button></details>
              </div>
              <GoalProgressCards {...goalProps}/><PortfolioIntelligencePanel core={sections??{}} extra={extraSections} now={clockNow} profile={profile} jump={jumpGuide}/><MarketHistory extra={extraSections} enabled={settings.progressSync} now={clockNow}/><PersonalWatchlist {...goalProps} history={quoteHistory}/>
              <details className="tc-advanced"><summary>Stock holdings, payouts and cost basis</summary>{stockBenefits(body(extraSections.stocks),body(extraSections.stockCatalogue)).map(x=><div key={x.id} className="tc-task"><div className="tc-task-main"><strong>{x.name} · {x.shares.toLocaleString()} shares</strong><small>{x.description??"Benefit unknown"} · {fresh(extraSections.stocks,clockNow,15*60_000)?x.passive?"Passive":x.available?"Claim reported available":"Not claimable":"Cached holding"}</small></div><div className="tc-task-side"><strong>{x.net===undefined?"—":"$"+Math.round(x.net).toLocaleString()}</strong><small>Est. sale net (0.1% fee); {x.unrealized===undefined?"basis unknown":"gain/loss $"+Math.round(x.unrealized).toLocaleString()}</small></div></div>)}</details><MarketWatch extra={extraSections} history={quoteHistory} now={clockNow}/>
              <details className="tc-advanced"><summary>Balances, holdings and networth history</summary>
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
              </details>
            </div>
          ) : tab === "progress" ? (
            <div className="tc-module">
              <strong>Progress & history</strong>
              <><RecapPanel training={trainingRecords} finance={financeRecords} activity={activityHistory} skills={skillHistory} settings={settings} now={clockNow}/><InsightsPanel mode="progress" extra={extraSections} settings={settings} history={activityHistory} now={clockNow}/></>

            </div>
          ) : tab === "daily" ? (
            <div className="tc-module"><AlertPanel reminders={reminders} settings={settings} now={clockNow} onAction={(...args)=>void alertAction(...args)} onJump={()=>setTab("jump")}/>
              <details className="tc-advanced"><summary>Optional manual reminder</summary><label className="tc-label">Name<input className="tc-input" value={dailyReminderName} onChange={e=>setDailyReminderName(e.target.value)}/></label><label className="tc-label">Minutes<input className="tc-input" type="number" min="1" value={dailyReminderMinutes} onChange={e=>setDailyReminderMinutes(e.target.value)}/></label><button className="tc-primary" onClick={()=>void setCooldownReminder(dailyReminderName,Math.max(60,Number(dailyReminderMinutes)||60)*60)}>Set reminder</button></details>
            </div>
          ) : tab === "merits" ? (
            <div className="tc-module"><h2>Merit Hunter</h2>
              <div className="tc-plan-summary"><div><small>Available merits</small><strong>{String(rec(rec(meritAccountData)?.merits)?.available??"Unavailable")}</strong></div><div><small>Tracked remaining</small><strong>{meritRank.length}</strong></div></div>
              <p className="tc-muted">Ranks verified progress. Pace estimates appear only when the award’s exact requirement and current progress match a historical account counter; the rest use completion order. Past pace is not a prediction. {Object.entries(extraSections).filter(([k,v])=>k.startsWith("honor:")&&v.ok).length}/18 honor categories synced. {Object.entries(extraSections).filter(([k,v])=>k.startsWith("medal:")&&v.ok).length}/7 medal categories synced.</p>
              <div className="tc-filter-toolbar"><label className="tc-label">Sort by<select className="tc-input" value={meritSort} onChange={e=>setMeritSort(e.target.value as "pace"|"completion"|"effort")}><option value="effort">Verified minimum effort, then progress</option><option value="pace">Observed past pace, then completion</option><option value="completion">Completion</option></select></label>
              <label className="tc-label">Filter category<select className="tc-input" value={honorCategory} onChange={e=>setHonorCategory(e.target.value)}><option value="">All categories</option>{[...new Set(honorRows.map(h=>h.category).filter((x):x is string=>!!x))].map(c=><option key={c}>{c}</option>)}</select></label>
              <label className="tc-label">Search awards<input className="tc-input" value={meritSearch} onChange={e=>{setMeritSearch(e.target.value);setMeritLimit(30);}}/></label>
              <label className="tc-label">Show<select className="tc-input" value={meritFilter} onChange={e=>{setMeritFilter(e.target.value);setMeritLimit(e.target.value==="top"?5:30);}}><option value="top">Top five · verified effort first</option><option value="near">Near-term verified effort</option><option value="long">Longer-term / effort unknown</option><option value="all">All verified remaining</option><option value="unknown">Unknown progress</option><option value="done">Completed awards</option></select></label>
              </div>{["top","all","near","long"].includes(meritFilter)&&meritRank.filter(h=>(meritFilter!=="near"||h.minimumEnergy!==undefined&&h.minimumEnergy<=150)&&(meritFilter!=="long"||h.minimumEnergy===undefined||h.minimumEnergy>150)&&(!honorCategory||h.category===honorCategory)&&h.name.toLowerCase().includes(meritSearch.toLowerCase())).slice(0,meritLimit).map(h=><div className="tc-history-row" key={(h.kind??"honor")+":"+h.id}><strong>{h.name} <span className="tc-percent">{h.percent}%</span></strong><div className="tc-progress-track"><div style={{width:h.percent+"%"}}/></div><small>{h.progressLabel} · {h.remaining.toLocaleString()} left · {h.category}</small><small>{h.effort}{h.minimumEnergy!==undefined&&h.minimumEnergy<=150?(jumpGuide.stage==="paused"||jumpGuide.stage==="complete"?" · review prerequisites and win chances":" · reserve energy while jump is active"):""}</small>{h.estimatedDays!==undefined&&<small className="tc-positive">Past observed pace only: ~{h.estimatedDays<1?"<1":h.estimatedDays.toFixed(1)}d ({h.paceInterval?.toFixed(0)}d sample)</small>}</div>)}
              {!meritRank.length&&<p className="tc-muted">{autoLoading?"Syncing honor and medal progress…":"No verified progress yet. Untracked honors and medals are not ranked."}</p>}
              {(meritFilter==="unknown"||meritFilter==="done")&&honorRows.filter(h=>(meritFilter==="done"?h.unlocked:!h.unlocked&&h.remaining===undefined)&&(!honorCategory||h.category===honorCategory)&&h.name.toLowerCase().includes(meritSearch.toLowerCase())).slice(0,meritLimit).map(h=><div key={(h.kind??"honor")+":"+h.id} className="tc-history-row"><strong>{h.name}</strong><small>{h.description??"Progress not supplied"}</small></div>)}
              {meritFilter!=="top"&&<button className="tc-secondary" onClick={()=>setMeritLimit(n=>n+30)}>Show 30 more</button>}

              <details className="tc-advanced"><summary>Optional manual honor notes</summary>
              <div className="tc-plan-editor"><input className="tc-input" value={meritName} onChange={e=>setMeritName(e.target.value)} placeholder="Honor name"/><input className="tc-input" value={meritRequirement} onChange={e=>setMeritRequirement(e.target.value)} placeholder="Requirement"/><input className="tc-input" type="number" min="1" value={meritRemaining} onChange={e=>setMeritRemaining(e.target.value)}/><input className="tc-input" type="number" min="0" value={meritEffort} onChange={e=>setMeritEffort(e.target.value)}/><button className="tc-primary" onClick={()=>{if(!meritName.trim())return;void saveManual({merits:[...meritCandidates,{id:crypto.randomUUID(),name:meritName.trim(),requirement:meritRequirement,remaining:Number(meritRemaining),effortMinutes:Number(meritEffort),status:"user-entered",unlocked:false}]}).then(ok=>{if(ok)setMeritName("");});}}>Add honor</button></div>
              {rankMeritCandidates(meritCandidates).map(m=><div className="tc-history-row" key={m.id}><strong>{m.name}</strong><small>{m.requirement} · {m.remaining} remaining · ~{m.effortMinutes} min · {m.confidence} confidence</small></div>)}</details><details className="tc-advanced"><summary>Merit allocation scenarios</summary><MeritAllocation extra={extraSections} focus={profile.focus} now={clockNow}/></details></div>
          ) : tab === "advisor" ? (
            <div className="tc-module"><h2>Conditional money scenarios</h2>
              <p className="tc-muted">Account-backed alternatives share one discretionary balance; estimates cannot be added together.</p><TradeReviewPanel {...goalProps}/>
              {advice.filter(a=>a.priority>=60).slice(0,2).map(a=><div className="tc-advice" key={a.id}><div className="tc-items-heading"><strong>{a.title}</strong>{a.value!==undefined&&<b>${a.value.toLocaleString()}<small className="tc-value-label">{a.valueLabel}</small></b>}</div><small>{a.detail}</small><p className="tc-muted">{a.note}</p><a href={a.url} target="_blank" rel="noreferrer">Review in Torn ↗</a></div>)}
              {advice.some(a=>a.priority<60)&&<details className="tc-advanced"><summary>More bank, stock, travel &amp; shop scenarios</summary>{advice.filter(a=>a.priority<60).map(a=><div className="tc-advice" key={a.id}><div className="tc-items-heading"><strong>{a.title}</strong>{a.value!==undefined&&<b>${a.value.toLocaleString()}<small className="tc-value-label">{a.valueLabel}</small></b>}</div><small>{a.detail}</small><p className="tc-muted">{a.note}</p><a href={a.url} target="_blank" rel="noreferrer">Review in Torn ↗</a></div>)}</details>}
              {!advice.length&&<p className="tc-muted">{autoLoading?"Loading financial data…":"No verified opportunities available with current data."}</p>}
              <details className="tc-advanced"><summary>Optional scenario calculator</summary>
              <div className="tc-plan-editor"><b>Live item-market spread</b><input className="tc-input" type="number" min="1" value={advisorItemId} onChange={e=>setAdvisorItemId(e.target.value)} placeholder="Torn item ID"/><input className="tc-input" type="number" min="0" value={advisorBuyCost} onChange={e=>setAdvisorBuyCost(e.target.value)} placeholder="Your buy cost per item"/><input className="tc-input" type="number" min="1" value={advisorQuantity} onChange={e=>setAdvisorQuantity(e.target.value)} placeholder="Quantity"/><input className="tc-input" type="number" min="0" value={advisorFees} onChange={e=>setAdvisorFees(e.target.value)} placeholder="Total fees"/><input className="tc-input" type="number" min="0" value={advisorHours} onChange={e=>setAdvisorHours(e.target.value)} placeholder="Hours committed"/><button className="tc-primary" onClick={()=>void quoteAndAddTradingOpportunity()} disabled={!connected||marketLoadingId!==undefined}>{marketLoadingId!==undefined?"Quoting…":"Fetch market quote & compare"}</button></div>
              <div className="tc-plan-summary"><div><small>Travel status</small><strong>{typeof travel?.destination==="string"?travel.destination:"Unknown"}</strong></div><div><small>Travel inventory</small><strong>{selectionData.travelinventory===undefined?"Not synced":"Synced · inspect details"}</strong></div><div><small>Stock holdings</small><strong>{selectionData.stocks===undefined?"Not synced":"Synced · inspect details"}</strong></div></div>
              <div className="tc-plan-editor"><input className="tc-input" value={moneyName} onChange={e=>setMoneyName(e.target.value)} placeholder="Opportunity"/><select className="tc-input" value={moneyKind} onChange={e=>setMoneyKind(e.target.value as OpportunityKind)}><option value="bank">Bank</option><option value="stock">Stocks</option><option value="travel">Travel</option><option value="trading">Item trading</option></select><select className="tc-input" value={moneyRisk} onChange={e=>setMoneyRisk(e.target.value as "low"|"medium"|"high")}><option value="low">Low risk</option><option value="medium">Medium risk</option><option value="high">High risk</option></select><input className="tc-input" type="number" min="0" value={moneyPrincipal} onChange={e=>setMoneyPrincipal(e.target.value)} placeholder="Capital"/><input className="tc-input" type="number" value={moneyReturn} onChange={e=>setMoneyReturn(e.target.value)} placeholder="Gross return"/><input className="tc-input" type="number" min="0" value={moneyFees} onChange={e=>setMoneyFees(e.target.value)} placeholder="Fees"/><input className="tc-input" type="number" min="0" value={moneyHours} onChange={e=>setMoneyHours(e.target.value)} placeholder="Hours"/><button className="tc-primary" onClick={()=>{if(!moneyName.trim())return;void saveManual({money:[...moneyOpportunities,{id:crypto.randomUUID(),name:moneyName.trim(),kind:moneyKind,principal:Number(moneyPrincipal),grossReturn:Number(moneyReturn),fees:Number(moneyFees),hours:Number(moneyHours),risk:moneyRisk,updatedAt:Date.now(),source:"manual"}]}).then(ok=>{if(ok)setMoneyName("");});}}>Compare</button></div>
              {compareMoneyOpportunities(moneyOpportunities,clockNow).map(o=><div className="tc-history-row" key={o.id}><strong>{o.name} · {o.kind}</strong><small>Net: {"$"+o.netProfit.toLocaleString()} · ROI {o.roiPercent.toFixed(2)}% · {"$"+o.profitPerHour.toFixed(2)}/hour · {o.freshness} · {o.uncertainty} uncertainty</small></div>)}</details></div>
          ) : null}
          {profileMessage&&<p role="status" className="tc-section-warning">{profileMessage}</p>}{syncFault&&tab!=="settings"&&<p role="status" className="tc-section-warning">{syncFault}</p>}
          {error && <div className="tc-error" role="alert">{error}</div>}
          {reminderMessage && <p className="tc-muted">{reminderMessage}</p>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
          </div></div></div>
        </section>
      )}
    </aside>
  </>);
}

