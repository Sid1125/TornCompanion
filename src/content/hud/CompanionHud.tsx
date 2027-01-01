import React, { useEffect, useMemo, useState } from "react";
import { buildDashboardSnapshot, formatDuration, remainingCooldownSeconds, type DashboardSnapshot } from "../../api/dashboard";
import { calculateJumpPlan } from "../../api/jump-planner";
import { summarizeInventory } from "../../api/inventory";
import { findVerifiedHappyItem } from "../../api/happy-items";
import { calculateHappyJump } from "../../api/happy-jump";
import { summarizeMarketPrice, type MarketPriceSummary } from "../../api/market";
import { summarizeTraining, trainingStatsRecord } from "../../api/training";
import { summarizeFinance } from "../../api/finance";
import { calculateGoalProgress } from "../../api/progress";
import { getSymGoal, listJumpHistory, listTrainingSnapshots, saveFinanceSnapshot, saveJumpHistory, saveSymGoal, saveTrainingSnapshot, type JumpHistoryRecord, type SymGoalRecord } from "../../shared/database";

type ApiSection = { ok: true; data: unknown } | { ok: false; error: string };
type ApiReply = {
  ok: boolean;
  connected?: boolean;
  error?: string;
  updatedAt?: number;
  data?: { basic: ApiSection; bars: ApiSection; cooldowns: ApiSection };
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

function BarCard({ label, metric }: { label: string; metric?: DashboardSnapshot["bars"]["energy"] }) {
  return (
    <div className="tc-bar-card">
      <div className="tc-bar-heading"><strong>{label}</strong><span>{metric ? `${metric.current.toLocaleString()} / ${metric.maximum.toLocaleString()}` : "Unavailable"}</span></div>
      <div className="tc-progress-track"><div style={{ width: metric ? `${metric.percent}%` : "0%" }} /></div>
      <small>{metric ? `${metric.percent}%` : "No recognized value in this API response"}</small>
    </div>
  );
}

function SectionError({ label, section }: { label: string; section?: ApiSection }) {
  if (!section || section.ok) return null;
  return <div className="tc-section-warning"><strong>{label}</strong>: {section.error}</div>;
}

export function CompanionHud() {
  const [expanded, setExpanded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>();
  const [sections, setSections] = useState<ApiReply["data"]>();
  const [updatedAt, setUpdatedAt] = useState<number>();
  const [clockNow, setClockNow] = useState(Date.now());
  const [tab, setTab] = useState<"home" | "jump" | "inventory" | "training" | "finance" | "progress">("home");
  const [inventoryCategory, setInventoryCategory] = useState("Candy");
  const [inventoryData, setInventoryData] = useState<unknown>();
  const [inventoryUpdatedAt, setInventoryUpdatedAt] = useState<number>();
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [marketQuotes, setMarketQuotes] = useState<Record<number, MarketPriceSummary>>({});
  const [marketLoadingId, setMarketLoadingId] = useState<number>();
  const [happyTarget, setHappyTarget] = useState(10000);
  const [happyMultiplier, setHappyMultiplier] = useState(1);
  const [ecstasyEnabled, setEcstasyEnabled] = useState(false);
  const [selectionData, setSelectionData] = useState<Record<string, unknown>>({});
  const [selectionErrors, setSelectionErrors] = useState<Record<string, string>>({});
  const [extraLoading, setExtraLoading] = useState(false);
  const [jumpHistory, setJumpHistory] = useState<JumpHistoryRecord[]>([]);
  const [symGoal, setSymGoalState] = useState<SymGoalRecord>({ id: "sym-ii-benefit", label: "SYM II benefit", current: 0, target: 300000000, updatedAt: Date.now(), notes: "Manually tracked goal; confirm the exact in-game requirement." });
  const [symCurrentInput, setSymCurrentInput] = useState("0");
  const [symTargetInput, setSymTargetInput] = useState("300000000");
  const [trainingHistoryCount, setTrainingHistoryCount] = useState(0);
  const [presets, setPresets] = useState<Preset[]>(DEFAULT_PRESETS);
  const [selectedPreset, setSelectedPreset] = useState("standard");
  const [progress, setProgress] = useState<JumpProgress>({ presetId: "standard", checked: [], updatedAt: Date.now() });
  const [newName, setNewName] = useState("");

  useEffect(() => {
    send({ type: "COMPANION_GET_STATUS" }).then(r => setConnected(Boolean(r.connected))).catch(() => setConnected(false));
    void listJumpHistory().then(setJumpHistory).catch(() => undefined);
    void getSymGoal().then(goal => { if (goal) { setSymGoalState(goal); setSymCurrentInput(String(goal.current)); setSymTargetInput(String(goal.target)); } }).catch(() => undefined);
    void listTrainingSnapshots().then(rows => setTrainingHistoryCount(rows.length)).catch(() => undefined);
    chrome.storage.sync.get("jumpPresets").then(result => {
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
        void chrome.storage.sync.set({ jumpPresets: normalized });
      }
    });
    chrome.storage.local.get("activeJump").then(result => {
      if (result.activeJump) {
        setProgress(result.activeJump);
        setSelectedPreset(result.activeJump.presetId);
      }
    });
  }, []);

  async function persistProgress(next: JumpProgress) {
    setProgress(next);
    await chrome.storage.local.set({ activeJump: next });
  }

  function updatePreset(patch: Partial<Preset>) {
    if (!activePreset) return;
    setPresets(current => current.map(p => p.id === activePreset.id ? { ...p, ...patch } : p));
  }

  async function savePresetEdits(next = presets) {
    try { await chrome.storage.sync.set({ jumpPresets: next }); }
    catch { setError("Could not save preset. Chrome Sync storage may be full."); }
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
    const result = await send({ type: "COMPANION_SET_KEY", key: apiKey });
    if (!result.ok) {
      setError(result.error ?? "Could not save API key.");
      return;
    }
    setApiKey("");
    setConnected(true);
    await refresh();
  }

  async function disconnect() {
    await send({ type: "COMPANION_CLEAR_KEY" });
    setConnected(false);
    setSnapshot(undefined);
    setSections(undefined);
    setUpdatedAt(undefined);
    setError("");
  }

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const result = await send({ type: "COMPANION_REFRESH" });
      if (!result.ok || !result.data) {
        if (result.connected === false) setConnected(false);
        throw new Error(result.error ?? "Refresh failed.");
      }

      setSections(result.data);
      const basic = result.data.basic.ok ? result.data.basic.data : {};
      const bars = result.data.bars.ok ? result.data.bars.data : {};
      const cooldowns = result.data.cooldowns.ok ? result.data.cooldowns.data : {};
      setUpdatedAt(result.updatedAt);
      setSnapshot(buildDashboardSnapshot(basic, bars, cooldowns, result.updatedAt));
      setConnected(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh Torn data.");
    } finally {
      setLoading(false);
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
      setInventoryUpdatedAt(result.updatedAt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load inventory.");
    } finally {
      setInventoryLoading(false);
    }
  }

  async function loadMarketQuote(itemId: number) {
    setMarketLoadingId(itemId);
    setError("");
    try {
      const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_MARKET_PRICE", itemId });
      if (!result.ok) throw new Error(result.error ?? "Market quote unavailable.");
      setMarketQuotes(current => ({ ...current, [itemId]: summarizeMarketPrice(result.data) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load market quote.");
    } finally {
      setMarketLoadingId(undefined);
    }
  }

  async function loadSelection(selection: string): Promise<unknown | undefined> {
    const result = await send<ApiReply & { data?: unknown }>({ type: "COMPANION_SELECTION", selection });
    if (!result.ok) {
      if (result.connected === false) setConnected(false);
      setSelectionErrors(current => ({ ...current, [selection]: result.error ?? "Selection unavailable." }));
      return undefined;
    }
    setSelectionErrors(current => { const next = { ...current }; delete next[selection]; return next; });
    setSelectionData(current => ({ ...current, [selection]: result.data }));
    return result.data;
  }

  async function loadTraining() {
    setExtraLoading(true);
    try {
      const battlestats = await loadSelection("battlestats");
      const gym = await loadSelection("gym");
      await loadSelection("jobpoints");
      if (battlestats !== undefined || gym !== undefined) {
        const summary = summarizeTraining(battlestats, gym);
        await saveTrainingSnapshot({
          id: crypto.randomUUID(), capturedAt: Date.now(), source: "torn-api",
          stats: trainingStatsRecord(summary), gymName: summary.gymName, gymDots: summary.gymDots
        });
        setTrainingHistoryCount(count => count + 1);
      }
    } finally { setExtraLoading(false); }
  }

  async function loadFinance() {
    setExtraLoading(true);
    try {
      const money = await loadSelection("money");
      const networth = await loadSelection("networth");
      const stocks = await loadSelection("stocks");
      await saveFinanceSnapshot({ id: crypto.randomUUID(), capturedAt: Date.now(), source: "torn-api", money, networth, stocks });
    } finally { setExtraLoading(false); }
  }

  async function recordJumpResult() {
    if (!activePreset) return;
    const record: JumpHistoryRecord = {
      id: crypto.randomUUID(), createdAt: Date.now(), presetName: activePreset.name,
      energyBefore: activePreset.currentEnergy, energyAfter: snapshot?.bars.energy?.current,
      happyBefore: snapshot?.bars.happy?.current ?? 0, targetHappy: happyTarget,
      projectedHappy: happyPlan.projectedHappyAfterEcstasy,
      estimatedSpend: happyPlan.totalCost + (planSummary?.totalCost ?? 0), notes: activePreset.notes
    };
    await saveJumpHistory(record);
    setJumpHistory(await listJumpHistory());
  }

  async function persistSymGoal() {
    const next: SymGoalRecord = {
      ...symGoal, current: Math.max(0, Number(symCurrentInput) || 0),
      target: Math.max(0, Number(symTargetInput) || 0), updatedAt: Date.now()
    };
    await saveSymGoal(next);
    setSymGoalState(next);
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
      await chrome.storage.sync.set({ jumpPresets: next });
    } catch {
      setError("Could not sync preset. Chrome Sync storage may be full.");
    }
  }

  const activePreset = useMemo(() => presets.find(p => p.id === selectedPreset) ?? presets[0], [presets, selectedPreset]);
  const checkedCount = progress.presetId === selectedPreset ? progress.checked.length : 0;
  const planSummary = activePreset ? calculateJumpPlan(activePreset) : undefined;
  const happyInventory = summarizeInventory(inventoryData).flatMap(item => {
    const known = findVerifiedHappyItem(item.name);
    if (!known || !item.id) return [];
    return [{
      itemId: item.id, name: item.name, happyGain: known.baseHappy,
      ownedQuantity: item.quantity ?? 0,
      unitPrice: marketQuotes[item.id]?.lowestListingPrice ?? 0,
      source: "verified-game-reference" as const
    }];
  });
  const happyPlan = calculateHappyJump({
    currentHappy: snapshot?.bars.happy?.current ?? 0,
    targetHappy: happyTarget, ecstasyEnabled, happyMultiplier, items: happyInventory
  });
  const playerLabel = snapshot?.player.name
    ? `${snapshot.player.name}${snapshot.player.level !== undefined ? ` · Level ${snapshot.player.level}` : ""}`
    : "Player details unavailable";

  return (
    <aside className="tc-hud" aria-label="Torn Companion">
      <button className="tc-pill" onClick={() => setExpanded(v => !v)} style={{ pointerEvents: "auto" }}>
        <span className={connected ? "tc-dot tc-dot-live" : "tc-dot"} /> TORN COMPANION <span aria-hidden>{expanded ? "⌃" : "⌄"}</span>
      </button>
      {expanded && (
        <section className="tc-panel" style={{ pointerEvents: "auto" }}>
          <header>
            <div><strong>Companion</strong><div className="tc-muted">In-game assistant · v0.4.0</div></div>
            <button className="tc-icon-button" onClick={() => setShowSettings(v => !v)} aria-label="Settings">⚙</button>
          </header>

          <nav className="tc-tabs">
            <button className={tab === "home" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("home")}>Overview</button>
            <button className={tab === "jump" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("jump")}>Jump planner</button>
            <button className={tab === "inventory" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("inventory")}>Inventory</button>
            <button className={tab === "training" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("training")}>Training</button>
            <button className={tab === "finance" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("finance")}>Finance</button>
            <button className={tab === "progress" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("progress")}>Progress</button>
          </nav>

          {showSettings && (
            <div className="tc-settings">
              <strong>Torn API connection</strong>
              <div className="tc-disclosure">
                <b>Data & key use</b>
                <p>Your API key is stored in Chrome session storage and sent only to the official Torn API. Jump history, training/finance snapshots and goal progress are stored locally in IndexedDB; preferences and compact presets use Chrome Sync. No Companion backend or analytics receives your data. API calls occur only after you request a refresh, inventory load, selection or market quote.</p>
              </div>
              {!connected && <input className="tc-input" type="password" autoComplete="off" placeholder="Paste 16-character API key" value={apiKey} onChange={e => setApiKey(e.target.value)} />}
              <div className="tc-actions">
                {!connected
                  ? <button className="tc-primary" onClick={connect} disabled={apiKey.trim().length !== 16}>Connect</button>
                  : <button className="tc-secondary" onClick={disconnect}>Disconnect</button>}
                <a href="https://www.torn.com/preferences.php#tab=api" target="_blank" rel="noreferrer">Manage API key ↗</a>
              </div>
            </div>
          )}

          {tab === "home" ? (
            <>
              <div className="tc-status-row">
                <span className={connected ? "tc-status tc-status-on" : "tc-status"}>{connected ? "API key stored for this session" : "Not connected"}</span>
                <button className="tc-secondary" onClick={refresh} disabled={!connected || loading}>{loading ? "Loading…" : "Refresh"}</button>
              </div>

              {snapshot && (
                <div className="tc-dashboard">
                  <div className="tc-player-card">
                    <div><small>ACCOUNT</small><strong>{playerLabel}</strong></div>
                    {snapshot.player.status && <span>{snapshot.player.status}</span>}
                  </div>
                  <div className="tc-section-title">Bars</div>
                  <div className="tc-bars-grid">
                    <BarCard label="Energy" metric={snapshot.bars.energy} />
                    <BarCard label="Nerve" metric={snapshot.bars.nerve} />
                    <BarCard label="Happy" metric={snapshot.bars.happy} />
                    <BarCard label="Life" metric={snapshot.bars.life} />
                  </div>
                  <div className="tc-section-title">Cooldowns <small>Live estimate from last refresh</small></div>
                  <div className="tc-cooldown-grid">
                    {(["drug", "medical", "booster"] as const).map(key => (
                      <div className="tc-cooldown-card" key={key}>
                        <small>{key[0].toUpperCase() + key.slice(1)}</small>
                        <strong>{snapshot.cooldowns[key] && updatedAt ? formatDuration(remainingCooldownSeconds(snapshot.cooldowns[key]!.seconds, updatedAt, clockNow)) : "Unavailable"}</strong>
                      </div>
                    ))}
                  </div>
                  {snapshot.player.name === undefined && <SectionError label="Basic" section={sections?.basic} />}
                  <SectionError label="Bars" section={sections?.bars} />
                  <SectionError label="Cooldowns" section={sections?.cooldowns} />
                  <div className="tc-data-heading">Updated {updatedAt ? new Date(updatedAt).toLocaleTimeString() : "—"}</div>
                  <details className="tc-raw-data">
                    <summary>Inspect raw API responses</summary>
                    {sections?.basic?.ok && <details><summary>Basic</summary><pre>{pretty(sections.basic.data)}</pre></details>}
                    {sections?.bars?.ok && <details><summary>Bars</summary><pre>{pretty(sections.bars.data)}</pre></details>}
                    {sections?.cooldowns?.ok && <details><summary>Cooldowns</summary><pre>{pretty(sections.cooldowns.data)}</pre></details>}
                  </details>
                </div>
              )}

              {!snapshot && (
                <div className="tc-grid">
                  <div className="tc-card"><small>Account data</small><b>{connected ? "Refresh to load" : "Connect API"}</b></div>
                  <div className="tc-card"><small>Jump plan</small><b>{activePreset?.name ?? "Not configured"}</b></div>
                  <div className="tc-card"><small>Checklist</small><b>{checkedCount}/{STEPS.length} completed</b></div>
                  <div className="tc-card"><small>SYM goal</small><b>Coming next</b></div>
                </div>
              )}
            </>
          ) : tab === "jump" ? (
            <div className="tc-jump">
              <label className="tc-label">Saved jump preset</label>
              <select className="tc-input" value={selectedPreset} onChange={e => {
                setSelectedPreset(e.target.value);
                void persistProgress({ presetId: e.target.value, checked: [], updatedAt: Date.now() });
              }}>
                {presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {activePreset && (
                <div className="tc-plan-editor">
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
                  <p className="tc-muted">Energy estimate remains manual. Gameplay actions are never automated.</p>
                  <div className="tc-happy-planner">
                    <div className="tc-items-heading"><strong>Happy jump planner</strong><button className="tc-secondary" onClick={() => { setTab("inventory"); if (!inventoryData) void loadInventory(); }}>Inventory</button></div>
                    <div className="tc-plan-input-grid">
                      <label className="tc-label">Target happiness
                        <input className="tc-input" type="number" min="0" max="99999" value={happyTarget} onChange={e => setHappyTarget(Math.min(99999, Math.max(0, Number(e.target.value) || 0)))} />
                      </label>
                      <label className="tc-label">Confirmed multiplier
                        <select className="tc-input" value={happyMultiplier} onChange={e => setHappyMultiplier(Number(e.target.value))}>
                          <option value="1">Base effects (×1)</option>
                          <option value="1.5">Faction candy bonus (×1.5)</option>
                          <option value="2">Book bonus (×2)</option>
                          <option value="3">Event bonus (×3)</option>
                          <option value="3">Faction + book (×3)</option>
                          <option value="4.5">Faction + event (×4.5)</option>
                          <option value="9">Faction + book + event (×9)</option>
                        </select>
                      </label>
                    </div>
                    <label className="tc-step"><input type="checkbox" checked={ecstasyEnabled} onChange={e => setEcstasyEnabled(e.target.checked)} /><span>Model optional Ecstasy doubling (manual action; check cooldown and overdose risk)</span></label>
                    <div className="tc-plan-summary">
                      <div><small>Happy required before Ecstasy</small><strong>{happyPlan.happyRequiredBeforeEcstasy.toLocaleString()}</strong></div>
                      <div><small>Projected final happy</small><strong>{happyPlan.projectedHappyAfterEcstasy.toLocaleString()}</strong></div>
                      <div><small>Estimated purchase cost</small><strong>{'
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: `${checkedCount / STEPS.length * 100}%` }} /></div>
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
            </div>
          ) : (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Load one category on demand. Torn caches inventory responses for 15 minutes; this is not part of the dashboard refresh.</p>
              <label className="tc-label">Torn inventory category
                <input className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)} placeholder="Enter a category supported by Torn" />
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading || !inventoryCategory.trim()}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCategory} · Updated {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => {
                        const known = findVerifiedHappyItem(item.name);
                        const quote = item.id ? marketQuotes[item.id] : undefined;
                        return (
                          <div className="tc-inventory-row" key={item.id ?? item.name + index}>
                            <div><strong>{item.name}</strong><small>{known ? known.baseHappy + " base happy" : "No verified happy effect"}</small></div>
                            <span>{item.quantity === undefined ? "Qty unavailable" : "×" + item.quantity.toLocaleString()}</span>
                            {known && item.id && <button className="tc-secondary" onClick={() => void loadMarketQuote(item.id!)} disabled={marketLoadingId === item.id}>{marketLoadingId === item.id ? "…" : quote?.lowestListingPrice ? "$" + quote.lowestListingPrice.toLocaleString() : "Quote"}</button>}
                          </div>
                        );
                      })}
                    </div>
                  ) : <p className="tc-muted">The response was received, but its item rows did not match the current display adapter. Inspect the raw response below; no quantities have been guessed.</p>}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          ) : tab === "training" ? (
            <div className="tc-module">
              <div className="tc-items-heading"><strong>Training dashboard</strong><button className="tc-primary" onClick={() => void loadTraining()} disabled={!connected || extraLoading}>{extraLoading ? "Loading…" : "Refresh training data"}</button></div>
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
              <p className="tc-muted">{trainingHistoryCount} local training snapshots saved. Deltas are only calculated between snapshots captured by this extension.</p>
            </div>
          ) : tab === "finance" ? (
            <div className="tc-module">
              <div className="tc-items-heading"><strong>Financial dashboard</strong><button className="tc-primary" onClick={() => void loadFinance()} disabled={!connected || extraLoading}>{extraLoading ? "Loading…" : "Refresh finances"}</button></div>
              <p className="tc-muted">Wallet, bank, networth and stock data are read-only. Some selections require Limited access.</p>
              {(() => {
                const summary = summarizeFinance(selectionData.money, selectionData.networth);
                return <div className="tc-plan-summary">
                  <div><small>Wallet</small><strong>{summary.wallet === undefined ? "Unavailable" : "$" + summary.wallet.toLocaleString()}</strong></div>
                  <div><small>Bank</small><strong>{summary.bank === undefined ? "Unavailable" : "$" + summary.bank.toLocaleString()}</strong></div>
                  <div><small>Points</small><strong>{summary.points === undefined ? "Unavailable" : summary.points.toLocaleString()}</strong></div>
                  <div><small>Networth</small><strong>{summary.networthTotal === undefined ? "Unavailable" : "$" + summary.networthTotal.toLocaleString()}</strong></div>
                  <div><small>Stock market value</small><strong>{summary.stockMarketValue === undefined ? "Unavailable" : "$" + summary.stockMarketValue.toLocaleString()}</strong></div>
                </div>;
              })()}
              {["money", "networth", "stocks"].map(key => selectionErrors[key] && <div className="tc-section-warning" key={key}>{key}: {selectionErrors[key]}</div>)}
              <details className="tc-raw-data"><summary>Inspect financial API data</summary>{["money", "networth", "stocks"].map(key => selectionData[key] !== undefined && <details key={key}><summary>{key}</summary><pre>{pretty(selectionData[key])}</pre></details>)}</details>
            </div>
          ) : (
            <div className="tc-module">
              <strong>Progress & history</strong>
              <div className="tc-plan-editor">
                <b>SYM II benefit goal</b>
                <p className="tc-muted">Manual tracker: enter the amount you have and the verified in-game target. The extension does not infer faction or stock upgrade requirements.</p>
                <label className="tc-label">Current amount<input className="tc-input" type="number" min="0" value={symCurrentInput} onChange={e => setSymCurrentInput(e.target.value)} /></label>
                <label className="tc-label">Target amount<input className="tc-input" type="number" min="0" value={symTargetInput} onChange={e => setSymTargetInput(e.target.value)} /></label>
                <div className="tc-progress-track"><div style={{ width: calculateGoalProgress(symGoal.current, symGoal.target).percent + "%" }} /></div>
                <div className="tc-data-heading"><span>{calculateGoalProgress(symGoal.current, symGoal.target).percent}% complete</span><span>{calculateGoalProgress(symGoal.current, symGoal.target).remaining.toLocaleString()} remaining</span></div>
                <button className="tc-primary" onClick={() => void persistSymGoal()}>Save SYM II progress</button>
              </div>
              <div className="tc-items-heading"><strong>Jump history</strong><span>{jumpHistory.length} records</span></div>
              {jumpHistory.length === 0 ? <p className="tc-muted">No jump results recorded yet. Use “Record jump result” in the planner after a session.</p> : jumpHistory.slice(0, 20).map(row => (
                <div className="tc-history-row" key={row.id}>
                  <strong>{row.presetName}</strong>
                  <span>{new Date(row.createdAt).toLocaleString()}</span>
                  <small>{'Energy ' + row.energyBefore.toLocaleString() + ' → ' + (row.energyAfter === undefined ? '—' : row.energyAfter.toLocaleString()) + ' · Happy target ' + row.targetHappy.toLocaleString() + ' · Est. spend  <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
}{happyPlan.totalCost.toLocaleString()}</strong></div>
                      <div><small>Plan status</small><strong className={happyPlan.feasible ? "tc-budget-ok" : "tc-budget-over"}>{happyPlan.feasible ? "Priced plan" : "Needs items / quotes"}</strong></div>
                    </div>
                    {happyPlan.lines.map(line => (
                      <div className="tc-happy-line" key={line.itemId}>
                        <span>{line.name}</span>
                        <span>{'Own ' + line.quantityOwnedUsed + ' · Buy ' + line.quantityToBuy}</span>
                        <span>{line.priceKnown ? '
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: `${checkedCount / STEPS.length * 100}%` }} /></div>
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
            </div>
          ) : (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Load one category on demand. Torn caches inventory responses for 15 minutes; this is not part of the dashboard refresh.</p>
              <label className="tc-label">Torn inventory category
                <input className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)} placeholder="Enter a category supported by Torn" />
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading || !inventoryCategory.trim()}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCategory} · Updated {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => (
                        <div className="tc-inventory-row" key={item.id ?? `${item.name}-${index}`}>
                          <strong>{item.name}</strong>
                          <span>{item.quantity === undefined ? "Qty unavailable" : `×${item.quantity.toLocaleString()}`}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="tc-muted">The response was received, but its item rows did not match the current display adapter. Inspect the raw response below; no quantities have been guessed.</p>}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
 + line.subtotal.toLocaleString() : "Price needed"}</span>
                      </div>
                    ))}
                    {happyPlan.warnings.map(warning => <p className="tc-muted" key={warning}>{warning}</p>)}
                    {!inventoryData && <button className="tc-primary" onClick={() => { setTab("inventory"); void loadInventory(); }} disabled={!connected || inventoryLoading}>Load inventory to plan</button>}
                    <button className="tc-primary" onClick={() => void recordJumpResult()}>Record jump result</button>
                    <p className="tc-muted">Happy item effects are sourced from the Torn wiki. Multipliers are selectable assumptions; confirm your faction, book, event and company modifiers. Market prices are fetched only when you request a quote.</p>
                  </div>
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: `${checkedCount / STEPS.length * 100}%` }} /></div>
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
            </div>
          ) : (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Load one category on demand. Torn caches inventory responses for 15 minutes; this is not part of the dashboard refresh.</p>
              <label className="tc-label">Torn inventory category
                <input className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)} placeholder="Enter a category supported by Torn" />
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading || !inventoryCategory.trim()}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCategory} · Updated {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => (
                        <div className="tc-inventory-row" key={item.id ?? `${item.name}-${index}`}>
                          <strong>{item.name}</strong>
                          <span>{item.quantity === undefined ? "Qty unavailable" : `×${item.quantity.toLocaleString()}`}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="tc-muted">The response was received, but its item rows did not match the current display adapter. Inspect the raw response below; no quantities have been guessed.</p>}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
 + row.estimatedSpend.toLocaleString()}</small>
                </div>
              ))}
            </div>
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
}{happyPlan.totalCost.toLocaleString()}</strong></div>
                      <div><small>Plan status</small><strong className={happyPlan.feasible ? "tc-budget-ok" : "tc-budget-over"}>{happyPlan.feasible ? "Priced plan" : "Needs items / quotes"}</strong></div>
                    </div>
                    {happyPlan.lines.map(line => (
                      <div className="tc-happy-line" key={line.itemId}>
                        <span>{line.name}</span>
                        <span>{'Own ' + line.quantityOwnedUsed + ' · Buy ' + line.quantityToBuy}</span>
                        <span>{line.priceKnown ? '
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: `${checkedCount / STEPS.length * 100}%` }} /></div>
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
            </div>
          ) : (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Load one category on demand. Torn caches inventory responses for 15 minutes; this is not part of the dashboard refresh.</p>
              <label className="tc-label">Torn inventory category
                <input className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)} placeholder="Enter a category supported by Torn" />
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading || !inventoryCategory.trim()}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCategory} · Updated {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => (
                        <div className="tc-inventory-row" key={item.id ?? `${item.name}-${index}`}>
                          <strong>{item.name}</strong>
                          <span>{item.quantity === undefined ? "Qty unavailable" : `×${item.quantity.toLocaleString()}`}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="tc-muted">The response was received, but its item rows did not match the current display adapter. Inspect the raw response below; no quantities have been guessed.</p>}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
 + line.subtotal.toLocaleString() : "Price needed"}</span>
                      </div>
                    ))}
                    {happyPlan.warnings.map(warning => <p className="tc-muted" key={warning}>{warning}</p>)}
                    {!inventoryData && <button className="tc-primary" onClick={() => { setTab("inventory"); void loadInventory(); }} disabled={!connected || inventoryLoading}>Load inventory to plan</button>}
                    <p className="tc-muted">Happy item effects are sourced from the Torn wiki. Multipliers are selectable assumptions; confirm your faction, book, event and company modifiers. Market prices are fetched only when you request a quote.</p>
                  </div>
                </div>
              )}
              <div className="tc-progress-label"><strong>Jump checklist</strong><span>{checkedCount}/{STEPS.length}</span></div>
              <div className="tc-progress-track"><div style={{ width: `${checkedCount / STEPS.length * 100}%` }} /></div>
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
            </div>
          ) : (
            <div className="tc-inventory">
              <strong>Read-only inventory</strong>
              <p className="tc-muted">Load one category on demand. Torn caches inventory responses for 15 minutes; this is not part of the dashboard refresh.</p>
              <label className="tc-label">Torn inventory category
                <input className="tc-input" value={inventoryCategory} onChange={e => setInventoryCategory(e.target.value)} placeholder="Enter a category supported by Torn" />
              </label>
              <button className="tc-primary" onClick={() => void loadInventory()} disabled={!connected || inventoryLoading || !inventoryCategory.trim()}>
                {inventoryLoading ? "Loading inventory…" : "Load inventory"}
              </button>
              {inventoryData !== undefined && (
                <>
                  <div className="tc-data-heading">Category: {inventoryCategory} · Updated {inventoryUpdatedAt ? new Date(inventoryUpdatedAt).toLocaleTimeString() : "—"}</div>
                  {summarizeInventory(inventoryData).length > 0 ? (
                    <div className="tc-inventory-list">
                      {summarizeInventory(inventoryData).map((item, index) => (
                        <div className="tc-inventory-row" key={item.id ?? `${item.name}-${index}`}>
                          <strong>{item.name}</strong>
                          <span>{item.quantity === undefined ? "Qty unavailable" : `×${item.quantity.toLocaleString()}`}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="tc-muted">The response was received, but its item rows did not match the current display adapter. Inspect the raw response below; no quantities have been guessed.</p>}
                  <details className="tc-raw-data">
                    <summary>Inspect raw inventory response</summary>
                    <pre>{pretty(inventoryData)}</pre>
                  </details>
                </>
              )}
            </div>
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
