# Development Status

## Implemented

- Manifest V3 + Vite + React + TypeScript extension scaffold.
- Persistent in-game HUD, expandable workspace and page-aware quick links.
- Session-only Torn API key entry; no Companion backend.
- Explicit read-only API v2 refresh for basic, bars and cooldowns.
- Defensive dashboard mapping and ticking cooldown estimates.
- On-demand API v2 user inventory retrieval, including all-inventory mode or a category filter.
- On-demand public item-market quote lookup by item ID.
- Verified happy item catalogue based on Torn Wiki happiness values.
- Happy-jump planner with owned-inventory allocation, candy-only user-confirmed modifiers, optional Ecstasy projection, and minimum-cost unbounded purchase optimisation using quoted prices.
- Unknown happy effects and missing market quotes are not treated as free.
- Energy preparation estimate against the 1,000 energy cap, with Xanax use clearly marked as a manual, risk-bearing decision.
- Saved jump presets and manual preparation checklist.
- IndexedDB jump history, SYM II benefit goal tracker, training snapshots and finance snapshots.
- Training dashboard for battle stats, gym and job points; observed deltas between saved snapshots.
- Finance dashboard for wallet, bank, points, networth and stocks; networth delta between snapshots.
- User-requested local cooldown reminder alarms and notification.
- API selection whitelist, invalid-key handling and explicit user-triggered API requests.
- Unit tests for dashboard, inventory, market, happy-item catalogue, happy-jump optimisation, energy planning, training, finance, progress and state helpers.
- GitHub Actions CI and release packaging workflow.
- User guide and v1.0 release checklist.

## Verification

- Previous commits have passed typecheck, unit tests and production build.
- The latest combined UI, optimiser and documentation changes are undergoing GitHub Actions validation.
- A successful build does not establish real-account compatibility.

## Not yet verified in a live Torn account

- Actual user inventory response fields and category values for the user's key.
- Item IDs and market quote response fields with live data.
- Whether the user's key has all requested Limited/Minimal selections.
- The exact SYM II upgrade requirement and whether the manually entered 300m target is the correct target.
- Dashboard layout on the user's current Torn UI and browser viewport.
- Reminder delivery when Chrome is closed or the browser is suspended.
- The v1.0 ZIP installation from a clean Chrome profile.

## Release blockers for v1.0

1. User must connect their own Torn API key locally and confirm inventory loads.
2. User must confirm at least one happy-item market quote works.
3. Verify inventory quantities and item IDs against the raw API response.
4. Verify training and finance selections with the user's key; missing permissions should be documented, not guessed.
5. Confirm SYM II target and update the manual goal tracker if the actual requirement differs.
6. Complete clean-profile extension install and in-game smoke test.

## Compliance

- Read-only Torn API only.
- No page scraping, background non-API requests, CAPTCHA bypass or automated gameplay actions.
- Every API call is initiated by a user action.
- Local reminders are based on a prior user-requested API snapshot and do not query Torn in the background.
