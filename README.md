# Torn Companion

A Chrome extension that adds a persistent, unobtrusive companion HUD to Torn, with an expandable workspace for jump planning, training, inventory, finances and progression.

## Product direction

- Platform: Chrome Manifest V3 extension
- Interface: hybrid — persistent in-game HUD + expandable workspace
- Scope: full Torn companion, developed incrementally
- Storage: local-first, with sync for non-sensitive preferences and presets
- Interaction: assisted planning and navigation; gameplay actions remain manual

## Repository status

Initial implementation scaffold. The HUD is a UI shell; API integration, jump calculations and contextual widgets are not yet complete. Do not treat placeholder values as live account data.

## Development

Requires Node.js 20+.

```bash
npm install
npm run typecheck
npm run build
```

Load the generated `dist/` directory through `chrome://extensions` with Developer mode enabled.

## Storage and security

- `chrome.storage.sync`: small, non-sensitive preferences and jump presets only.
- `chrome.storage.session`: API key in memory for the current browser session.
- IndexedDB: larger local history and analytics.
- Never commit API keys, tokens, passwords or personal account data.
- No backend or third-party analytics in the initial release.

Chrome Sync has strict quotas and is not an appropriate place for secrets or large histories. Cross-device sync of larger data will require a separately designed encrypted sync feature and explicit opt-in.

## Compliance

- Use documented Torn API v2 endpoints and read-only requests.
- No automated item consumption, drug use, refills, attacks, training or form submissions.
- No CAPTCHA bypass or undocumented endpoints.
- No background scraping of Torn pages.
- Review current Torn scripting rules before adding page-specific DOM integrations.

## Roadmap

See [Implementation Specification](docs/IMPLEMENTATION_SPEC.md) and [Development Roadmap](docs/ROADMAP.md).
