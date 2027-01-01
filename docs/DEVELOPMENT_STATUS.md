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


## Post-v1.0 expansion modules (prototype)

- Daily Command Center: ranks actions from the latest energy/nerve snapshot, the locally tracked SYM cash goal and user-created reminders. Displays source freshness and confidence; no background Torn polling.
- Merit Hunter: ranks remaining honor candidates by user-entered effort estimates. The current implementation deliberately labels these as user-entered because no verified honors/merit feed has been integrated yet.
- Money-Making Advisor: compares entered opportunities after fees and time, calculates net return, ROI and profit/hour, and flags stale inputs and uncertainty. The current UI accepts manual estimates; bank/stock/travel/trading live opportunity ingestion remains future work.
- Merit candidates and money opportunities are stored in Chrome local storage. All actions remain informational or user-triggered; no gameplay action is automated.


## Integrated expansion prototypes (2027-01-01)

- Daily Command Center tab: ranks energy/nerve opportunities, local SYM cash-goal progress and local reminder scheduling. Uses the most recent dashboard snapshot and shows its age; no background Torn polling.
- Merit Hunter tab: fetches the public Torn honor catalogue, the user's unlocked honors and the public merit catalogue, plus the user's merit selection. It joins honors by ID and can request category-specific user/honors detail to obtain progress where Torn returns it. Requirements are not fabricated when the API omits progress; manual effort estimates remain explicitly user-entered.
- Money-Making Advisor tab: syncs wallet/bank/networth, user stock holdings, public stock definitions, current public bank rates, travel status and travel-inventory capacity. It displays active city-bank investment fields only when returned by Torn. It can create an item-market spread estimate from a live itemmarket quote plus user-entered purchase cost, quantity, fees and time. Lowest listing is a proxy, not a guaranteed sale; no trading, travel, stock or bank actions are automated.
- Merit candidates and money opportunity entries persist in Chrome local storage.
- All modules remain advisory; no game actions, purchases, stock trades or travel actions are automated.
- CI validation passed on 2027-01-01 for commit `9d68c9e` (typecheck, 67 tests, production build and ZIP packaging). A subsequent UI commit adds opportunity-kind and risk selectors; it is also validated by the passing CI run `53129087645`.
- The generated preview artifact is `torn-companion-extension-preview` (7-day/retention-limited Actions artifact). It is a preview build, not a v1.0 stable release; real-account smoke testing in Torn remains outstanding.


## Live-data expansion engineering pass (2027-01-01)

- Added Torn v2 user/honors and user/merits plus public torn/honors and torn/merits requests. Category-specific user/honors requests are supported for progress details; honor categories are normalized to lowercase enum values.
- Added a defensive honor adapter and tests for catalogue/unlocked merging. API progress is displayed only when a numeric current/required value is actually present.
- Added public torn/bank rates and extended finance parsing for an active city-bank investment's principal, amount, rate, time remaining and maturity profit when those fields are present.
- Added user/travel and user/travelinventory snapshots; travelinventory may require Limited access. Failures are surfaced instead of silently treating unavailable data as empty.
- Added stock-portfolio matching by stock ID against the public stock catalogue, with unknown prices left unknown.
- Added live itemmarket spread estimates. Buy cost, quantity, fees and time remain user inputs; quote freshness uses Torn's cache timestamp when available and a lowest listing is not treated as a guaranteed sale.
- Added/updated unit tests for honors, stock portfolio, finance and endpoint routing. The latest CI run is tracked at https://github.com/Sid1125/TornCompanion/actions/runs/53130531398.
- Remaining: verify actual response fixtures against the user's key, refine any response-shape mismatches from real Torn data, and run the Chrome/Torn in-game smoke test. No API key or account data was requested or accessed during this implementation pass.
