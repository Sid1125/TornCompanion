# Development Status

## Implemented

- Manifest V3 + Vite + React + TypeScript extension with a persistent in-game HUD, expandable workspace and page-aware Torn quick links.
- Session-only API key storage; no Companion backend or analytics.
- Explicit read-only API v2 overview refresh for profile, bars and cooldowns, with projected live cooldown timers.
- On-demand, paginated inventory requests for Candy, Booster, Drug and Special categories; item names and numeric quantities are schema-validated before the jump planner treats an inventory as complete.
- Public Torn item catalogue retrieval via the API v1 `torn -> items` selection in a single request, allowing the planner to resolve item IDs for both owned and unowned items.
- On-demand public item-market quotes by item ID, with lowest listing price, available quantity and average price summaries. Market requests include the session API key; missing/disabled keys are handled explicitly.
- Sequential bulk market quote action for all recognised happy-jump candidates.
- Bounded minimum-cost happy-item purchase optimisation constrained by the quoted quantity at the lowest market listing; shortages beyond that quantity are marked unpriced.
- Sourced happy item catalogue including candy, Erotic DVD, Feathery Hotel Coupon, Yellow Easter Egg and Xanax.
- Happy-jump planner with owned-item allocation, candy-only faction/book/event modifiers, optional Grocery Store absorption, Sweet Shop job-point bonuses, Adult Novelties DVD bonus, item-specific cooldowns and candy cooldown reductions.
- Total preparation budget validation including quoted happy items and separately estimated Xanax cost; over-budget plans are marked infeasible.
- Xanax energy and happiness contribution counted once across the energy and happiness plans; purchase quantities and costs are shown separately.
- Bounded minimum-cost purchase optimiser using currently quoted prices and the available quantity at the lowest listing; missing prices or unknown item effects are not treated as free.
- Energy preparation estimator respecting the 1,000-energy cap, preserving existing over-cap energy and flagging impossible targets above the cap.
- Happy-jump market optimiser bounded by the quantity available at the lowest quoted listing; excess required quantity remains explicitly unpriced.
- Saved jump presets, manual preparation checklist and local jump history.
- SYM benefit-block tracker using user stock holdings and public stock metadata; calculates completed blocks, next incremental share requirement and current estimated cost. The separate 300m cash goal remains a manual budget target.
- Training dashboard for battle stats, gym and job points, with deltas only across fields present in both local snapshots.
- Finance dashboard for wallet, city bank, vault, Cayman bank, company balance, points, networth and stock-market value, with networth deltas across snapshots.
- User-requested local drug and booster cooldown reminders via Chrome alarms/notifications; reminders do not call Torn in the background.
- Explicit local-data deletion for jump history, SYM goal, training and finance snapshots.
- Privacy/API-use disclosure, user guide, release checklist, GitHub Actions CI and extension ZIP packaging workflow.

## Verification

- The v0.5.0 pre-release commit passed TypeScript typecheck, all 61 unit tests, the production Vite build and extension ZIP packaging in GitHub Actions.
- Inventory, market, stock and dashboard adapters have fixture tests; they have not yet been validated against this user's live Torn responses.
- CI now generates an ephemeral lockfile, performs a clean npm ci install, reports production dependency audit results, and uploads a preview extension ZIP.
- A successful build is not proof of live-account compatibility.

## Not yet verified in a live Torn account

- Actual inventory categories, pagination and item quantity fields for the user's key.
- Public item catalogue response mapping and exact IDs for every happy item.
- Market listing and average-price fields for live item-market responses.
- SYM holdings, benefit requirement, stock price and next-block cost against the user's account.
- Limited/Minimal access requirements for the user's selected API key.
- Training, finance and cooldown values against the user's actual account.
- HUD appearance and local notification behaviour on the user's Chrome/Torn setup.
- Installation of the preview ZIP in a clean Chrome profile.

## Genuine v1.0 release blockers

1. User must connect their own Torn API key locally and confirm the four happy-jump inventory categories load.
2. Confirm at least one owned and one unowned happy item resolve to the correct ID and a working market quote.
3. Confirm the live SYM holdings and next benefit-block calculation, and whether the 300m cash target is still the intended budget.
4. Confirm any missing API selections/access levels; the extension will not request broader access automatically.
5. Complete clean-profile ZIP installation and an in-game smoke test.

## Compliance

- Official read-only Torn API requests only.
- No page scraping, CAPTCHA bypass, undocumented endpoints or automated gameplay actions.
- All API requests are initiated by explicit user actions.
- Local reminders are based on user-requested snapshots and never poll Torn in the background.


## Integrated expansion modules

- Daily Command Center: ranks energy/nerve, cooldowns, SYM cash-goal progress and local reminders from the latest explicit API snapshot. No background Torn polling.
- Merit Hunter: syncs public honor and merit catalogues, compares unlocked honors by ID, and requests category-level honor progress when selected. Manual effort estimates are clearly labelled.
- Money-Making Advisor: syncs account finances, stock holdings and public stock definitions, bank rates, travel status and travel-inventory capacity. It compares current bank investment data when supplied and item-market spreads using a live quote plus clearly labelled user inputs.
- All three modules are advisory; every in-game action remains manually confirmed.

## Live-data expansion engineering pass (2027-01-01)

- Added Torn v2 user/honors and user/merits plus public torn/honors and torn/merits requests. Category-specific user/honors requests are supported for progress details; honor categories are normalized to lowercase enum values.
- Added a defensive honor adapter and tests for catalogue/unlocked merging. API progress is displayed only when a numeric current/required value is actually present.
- Added public torn/bank rates and extended finance parsing for an active city-bank investment's principal, amount, rate, time remaining and maturity profit when those fields are present.
- Added user/travel and user/travelinventory snapshots; travelinventory may require Limited access. Failures are surfaced instead of silently treating unavailable data as empty.
- Added stock-portfolio matching by stock ID against the public stock catalogue, with unknown prices left unknown.
- Added live itemmarket spread estimates. Buy cost, quantity, fees and time remain user inputs; quote freshness uses Torn's cache timestamp when available and a lowest listing is not treated as a guaranteed sale.
- Added/updated unit tests for honors, stock portfolio, finance and endpoint routing. The latest source CI run passed at https://github.com/Sid1125/TornCompanion/actions/runs/53130761565 (20 test files, 73 tests, typecheck, production build and ZIP packaging).
- Remaining: verify actual response fixtures against the user's key, refine any response-shape mismatches from real Torn data, and run the Chrome/Torn in-game smoke test. No API key or account data was requested or accessed during this implementation pass.


## Intelligent Companion preview (2027-01-01)

- Created a dedicated `intelligent-companion-preview` branch from the latest main commit (`c0696bb`); no existing history or working feature modules were replaced.
- Reworked the HUD visual system with a cohesive slate/navy palette, clearer contrast, compact cards, consistent controls, responsive sizing, keyboard focus states and reduced-motion support. Existing React component structure is retained.
- The HUD now automatically refreshes the read-only overview after detecting a connected session key on mount.
- Added local response caching and in-flight deduplication for the three primary API selections. Freshness TTLs: profile/basic 5 minutes; bars and cooldowns 30 seconds. Cache keys contain selection names only; keys are never persisted with cache records.
- Cooldown reminders for drug, booster and medical cooldowns are synchronized automatically from successful cooldown API snapshots. Energy/nerve readiness nudges are scheduled only when the API response includes valid current, maximum, increment and interval values; otherwise no ETA is invented. Existing user-created reminders remain supported.
- Account cache is cleared when the API key is changed or disconnected, preventing stale data from a previous account being shown.
- API request policy checked against the official Torn API docs: rolling limit 100 requests/minute/player across keys; official API is read-only. This preview caches to avoid unnecessary repeat calls and does not scrape Torn pages or call undocumented endpoints.
- GitHub Actions validation on commit `88f7a77`: TypeScript typecheck passed; 20 test files / 75 tests passed; production build passed; ZIP packaging passed. Preview ZIP size: 97,557 bytes (SHA-256 `2d15f134340f175e2857ec14a2145d744cab3b1c61c9d2ffda26250d1c18aa88`). Production dependency audit: 0 vulnerabilities. Full development dependency audit: 5 findings (2 high, 3 moderate), all in the existing Vite/CRXJS build-tool dependency chain (`css-select`, `css-what`, `domutils`, `node-html-parser`); npm's suggested remediation requires a major CRXJS version change, so no forced downgrade was applied. CI also emits a Vite native-config-loader JSON-import warning. Browser viewport screenshots, cross-viewport interaction tests and live-account responses were not available in this connector-only environment. No real account key or account response was accessed.
- Remaining limitations: auto-refresh currently covers basic, bars and cooldowns only. Inventory, honors, finance, travel and market modules remain available through their existing feature actions; automated refresh expansion is deferred until per-selection payload schemas and access needs are confirmed against real account fixtures. Energy/nerve full-time notifications are not inferred without validated regeneration fields. Quiet hours/snooze/global notification controls are not yet implemented.
