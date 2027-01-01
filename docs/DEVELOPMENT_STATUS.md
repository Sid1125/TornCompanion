# Development Status

## Implemented in the repository

- Manifest V3 + Vite + React + TypeScript scaffold.
- Persistent in-game HUD shell.
- Expandable Overview and Jump Planner tabs.
- Session-only API key entry through the extension service worker.
- Explicit user-triggered read-only requests to Torn API v2 user basic, bars and cooldowns resources.
- Raw response viewer for schema validation.
- Sync storage for small jump presets.
- Local storage for active checklist progress.
- Jump checklist helpers and state-transition model.
- GitHub Actions CI workflow for typecheck, tests and build.

## Not yet verified

- Dependency installation and production build have not yet been run in a real checkout.
- API response schemas and required key access levels must be verified using the user's own key.
- Actual HUD rendering and CSS injection need a Chrome test on Torn.
- Numeric field mapping, cooldown countdowns, item matching and training calculations are not implemented yet.

## Next engineering tasks

1. Run CI and fix any compile/test/build failures.
2. Validate API response structures against a real API response without committing secrets.
3. Add typed schemas for verified response fields.
4. Replace raw JSON blocks with actual energy, happiness and cooldown widgets.
5. Add preset editing and item quantity planning.
6. Add IndexedDB jump history and SYM goal tracking.
