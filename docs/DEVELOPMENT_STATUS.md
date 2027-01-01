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
- Local checklist persistence and sync preset storage.
- Unit tests for jump workflow and dashboard mapping.
- GitHub Actions CI for typecheck, tests and production build.
- Installation and API data documentation.

## Verified

Latest CI on the documentation commit passed typecheck, tests and production build. Dashboard mapping work is being validated in the next CI run.

## Not yet verified in a live Torn account

- Actual response shape for every enabled selection and access level.
- Dashboard appearance on different Torn layouts.
- Real account values and cooldown countdown behaviour.
- Preset item quantities, happiness calculations and cost estimates.
- Persistent jump history and SYM tracking.

## Next engineering tasks

1. Verify dashboard mapping with a real response, without sharing or committing the API key.
2. Add a refresh timestamp and stale-data state.
3. Add typed item planning and happiness calculations only after their mechanics and API data are verified.
4. Add IndexedDB jump history and SYM goal tracking.
