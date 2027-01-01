import React, { useEffect, useState } from "react";

type ApiReply = {
  ok: boolean;
  connected?: boolean;
  error?: string;
  updatedAt?: number;
  data?: { basic: unknown; bars: unknown; cooldowns: unknown };
};

function send<T extends ApiReply>(message: object): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

function pretty(value: unknown) {
  return JSON.stringify(value, null, 2) ?? String(value);
}

export function CompanionHud() {
  const [expanded, setExpanded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [snapshot, setSnapshot] = useState<ApiReply["data"]>();
  const [updatedAt, setUpdatedAt] = useState<number>();

  useEffect(() => {
    send({ type: "COMPANION_GET_STATUS" }).then(r => setConnected(Boolean(r.connected))).catch(() => setConnected(false));
  }, []);

  async function connect() {
    setError("");
    const result = await send({ type: "COMPANION_SET_KEY", key: apiKey });
    if (!result.ok) { setError(result.error ?? "Could not save API key."); return; }
    setApiKey("");
    setConnected(true);
    await refresh();
  }

  async function disconnect() {
    await send({ type: "COMPANION_CLEAR_KEY" });
    setConnected(false);
    setSnapshot(undefined);
    setUpdatedAt(undefined);
    setError("");
  }

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const result = await send({ type: "COMPANION_REFRESH" });
      if (!result.ok) throw new Error(result.error ?? "Refresh failed.");
      setSnapshot(result.data);
      setUpdatedAt(result.updatedAt);
      setConnected(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh Torn data.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="tc-hud" aria-label="Torn Companion">
      <button className="tc-pill" onClick={() => setExpanded(v => !v)} style={{ pointerEvents: "auto" }}>
        <span className={connected ? "tc-dot tc-dot-live" : "tc-dot"} /> TORN COMPANION <span aria-hidden>{expanded ? "⌃" : "⌄"}</span>
      </button>
      {expanded && (
        <section className="tc-panel" style={{ pointerEvents: "auto" }}>
          <header>
            <div><strong>Companion</strong><div className="tc-muted">In-game assistant · v0.1.0</div></div>
            <button className="tc-icon-button" onClick={() => setShowSettings(v => !v)} aria-label="Settings">⚙</button>
          </header>

          {showSettings && (
            <div className="tc-settings">
              <strong>Torn API connection</strong>
              <p className="tc-muted">Your key is held in Chrome's session storage and sent only to the official Torn API. It is not synced or sent to our servers.</p>
              {!connected && <input className="tc-input" type="password" inputMode="text" autoComplete="off" placeholder="Paste 16-character API key" value={apiKey} onChange={e => setApiKey(e.target.value)} />}
              <div className="tc-actions">
                {!connected ? <button className="tc-primary" onClick={connect} disabled={apiKey.trim().length !== 16}>Connect</button> : <button className="tc-secondary" onClick={disconnect}>Disconnect</button>}
                <a href="https://www.torn.com/preferences.php#tab=api" target="_blank" rel="noreferrer">Manage API key ↗</a>
              </div>
            </div>
          )}

          <div className="tc-status-row">
            <span className={connected ? "tc-status tc-status-on" : "tc-status"}>{connected ? "API key stored for this session" : "Not connected"}</span>
            <button className="tc-secondary" onClick={refresh} disabled={!connected || loading}>{loading ? "Loading…" : "Refresh"}</button>
          </div>

          {error && <div className="tc-error" role="alert">{error}</div>}

          {snapshot ? (
            <div className="tc-data">
              <div className="tc-data-heading">Latest API response <span>{updatedAt ? new Date(updatedAt).toLocaleTimeString() : ""}</span></div>
              <details><summary>Basic</summary><pre>{pretty(snapshot.basic)}</pre></details>
              <details><summary>Bars</summary><pre>{pretty(snapshot.bars)}</pre></details>
              <details><summary>Cooldowns</summary><pre>{pretty(snapshot.cooldowns)}</pre></details>
            </div>
          ) : (
            <div className="tc-grid">
              <div className="tc-card"><small>Energy</small><b>{connected ? "Refresh to load" : "Connect API"}</b></div>
              <div className="tc-card"><small>Cooldowns</small><b>{connected ? "Not loaded" : "Not connected"}</b></div>
              <div className="tc-card"><small>Jump plan</small><b>No active plan</b></div>
              <div className="tc-card"><small>SYM goal</small><b>Not configured</b></div>
            </div>
          )}
          <p className="tc-muted">Read-only integration. Gameplay actions remain manual.</p>
        </section>
      )}
    </aside>
  );
}