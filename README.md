# Torn Companion — Intelligent Companion v1.0 RC16

RC16 is a preview, not an approved public v1.0. Upgrade the existing unpacked directory; no store submission, tag or merge is implied. Keep your API key private.


A local-first, read-only Chrome MV3 companion for Torn. The compact in-game HUD and full extension workspace share one responsive neutral, compact desktop-tool interface with light and native-match settings, designed to answer “what should I do next?” without repeated forms or refreshes.

## Install the release candidate

Download the packaged extension ZIP from the preview branch's CI artifact (or build from source), extract it, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked** on the extracted folder containing `manifest.json`. Open Torn and click the Companion pill. Click the toolbar icon to open the extension workspace and connect a key. The key is entered only there, not in the Torn page.

This is **1.0.0-rc.15**, pending live-account acceptance, not a general production certification. See [installation](docs/INSTALL.md) and [acceptance checklist](docs/REAL_ACCOUNT_TEST_PLAN.md).

## What's new in RC16 — cache-first product preview

- Shared worker-owned observations: opening another surface or changing workspace categories reads a cache-only snapshot, not a blanket account refresh. Remembered connections retain observations in private extension IndexedDB across worker/browser restarts. Session-only connections retain observations across worker suspension, not browser exit.
- Compact 390px-wide HUD, resource and cooldown register, precise current jump blocker, brief priority/alerts, optional detailed tools; sortable owned inventory, goal progress, separate activity views and inbox filters.
- All 18 native modules use a small collapsed context strip by default. Expand explicitly; safe exact-label badges must fit without moving existing native controls or resizing rows. Structural matching stays foreground-only.
- Sync icon opens freshness, queue, permission and actual request counters. Recent listing snapshots are not live prices. Torn may independently cache listings; cached or unavailable evidence cannot authorize a jump.
- See [RC16 validation and cache design](docs/RC16_CACHE_AND_PRODUCT_REVIEW.md) for measured comparison and remaining live gates. No additional browser permissions or automated gameplay.

## What changed in RC15 — release-blocking native integration repair

- Audited all 18 page structures in a real connected Brave/Torn profile with structural evidence only. RC13/RC14 source misses modern Awards, Travel, Education, Missions, Points and Jobs/Company routes; other React pages had no legacy title. Fixed the router and manual links, preserved old aliases.
- Verified page-specific root boundaries, safe sibling insertion outside React/native controls, delayed rendering, route transitions and local status. In Settings inside Torn, **Native page diagnostics** explains enabled status, mount/adapter, badge fallback and API observation freshness without exposing account values.
- Added focused exact visible row adapters for observed layout patterns; stock name and ticker identity from the official API. Unknown layouts/data fail closed and leave an explicit panel/diagnostic. Live RC15 installed acceptance remains a P0 gate, not implied by fixture execution. See [native integration audit](docs/NATIVE_INTEGRATION_AUDIT.md).

## What changed in RC14 — mature interface design

- Replaced the repeated card treatment with a compact account register, prioritized action and ruled agenda, a supporting Happy Jump/alerts rail and a flat responsive HUD.
- Neutral light/dark/native-match themes, restrained navigation and controls, revised native badge styling, compact owned-inventory and financial lists, grouped Settings and merit filters.
- Retained all capabilities, permissions, workflows and evidence boundaries; no added game automation. See [design system](docs/DESIGN_SYSTEM.md).

## What changed in RC13 — polished decision workspace and verified evidence

- Original graphite/brass design system across the HUD, analytics workspace, guided Happy Jump, onboarding, native contexts and badges. Warm light and native-match modes, keyboard command search, compact desktop HUD and configurable minimal mode. See [design system](docs/DESIGN_SYSTEM.md).
- Training: separate verified per-stat historical observations and exact whole-UTC-day gym-energy co-observation when log coverage reconciles. Not causal gains, actual cost per gain or future efficiency.
- Crimes: exact catalogue unique-ID matching where complete, optional enhancer ownership, separate explicit observed cash inflow and loss samples, current-nerve and focus-aware historical review. Eligibility and net profit are not assumed.
- Travel: current verified free-method entitlements (airstrip/pilot, WLT, eligible company) affect published flight-time comparisons; actual prior own scheduled flight and explicit available capacity are separate. No assumption of foreign stock, actual fee or realized resale.
- Faction: authorized own-chain contribution projection and personal cumulative faction/war/racing counters, with no other member details. Trading history shows reported revenue and fees separately, not realized profit.
- Redacted sync support report for recovery: failure and HTTP/API categories, freshness ages and budget, no raw payload, key, player or item identifiers. Existing sync controls, private plans and history remain intact.

## What changed in RC12 — personal evidence and private account plans

- **Crimes 2.0:** authorized personal crime counters and official subcrime catalogue automatically provide lifetime attempts, outcomes, nerve spent, cash rewards, unique progress and prior subcrime review. Local daily snapshots build actual ~7/30-day counter comparisons, without treating cash rewards as net profit or historical success as a forecast. Activities supports search and expandable metrics. Exact-label in-page badges use the same fresh API projection.
- **Racing and faction:** authorized recent own-race result samples, observed skill gains, reported placements/crashes and track record car comparisons; no other driver details or assumed driver class. The documented own faction chain timer informs travel conflicts and review; optional timer reminder defaults off and revalidates evidence.
- **Account isolation:** existing manual jump presets/checklist, merit notes and money scenarios now follow the verified account; older shared plans are adopted only once with explicit confirmation. A worker connection lease protects writes and history reads from stale tabs. Manual plans are excluded from preference exports.
- **Money and travel:** standard-flight comparisons add break-even, quote depth, 10% lower resale-price stress and reserve/deadline conflicts. Advanced quote scenarios reject stale or insufficient depth and assume at least 5% selling fee. No new host permissions, servers or automatic game actions.

## What changed in RC11 — in-flow assistance and account evidence

- Compact in-row badges where a supported, visible native label exactly matches a fresh API-backed model; manual review buttons only. Ambiguous/unsupported layouts keep the existing 18 page-context panels. Panel compact mode, six configurable pinned shortcuts, and per-page switches.
- Optional selected crime outcome observations: recognized attempt types, success/failure/critical counts, explicit cash and nerve sample counts, matched cash-per-nerve and explicit unique-outcome flags. Disposal and one explicitly recognized Burglary action family are named; everything else is unclassified. No assumed net profit or unseen attempts. Off by default.
- Merit allocation comparisons use reconciled available/spent points, actual levels, triangular incremental cost and published effects. Alternatives not an automatic spend or reset.
- Retain the prior account observations on a malformed core response; clearer jump blockers; isolate jump preferences by verified account with explicit legacy adoption; personal OC slot and protection; funding-aware education and jump recovery actions. Travel shows observed current-flight method and duration only if established by the API.
- See [roadmap](docs/PUBLIC_RELEASE_ROADMAP.md), [validation status](docs/DEVELOPMENT_STATUS.md) and [compatibility](docs/COMPATIBILITY_MATRIX.md) for coverage and limitations.

## What changed in RC10 — Goal paths and cash allocation

- **One wallet, one allocation:** the Money workspace now explains cash reserved for pending jump purchases and the cash floor, the additional wallet target (inclusive of the floor), the funding assigned to an explicitly selected stock block, and remaining discretionary cash. Target protection defaults on and can be disabled in Settings. The default illustrative SYM tracker is not itself an automatic earmark. Happy Jump still has precedence; no money moves.
- Stock funding uses the selected block's own budget; other bank, stock, travel, market, and watch-price scenarios use discretionary cash. Unverified goal costs stop funding claims rather than silently freeing cash. Locked bank amounts, expected payouts and possible inventory sales are displayed separately, never added to current spending.
- **Trade review** is available on the Item Market panel and in Money → Advanced scenarios. Existing API quotes or local shop catalogue prices supply costs; the optional quantity and resale assumption show quantity/budget constraints, standard sale tax, break-even, net proceeds and a 10% lower-price stress scenario. Owned inventory has proceeds estimates only (no invented purchase basis); protected items cannot be modeled as liquidation candidates. Shop availability and market execution remain unknown.
- **Training path:** when both 7- and 30-day actual positive total-stat counter intervals and fresh live stats are available, estimate a conditional duration range to a saved target. Per-stat changes from local observed history remain separate. No gains-per-energy or exact outcome forecast.
- **Crime progress:** store allowlisted Crimes 2.0 category counters with existing skill observations, then compare near-24h/7d intervals. Reset/missing fields remain unknown; no attempt/success rates or earnings inferred. No additional API request types.
- Fix stock yield denominator to the full incremental block, and require current listing quantity for item payout proxies. Other existing read-only workflows remain unchanged.

## What changed in RC9 — Personal account intelligence

- Choose a focus (balanced, training, money, merits or activities) once from Home or Settings. The action engine uses preferences to rank verified opportunities without overriding a stacked jump, critical deadline or unavailable resources.
- Optional wallet reserve, wallet target, training-stat target, daily gym energy target and stock benefit target. Reserve-aware jump, travel, bank, stock and market comparisons distinguish wallet from cash actually available to spend. Training suggests the lowest observed stat or your selected specialty and compares known unlocked gym modifiers.
- Mark owned items as protected directly in Items; personal keep list, observed own organized-crime supplies, collections and helpful consumables are excluded from liquidation suggestions. Watch up to eight market items and optionally receive a threshold alert only when recent listing quantity, affordability and availability are verified. Price monitoring shares the existing API budget rather than running an independent polling loop.
- Training/finance/skill observations now include an evidence-based 24-hour/7-day recap, plus previous-day verified gym energy where covered. Wallet/net-worth deltas are not earnings and are not attributed to individual game actions.
- Account-scoped preferences are kept in extension-owned IndexedDB with revision checks, shared across tabs. Export/import only the supported non-secret preferences with an explicit preview and apply step. Basic reads and Detailed insights presets control optional log/historical queries.
- No new API endpoint, permissions, backend or gameplay automation. Existing RC8/RC7 functionality remains available. Live-account and installed third-party compatibility gates still apply.

## What changed in RC8

- Partial account refresh is resilient to individual read, HTTP response, optional processing, local storage and reminder failures; valid sections survive. Explicit error classes, backoff timing and stale observation labels replace generic failure messages. Multiple tabs share the existing deduplicated worker budget; other extensions have independent budgets and share Torn's user-level cap.
- Blocked Happy Jumps expose verified missing items, unavailable/stale categories, quote depth/age, observed spending budget, achievable gain and shortfall where known. Unknown candidate prices are not a shopping list.
- Eighteen native contexts now include racing, hospital and jail, plus individual module switches and placement presets (All pages, Trainer, Trader, Minimal). Searchable manual page navigation is available from Home.
- Market and stock comparisons reserve verified pending jump purchases; when that reserve is unknown, the available spendable cash is unknown. Stock comparisons separate held, incremental block, total target and remaining shares, and long-term goals are opt-in.
- Travel comparison uses published standard flight times/fees, recent observed free slots, wallet after jump reserve, documented catalogue buy prices and recent item-market listing proxies, with warnings about stacked energy, cap timing and overlapping goals/deadlines. No foreign stock, sale execution or actual personal flight cost is assumed.
- See [development status](docs/DEVELOPMENT_STATUS.md) and [public release roadmap](docs/PUBLIC_RELEASE_ROADMAP.md) for measured validation and outstanding real-account acceptance.

## What changed in RC7

**In-page Companion:** visit supported Torn menus and the extension inserts a compact, collapsible API-backed panel beside the native page heading. The existing HUD and workspace remain available. Gym shows stacked-energy guidance, observed stat balance and a comparison of unlocked gym modifiers. Inventory shows needed/protected/reviewable items, and Item Market automatically recognizes a valid selected-item URL and checks its API quote if necessary (subject to automatic sync and the shared request governor). Bank, stocks, awards, education, crimes, missions, own faction, travel, museum, points, job and Home have tailored read-only guidance.

No gameplay forms, account payloads, requests or WebSockets are extracted. Foreground-only structural and exact visible-label matching positions a local badge using already authorized data; the public URL selects the context. The native text is not persisted or sent to the worker. No native game controls are replaced or activated. The panel is isolated in a closed shadow root and follows page navigation/replacement without hooking Torn internals. Turn it off at **Settings → Show companion inside supported Torn pages** or collapse an individual panel. Automatic selected-item quotes are one attempt per selection, preserve five calls of budget headroom, use the existing 15-minute cache, and stop when global auto-sync is off. Links open manually.

## Prior action-first improvements (RC6)

- Action-first compact Home: a single recommended next action, guided Happy Jump and a small near-term alert preview. The HUD has Home, jump, inbox and Settings. The workspace groups Training, Money, Merits & progress, Activities and Settings, with sticky navigation and a single scrolling content area.
- Separate Now, Next, Upcoming, Blocked and Completed queues. Full or stacked energy never produces an energy-refill suggestion; an active stacked jump is prioritized over unrelated tasks. Only verified completed actions are shown as completed.
- Happy Jump now computes a constrained mix of actual owned and freshly quoted supplies, the conservative booster room and available cash. Infeasible mixes never appear as a preparation checklist. Lower-happiness alternatives are explicitly optional and verified-by-quantity within the observed budget. No automatic game action.
- Money starts with wallet cash, locked balances, maturity and SYM progress. Unaffordable stock blocks are long-term scenarios. Protected collection/equipment/consumable items are never suggested as cash.
- Merit Hunter defaults to five verified progress/effort results; full remaining, unknown and completed lists are searchable. Incomplete merits cannot be rounded to 100%.
- Consolidated sync status, global retry, alert inbox, quiet hours, snooze and dismiss/resume. Diagnostics are behind an advanced redacted local Settings disclosure.

## Automatic intelligence

- On opening Torn or the workspace, sync current resources, cooldowns, wallet and travel; refresh core data on a thirty-second cadence and richer data on a five-minute cadence. Endpoint freshness, server cache timestamps, deduplication, pagination, shared rolling budget and backoff govern actual HTTP requests.
- Default request budget: 55 requests per rolling minute, configurable 10–70, below Torn's documented 100 per minute. Additional clients using any key for the same Torn user consume the shared Torn-level allowance; the extension cannot see their request counts. Five slots are reserved for core reads; deferred extras resume automatically in subsequent budget windows. Rotating optional groups and cache-only candidate recovery preserve progress across MV3 worker suspension. Ordinary background sync is off by default; the separately switchable Happy Jump watcher is on by default when automatic sync and jump notifications are enabled.
- Insights automatically compares ten selected account counters over approximately 7/30 days using actual returned timestamps. A filtered, optional Full/Custom-key activity journal shows gym energy, selected drug and refill records, and evidence of Ecstasy followed by training. A personal training reference uses the median of at least three complete observed prior days; no fabricated daily goals.
- Money Advisor adds personal inventory sale review (with museum and consumable protection), bounded quotes for high-value reviewable holdings, local shop payout comparison and stock benefit-block scenarios with known cash or exact item payouts.
- The Account Planner surfaces education eligibility, mission and organized-crime deadlines, virus completion, hospital/jail release, claimable stock benefits, daily refills, museum collections, available gym modifiers, crime skill and property/work stats. The notification inbox and per-endpoint sync health explain what needs attention.
- Private automatically captured training, finance, skill and distinct market-cache observations are shared between the HUD and workspace.
- **Guided Happy Jump:** Home and Training → Happy Jump automatically show the next action: acquire missing supplies, stack energy, wait for cooldown/booster room, prepare happy, manually use Ecstasy (when needed), train, or review the observed result. A conditional 6–8 hour-per-dose forecast and quarter-hour timing guard prevent premature readiness. Missing purchases use recent bounded item-market quantities and a wallet/optional saved spend cap. The guide honors saved targets and Ecstasy preference; the default for a new setup is 1,000 energy, 10,000 happy and Ecstasy enabled. The old calculator, custom presets and manual history remain available under Advanced.
- The dedicated jump watcher checks documented account and supply selections every five minutes even with Torn tabs closed while Chrome is running. It schedules a narrower transition check for cooldown/booster/reset deadlines, revalidates before any Ready notification, and follows the global API budget, notification settings, quiet hours and category controls. The guide correlates a previously observed training-ready state with selected gym energy logs when permitted; an energy drop alone is not proof of training. No automatic purchases, item use, training or other gameplay.
- Merit Hunter loads the official honor and medal detail categories, ranks verified remaining progress and provides minimum energy effort where supported. Untracked honors and medals are not assigned invented numbers; pace is estimated only for exact supported requirements reconciled with historical counters.
- Money Advisor shows existing bank maturity and profit, illustrative public bank-term estimates where eligible, SYM incremental capital/benefit scenarios, current stock holdings and shop/listing comparisons. Travel estimates explicitly depend on observed capacity and standard-flight assumptions; stock, sale timing and individualized bonuses remain uncertain.
- Home prioritizes current urgency and separates distant events from actions. Training and net-worth history use actual separate observations; no fabricated trend data.
- Notifications cover energy/nerve, drug/booster/medical, bank, travel, SYM milestones, guided jump readiness/preparation, education, missions, organized crime, virus, stock claim and release; optional museum, calendar and refill alerts. Automatically reconcile reminders, deduplicate, allow local quiet hours, 15-minute snooze, per-category switches and a global kill switch. Opening a notification only navigates; it never performs gameplay.

## Privacy and rules

All API calls are documented public API v2 GETs to `https://api.torn.com/` with an Authorization header. Key info restricts user selections and optional log IDs to permitted reads; use the least privilege necessary. Raw activity logs are never persisted or returned to the UI. Journal and historical comparisons have separate off switches. Complete prior-day summaries are archived locally; unrelated log categories are never requested. Keys are session-only by default; optional remembered key is stored in the extension's own IndexedDB, never Chrome Sync. No backend, analytics, undocumented endpoints, page scraping, or gameplay automation. Disconnect removes the key, API cache, per-session jump observation and scheduled notifications. Private history lives exclusively in extension-worker IndexedDB, scoped to the verified Torn account. Older origin-specific records can be explicitly imported from their original surface; personal goal preferences are isolated per verified account; older Happy Jump preferences and manual presets remain shared extension-local settings.

The extension does not buy, sell, invest, train, attack, use items, refill, navigate automatically for gameplay, or submit forms. Every actual game action is manual. Read [privacy and API usage](docs/PRIVACY_AND_API_USAGE.md).

Official [API schema](https://www.torn.com/swagger/openapi.json), [API documentation](https://www.torn.com/api.html), [game rules](https://www.torn.com/rules.php). UX inspiration: [TornTools](https://github.com/Torn-Tools/Torn-Tools), [Torn PDA](https://github.com/Manuito83/torn-pda); no code, branding or assets copied. Existing Torn Companion components and planners remain the basis of this implementation.

## Development

Node.js 22.12+ (or recent Node 24).

```bash
npm ci
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=moderate
npm audit --audit-level=moderate
```

Browser fixture smoke checks (actual built UI, no live account):
```bash
python -m pip install playwright==1.62.0
python -m playwright install --with-deps chromium --only-shell
python scripts/browser-worker-fixture.py
python scripts/browser-fixture.py
python scripts/browser-context-fixture.py
```

The build uses a separate bundled MV3 service worker, extension workspace, and isolated content IIFE. Load only `dist/`. See [release validation and limitations](docs/DEVELOPMENT_STATUS.md), [user guide](docs/USER_GUIDE.md), and [changelog](CHANGELOG.md). Previous implementation specifications and roadmap describe historical milestones, not guaranteed RC behavior.
