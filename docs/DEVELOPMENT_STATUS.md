# Development Status

## Implemented

- Manifest V3 + Vite + React + TypeScript extension scaffold.
- Persistent in-game HUD and expandable workspace.
- Session-only API key entry through the service worker.
- Explicit, read-only Torn API v2 requests for basic, bars and cooldowns.
- Per-selection error isolation: one unavailable selection does not suppress successful sections.
- Defensive dashboard adapter for player identity, bars and cooldown timers.
- Compact duration formatting.
- Jump planner checklist and saved preset starter UI.
- Pure manual-input jump cost and energy-gap calculator.
- Unit tests for dashboard mapping, jump planner arithmetic and jump workflow.
- Local checklist persistence and sync preset storage.
- GitHub Actions CI for typecheck, tests and production build.
- Installation and API data documentation.

## Verified

Dashboard mapping and selection-isolation commits passed CI. The manual jump planner calculator is being validated in the next CI run.

## Not yet verified in a live Torn account

- Actual response shape for every enabled selection and access level.
- Dashboard appearance on different Torn layouts.
- Real account values and cooldown countdown behaviour.
- Item effects, happiness gains, refill and drug mechanics.
- Preset persistence and cost estimates in a live browser session.
- Persistent jump history and SYM tracking.

## Next engineering tasks

1. Verify dashboard mapping with a real response, without sharing or committing the API key.
2. Add a saved item list to editable jump presets.
3. Add happiness and energy mechanics only after verifying exact game rules and API data.
4. Add IndexedDB jump history and SYM goal tracking.
