# Development Status

## Current working baseline

- Manifest V3 + Vite + React + TypeScript scaffold.
- Persistent in-game HUD shell on Torn pages.
- Expandable Overview and Jump Planner tabs.
- API key entry handled by the extension service worker.
- API key stored in Chrome session storage only.
- Explicit user-triggered read-only requests to Torn API v2: `user/basic`, `user/bars`, `user/cooldowns`.
- Raw API response viewer pending field mapping.
- Sync storage for compact jump presets.
- Local storage for active checklist progress.
- Jump checklist helpers and state-transition model.
- GitHub Actions CI: typecheck, unit tests and production build.

## Verified in CI

The GitHub Actions run for the current implementation completed dependency installation, TypeScript typechecking, unit tests and Vite/CRXJS production build successfully.

## Not yet verified in a live Torn session

- Actual account response schemas and required API key access.
- Visual fit across Torn layouts and viewport sizes.
- API selection availability for the user's chosen key.
- Field-level energy, happiness and cooldown mapping.
- Item quantity planner and jump cost calculations.
- IndexedDB history and SYM goal tracker.

## Next engineering tasks

1. Validate real API response shapes without sharing or committing the key.
2. Replace raw JSON with mapped account bars and cooldown cards.
3. Add editable jump preset fields and item requirements.
4. Add IndexedDB jump history and training snapshots.
5. Add SYM II goal tracking and local financial planning.
