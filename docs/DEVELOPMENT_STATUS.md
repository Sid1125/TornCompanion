# Development Status

## Implemented

- Manifest V3 + Vite + React + TypeScript extension scaffold.
- Persistent in-game HUD and expandable workspace.
- Session-only API key entry through the service worker.
- Explicit, read-only Torn API v2 requests for basic, bars and cooldowns.
- Sequential key validation: invalid, paused or inactive keys are cleared after the first failing selection rather than issuing more requests.
- Per-selection permission/error isolation for non-key errors.
- Defensive dashboard adapter for the API v2 profile wrapper, bars and numeric cooldown seconds.
- Live cooldown countdown estimates based on the last successful refresh timestamp.
- UI disconnect state is corrected when Torn rejects or disables the stored API key.
- Compact duration formatting, labelled as values at the time of refresh.
- Jump planner with editable energy target, current energy, manual item rows, unit prices and cash budget.
- Energy-gap, planned item quantity, total cost and remaining-budget calculations.
- Saved preset persistence, including migration of older preset records.
- Manually checked jump preparation workflow.
- Unit tests for dashboard mapping, jump planner arithmetic and jump workflow.
- GitHub Actions CI for typecheck, tests and production build.
- Installation and API data documentation.

## Verified

- Dashboard mapping for the API v2 profile wrapper, numeric cooldowns and compatibility cases passed CI.
- Manual jump planner calculator and tests passed CI.
- The latest cooldown countdown and disconnected-key UI changes passed GitHub Actions: typecheck, tests and production build. The API schema documentation update is undergoing its own CI run.

## Not yet verified in a live Torn account

- Actual response shape for every enabled selection and access level.
- Dashboard appearance on different Torn layouts.
- Real account values and cooldown countdown behaviour.
- Item effects, happiness gains, refill and drug mechanics.
- Preset persistence in a live browser session.
- Persistent jump history and SYM tracking.

## Next engineering tasks

1. Verify dashboard mapping with a real response, without sharing or committing the API key.
2. Add a proper editable inventory catalogue to jump presets.
3. Verify happiness and energy mechanics before calculating effects.
4. Add IndexedDB jump history and SYM goal tracking.
5. Add training and financial analytics from verified data sources.
