# Torn Companion

A local-first Chrome extension that adds a persistent companion HUD to Torn, with an expandable workspace for account overview and jump preparation.

## Current features

- Manifest V3 extension built with Vite, React and TypeScript.
- Persistent HUD mounted on Torn pages.
- Session-only Torn API key connection.
- Explicit read-only API refresh for user basic, bars and cooldowns.
- On-demand, paginated Torn API v2 inventory retrieval for Candy, Booster, Drug and Special categories, with schema validation.
- Public Torn item catalogue lookup to resolve item IDs for unowned purchase candidates.
- On-demand public item-market quotes for inventory items, including lowest-listing quantity so the planner does not assume unlimited stock at the cheapest price.
- Account overview cards for recognized bars and cooldown timers.
- Independent selection errors, so a missing permission does not hide other successful data.
- Jump planner with editable energy target, manual item list, quantities, unit prices and cash budget.
- Happy-jump budget validation includes quoted item costs and separately estimated Xanax costs; limited lowest-listing quantities are never treated as unlimited stock.
- Energy-gap, planned quantity, total spend and remaining-budget calculations.
- Saved jump presets and a manually checked preparation workflow.
- Local IndexedDB jump history, SYM II manual goal tracking, training snapshots and financial snapshots.
- Read-only training and financial dashboards, observed stat/networth deltas and local cooldown reminder alarms.
- Page-aware Torn quick links without page scraping.

## Important limitations

- Inventory, market and extra dashboard mappings still require real-account validation with the user's API key and access level.
- Unknown or unavailable fields are shown as unavailable, not guessed.
- Market prices are fetched on demand; item effects come from a sourced catalogue. Unknown effects or missing quotes are not treated as free.
- Happy-jump planning uses a sourced item-effect catalogue, user-confirmed modifiers, inventory quantities and on-demand market quotes. Unknown items or missing quotes are not treated as free.
- Gameplay actions remain manual. The extension does not consume items, use drugs, refill energy, train, attack or submit Torn forms.
- Inventory is fetched only when requested, one category at a time; Torn applies its documented cache. Market quotes are fetched only when requested.
- A connected account is refreshed once when the HUD opens; primary profile/bars/cooldowns selections are cached locally and deduplicated. There is no continuous periodic polling. Local reminders use Chrome alarms and do not make background Torn requests.

## Development

Requires Node.js 22+.

```bash
npm install
npm run typecheck
npm test
npm run build
```

Load the generated `dist/` directory through `chrome://extensions` with Developer mode enabled. See [installation guide](docs/INSTALL.md) and [user guide](docs/USER_GUIDE.md).

## Storage and security

- `chrome.storage.sync`: small, non-sensitive preferences and jump presets.
- `chrome.storage.session`: API key for the current browser session.
- Live API responses are held in UI memory; selected training/finance snapshots, jump history and SYM progress are stored locally in IndexedDB.
- Never commit API keys, tokens, passwords or personal account data.
- No backend or third-party analytics are used by this prototype.

See [Privacy & API Usage](docs/PRIVACY_AND_API_USAGE.md) for the complete data-use disclosure and [Real-account Test Plan](docs/REAL_ACCOUNT_TEST_PLAN.md) for the final validation steps.

## Compliance

- Use documented Torn API endpoints and read-only requests; user inventory uses the documented API v2 endpoint.
- Request only the selections needed by a feature.
- No CAPTCHA bypass or undocumented endpoints.
- No background scraping of Torn pages.
- Review current Torn API terms and scripting rules before adding page-specific DOM integrations.

## Roadmap

See [Implementation Specification](docs/IMPLEMENTATION_SPEC.md), [Development Roadmap](docs/ROADMAP.md) and [Development Status](docs/DEVELOPMENT_STATUS.md).


## Intelligent Companion preview (v0.6)

This preview adds automatic overview refresh when the HUD mounts, a local endpoint cache for profile/bars/cooldowns (5 min / 30 sec / 30 sec), in-flight request deduplication, and automatically maintained local cooldown notifications. Cache entries contain account responses only in local browser storage; the API key is never cached with them. The UI receives a Torn-native dark visual refresh with responsive compact layouts while retaining the existing feature components.

The preview intentionally does not claim full automatic discovery of every possible account opportunity. Inventory, market, honors, travel and finance integrations still use the existing verified endpoint adapters and their access-level constraints; expanding those requires live response validation. Automatic API sync is limited to documented read-only API endpoints. Gameplay actions remain manual.
