# Torn Companion

A local-first Chrome extension that adds a persistent companion HUD to Torn, with an expandable workspace for account overview and jump preparation.

## Current features

- Manifest V3 extension built with Vite, React and TypeScript.
- Persistent HUD mounted on Torn pages.
- Session-only Torn API key connection.
- Explicit read-only API refresh for user basic, bars and cooldowns.
- On-demand Torn API v2 inventory category lookup.
- On-demand public item-market quotes for inventory items.
- Account overview cards for recognized bars and cooldown timers.
- Independent selection errors, so a missing permission does not hide other successful data.
- Jump planner with editable energy target, manual item list, quantities, unit prices and cash budget.
- Energy-gap, planned quantity, total spend and remaining-budget calculations.
- Saved jump presets and a manually checked preparation workflow.

## Important limitations

- API field mapping is defensive and still needs confirmation against a real response from the user's key.
- Unknown or unavailable fields are shown as unavailable, not guessed.
- Item prices, energy values and quantities in the jump planner are entered manually.
- Happy-jump planning uses a sourced item-effect catalogue, user-confirmed modifiers, inventory quantities and on-demand market quotes. Unknown items or missing quotes are not treated as free.
- Gameplay actions remain manual. The extension does not consume items, use drugs, refill energy, train, attack or submit Torn forms.
- Inventory is fetched only when requested, one category at a time; Torn applies its documented cache. Market quotes are fetched only when requested.
- No automatic API polling is enabled.

## Development

Requires Node.js 22+.

```bash
npm install
npm run typecheck
npm test
npm run build
```

Load the generated `dist/` directory through `chrome://extensions` with Developer mode enabled. See [installation guide](docs/INSTALL.md).

## Storage and security

- `chrome.storage.sync`: small, non-sensitive preferences and jump presets.
- `chrome.storage.session`: API key for the current browser session.
- Current API responses are held in the active UI session.
- Never commit API keys, tokens, passwords or personal account data.
- No backend or third-party analytics are used by this prototype.

## Compliance

- Use documented Torn API endpoints and read-only requests; user inventory currently uses its documented API v1 selection.
- Request only the selections needed by a feature.
- No CAPTCHA bypass or undocumented endpoints.
- No background scraping of Torn pages.
- Review current Torn API terms and scripting rules before adding page-specific DOM integrations.

## Roadmap

See [Implementation Specification](docs/IMPLEMENTATION_SPEC.md), [Development Roadmap](docs/ROADMAP.md) and [Development Status](docs/DEVELOPMENT_STATUS.md).
