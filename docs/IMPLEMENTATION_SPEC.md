> Historical planning reference. For current RC1 behavior and remaining acceptance gates, see [Development Status](DEVELOPMENT_STATUS.md) and [Real Account Test Plan](REAL_ACCOUNT_TEST_PLAN.md).

# Torn Companion — Implementation Specification

## Product direction

- Chrome Manifest V3 extension.
- Hybrid interface: persistent in-game HUD plus expandable workspace.
- Full companion scope, delivered incrementally.
- Assisted workflow: calculations, preparation, reminders and navigation; all gameplay actions remain manual.
- Local-first storage with sync for non-sensitive preferences and presets.

## Interface layers

1. Persistent HUD: account summary, jump status and reminders.
2. Contextual widgets: only add page-specific integrations after checking current Torn scripting rules; do not scrape page data in the background.
3. Workspace: Jump, Training, Inventory, Finances, Progression, Analytics and Settings.

## Storage

- chrome.storage.sync: small, non-sensitive preferences, theme, layout and compact jump presets.
- chrome.storage.session: API key held in memory for the current browser session.
- IndexedDB: jump history, training sessions, snapshots and analytics.
- Never sync API keys. Chrome Sync quotas make it unsuitable for secrets or large histories.
- Future cross-device history sync requires separately designed encryption, explicit consent and conflict handling.

## API

Use documented Torn API v2 endpoints only; current user inventory and market itemmarket endpoints are included in the supported API catalogue. Implement a typed adapter with schema validation, request deduplication, conservative polling and caching. Verify every field, selection and access level against current official documentation before enabling it. Respect current rate limits.

Candidate domains: profile, bars, cooldowns, personal stats, inventory, job points, merits, education, refills, stocks, money/net worth, travel, faction and company context where exposed and permitted.

## Modules

### V0.1
- Persistent HUD shell and expandable workspace.
- API key session input.
- Connection state and manual refresh.
- Jump preset CRUD.
- Guided jump checklist and state machine.
- Sourced happiness item catalogue, user-confirmed candy modifiers, market-aware minimum-cost happy calculation, energy cap estimate and cooldown calculations.
- Inventory and public item-market integration when permission/data is available.
- IndexedDB jump history, training/finance snapshots and SYM II manual goal tracker.
- SYM goal tracker using verified or manually entered values.
- Sync preferences and compact presets.

### Later
- Training and gym analytics with observed snapshot deltas.
- Job point tracking.
- Inventory valuation and item-market quote integration.
- Financial ledger and SYM projections.
- Compliant contextual widgets.
- What-if simulator, reports and exports.
- Optional encrypted cross-device history sync.

## Compliance and safety

- Read-only API integration.
- No automated item consumption, drug use, refills, attacks, training or form submissions.
- No CAPTCHA bypass, undocumented endpoints or background page scraping.
- Any contextual integration must be reviewed against current Torn rules.
- Never imply estimated values are live or verified.

## Data quality

Every value must carry source, timestamp and freshness. Distinguish API-observed, manually entered, estimated and locally calculated values. Do not attribute aggregate stat changes to one training session without evidence.
