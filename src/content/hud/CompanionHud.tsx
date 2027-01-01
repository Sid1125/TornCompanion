import React, { useState } from "react";

export function CompanionHud() {
  const [expanded, setExpanded] = useState(false);
  return (
    <aside className="tc-hud" aria-label="Torn Companion">
      <button className="tc-pill" onClick={() => setExpanded(v => !v)} style={{ pointerEvents: "auto" }}>
        <span className="tc-dot" /> TORN COMPANION <span aria-hidden>⌄</span>
      </button>
      {expanded && (
        <section className="tc-panel" style={{ pointerEvents: "auto" }}>
          <header><strong>Companion</strong><span className="tc-muted">v0.1.0 · UI scaffold</span></header>
          <div className="tc-grid">
            <div className="tc-card"><small>Energy</small><b>Connect API</b></div>
            <div className="tc-card"><small>Cooldowns</small><b>Not loaded</b></div>
            <div className="tc-card"><small>Jump plan</small><b>No active plan</b></div>
            <div className="tc-card"><small>SYM goal</small><b>Not configured</b></div>
          </div>
          <p className="tc-muted">Placeholder UI — no live account data is connected yet.</p>
        </section>
      )}
    </aside>
  );
}