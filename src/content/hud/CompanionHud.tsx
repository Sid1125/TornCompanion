import React, { useEffect, useMemo, useState } from "react";
import { buildDashboardSnapshot, formatDuration, type DashboardSnapshot } from "../../api/dashboard";
import { calculateJumpPlan } from "../../api/jump-planner";

type ApiSection = { ok: true; data: unknown } | { ok: false; error: string };
type ApiReply = {
  ok: boolean;
  connected?: boolean;
  error?: string;
  updatedAt?: number;
  data?: { basic: ApiSection; bars: ApiSection; cooldowns: ApiSection };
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
  const [tab, setTab] = useState<"home" | "jump">("home");
  const [presets, setPresets] = useState<Preset[]>(DEFAULT_PRESETS);
  const [selectedPreset, setSelectedPreset] = useState("standard");
  const [progress, setProgress] = useState<JumpProgress>({ presetId: "standard", checked: [], updatedAt: Date.now() });
  const [newName, setNewName] = useState("");

  useEffect(() => {
    send({ type: "COMPANION_GET_STATUS" }).then(r => setConnected(Boolean(r.connected))).catch(() => setConnected(false));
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
      if (!result.ok || !result.data) throw new Error(result.error ?? "Refresh failed.");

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
            <div><strong>Companion</strong><div className="tc-muted">In-game assistant · v0.2.0</div></div>
            <button className="tc-icon-button" onClick={() => setShowSettings(v => !v)} aria-label="Settings">⚙</button>
          </header>

          <nav className="tc-tabs">
            <button className={tab === "home" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("home")}>Overview</button>
            <button className={tab === "jump" ? "tc-tab tc-tab-active" : "tc-tab"} onClick={() => setTab("jump")}>Jump planner</button>
          </nav>

          {showSettings && (
            <div className="tc-settings">
              <strong>Torn API connection</strong>
              <div className="tc-disclosure">
                <b>Data & key use</b>
                <p>Your API key is stored in Chrome session storage and sent only to the official Torn API. Account responses remain in this browser session; no Companion backend receives them. Requests are made only when you press Refresh.</p>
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
                  <div className="tc-section-title">Cooldowns <small>At last refresh</small></div>
                  <div className="tc-cooldown-grid">
                    {(["drug", "medical", "booster"] as const).map(key => (
                      <div className="tc-cooldown-card" key={key}>
                        <small>{key[0].toUpperCase() + key.slice(1)}</small>
                        <strong>{snapshot.cooldowns[key] ? formatDuration(snapshot.cooldowns[key]!.seconds) : "Unavailable"}</strong>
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
          ) : (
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
                  <p className="tc-muted">Manual estimate only. Prices and energy values are entered by you; this does not model item effects or happiness gains.</p>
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
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
}{planSummary?.totalCost.toLocaleString()}</strong></div>
                    <div><small>Items planned</small><strong>{planSummary?.itemCount.toLocaleString()}</strong></div>
                    <div><small>Budget remaining</small><strong className={planSummary?.withinBudget ? "tc-budget-ok" : "tc-budget-over"}>{'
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
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
}{planSummary?.remainingBudget.toLocaleString()}</strong></div>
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
                  <p className="tc-muted">Manual estimate only. Prices and energy values are entered by you; this does not model item effects or happiness gains.</p>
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
          )}
          {error && <div className="tc-error" role="alert">{error}</div>}
          <p className="tc-muted">Read-only API integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}
