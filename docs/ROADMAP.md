> Historical planning reference. For current RC1 behavior and remaining acceptance gates, see [Development Status](DEVELOPMENT_STATUS.md) and [Real Account Test Plan](REAL_ACCOUNT_TEST_PLAN.md).

# Development Roadmap

## Phase 0 — Validation
- Verify API v2 fields, selections and access levels.
- Review current Torn scripting rules.
- Define field catalogue and polling budget.
- Confirm extension injection and supported routes.

## Phase 1 — In-game foundation
- Manifest V3 build pipeline.
- Content script and persistent HUD mount.
- Expandable workspace shell.
- Message contracts between content script and service worker.
- Sync, session and IndexedDB storage adapters.

## Phase 2 — Happy Jump Assistant
- Preset editor and jump state machine.
- Inventory-aware happiness catalogue and on-demand market quotes.
- Minimum-cost purchase planning with owned inventory first.
- Energy preparation estimator and verified happiness calculations.
- User-requested local cooldown reminders.
- IndexedDB jump history.

## Phase 3 — Training Companion
- Battle-stat, gym and job-point API snapshots.
- Observed stat deltas between snapshots.
- Gym and job point context.
- Progress projections.

## Phase 4 — Financial Companion
- Wallet, bank, points, networth and stock snapshots.
- Observed networth deltas.
- Jump expenditure history.
- SYM II manual goal and projections.

## Phase 5 — Contextual integration
- Add page-specific widgets only after compliance review.
- Gym, items, profile, job, stocks and bank surfaces.
- Graceful fallback when Torn changes its UI.

## Phase 6 — Analytics and release
- Jump autopsy and what-if simulator.
- Export/import.
- Performance and security review.
- Browser compatibility and release packaging.
