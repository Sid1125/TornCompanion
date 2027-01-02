# RC16 product and cache review — 2027-01-02

Baseline: RC15 `c034b2780d776e257767a0ec02f467ba0f2f5ef6`, same branch and existing public roadmap. This is an acceptance candidate, not public v1.0.

## Diagnosis / implementation

RC15 mounted surfaces independently requested account refreshes and optional syncs in addition to status reads, even when endpoint cache hits avoided network traffic. Worker memory/session lifetime and warm-client churn were different issues: recreating the worker and session forced a cold sync. Separately, the global retry line was based on upstream block time despite optional slices carrying a local-budget failure and their own retry times. Neither observation establishes the cause of the original RC6 live failure. RC16 separates local budget, permissions, upstream throttling, transport and stale states. Success timestamps are observation times, not UI render times.

The worker owns scheduled refresh, deduplication, budget/backoff and snapshot publication. A snapshot read does not request all endpoints; active foreground presence permits scheduled revalidation, with 30s core and 5min optional cadence and no earlier than 60s optional continuation after deferral. Manual refresh shares request limits. Background account checks and jump monitoring remain separately configurable. The UI retains available data while refreshing, marks expired observations stale and derives countdowns locally (estimates). A late status reply cannot overwrite a newer settings change. Device-wide request-limit metadata survives worker shutdown; counters for individual endpoint cache hits/misses are runtime counters. Permission denials have a bounded retry interval, not rapid repeated retries.

Remembered connections use a private extension IndexedDB store, opaque connection scope, and verified account ownership; private snapshots and endpoint cache never appear in exports or game DOM. Session-only connection cache uses trusted browser session storage and is not promised across browser exit. Account switch/disconnect and optional-evidence opt-out purge the relevant private caches. No new permission, external telemetry or gameplay operation. See [Privacy and API usage](PRIVACY_AND_API_USAGE.md).

| Freshness | Representative sections |
|---|---|
| 30 seconds | Bars, cooldowns |
| 1 minute | Travel |
| 5 minutes | Basic, money, stocks, education, mission/OC, stock catalogue |
| 15 minutes | Inventory, market quote, battle stats, gym, skills |
| 30 minutes | Net worth, merits, perks, bank rates, current progress |
| 60 minutes | Honors, medals, racing, honor/medal progress observations |
| 24 hours | Reference catalogues (unless explicitly shorter) |
| 12 hours | Historic 7/30-day progress selections |

See `src/api/sync-snapshot.ts` for authoritative per-section TTL. Local quote TTL is 15 minutes; upstream captured source age is separately limited to 75 minutes (hourly upstream cache plus allowance). An observed quote is not a guaranteed executable price; expired evidence cannot establish readiness or affordability. A queued retry time is next eligibility, not completion ETA.

## Product layout

The comparison archive includes identical synthetic baseline and after production-bundle captures. The design direction is recognizable resource bars -> one action -> jump state -> relevant reminders; original line icons, numbers and semantic colors rather than long report paragraphs. Workspace Home groups primary / other / upcoming actions, Training favors guided jump and proportional stat bars, Money retains segregated funds and SYM target/shortfall, inventory is a paginated sortable filtered table (sort before pagination; protection changes confirmed), Activities has scoped subnavigation, Inbox has upcoming/snoozed/history, and advanced analysis, evidence and settings remain accessible. Native pages default to a concise page-specific strip, details opt-in per page. Gym does not place a global drug warning on one stat. Row badges are geometry-checked; when safe placement cannot be proved they are removed and the contextual strip remains. Existing 18 route adapters and manual navigation are retained.

This is not a ground-up replacement of all legacy analytical views or CSS. Original accessible icons rather than Torn item artwork; dock positioning retained rather than implementing draggable HUD. Not every legacy table converted; scroll/filter persistence is not universal. No human timed recognition test, CPU/heap benchmark, or measured inventory visible-row/click-to-blocker baseline. No verified real-page screenshot comparison with RC16 installed. These are outstanding items, not implied by responsive fixture success.

## Measured same-scenario baseline vs RC16

Chromium 143 headless shell, same frozen fixture time; sequential runs. Worker production bundle in browser worker with native fetch intercepted and extension browser API bridge simulated. Four sender roles share a worker; not four actually installed extension tabs. Separate actual production UI browser test performs 20 category clicks and HUD reopen with synthetic runtime bridge.

| Worker stage | RC15 GETs / messages / elapsed ms | RC16 GETs / messages / elapsed ms |
|---|---:|---:|
| Cold connection and account sync | 50 / 3 / 652 | 50 / 3 / 1169 |
| Four fresh surfaces | 0 / 12 / 29 | 0 / 4 / 13 |
| Reload one surface | 0 / 3 / 16 | 0 / 1 / 4 |
| Recreate worker and session, remembered connection | 50 / 3 / 653 | 0 / 1 / 13 |
| 31-second expiry, concurrent readers | not measured | 2 / 6 / 70 |

Common scenario: 100 -> 50 intercepted GETs. Additional deliberate expiration produced 2 GETs. RC16 75 hits, 94 misses, 50 actual requests across initial endpoint lookups, 44.4% lookup hit fraction; misses can also be coalesced, budget-deferred or denied. RC15 did not expose comparable hit counters. Fresh UI reads are snapshot-only, not extra endpoint lookups. The worker benchmark's no-mount category control is not a click test.

| Actual bundle synthetic UI | RC15 | RC16 |
|---|---:|---:|
| Initial messages per workspace / HUD | 25 / 25 | 11 / 11 |
| 20 real category clicks: extra runtime messages | 0 | 0 |
| HUD close/reopen: extra runtime messages | 0 | 0 |
| First actionable text (ms) | 479 | 610 |
| 20 clicks elapsed (ms) | 2103 | 2146 |
| Default HUD dimensions at 1440x900 | 422 x 635 | 390 x 480 |

No promise of faster cold paint: RC16 was slower in this single run. Duration depends on synthetic runtime and machine load, not live API latency. The important measured change is warm/restart request behavior and reduced chatter, not an assertion about actual account performance. Local queue lengths reflect separately deferred selections, not API calls. Full installed multi-tab/MV3/browser restart acceptance remains pending.

## Validation and matrix

Typecheck, 220/220 Vitest tests (41 files; RC15 216/40), production build, Python syntax, Git whitespace, full and production dependency audits (0 vulnerabilities) passed. Vite warns on content bundle >500 kB (634.88 kB / 186.40 kB gzip). Existing responsive (95), contextual (109), real-structure-inspired native layout (147), design (65), native badge (33) and intelligence-worker (16) checks passed; production worker, cache and UI benchmark passed. Synthetic overlays are not genuine TornTools/CAT. Settings harness now persists actual settings and tests a delayed stale status reply; earlier harness accidentally replaced the mocked settings command literal.

Full Chrome unpacked profile attempted; OS rejected process-singleton socket with Operation not permitted before registration. No live account/key used. RC15 prior live structural audit informs the fixtures; neither RC15 nor RC16 installed acceptance is established.

All entries below: direct/reload and SPA fixture pass, at 1440 and 360; actual installed foreground Torn verification remains pending. The archive contains the machine-readable fixture matrix and captures.

| Native page | Fixture | Live RC16 |
|---|---|---|
| Home | Pass | Pending |
| Gym | Pass | Pending |
| Items | Pass | Pending |
| Item Market | Pass | Pending |
| Bank | Pass | Pending |
| Stocks | Pass | Pending |
| Awards | Pass | Pending |
| Crimes | Pass | Pending |
| Travel | Pass | Pending |
| Faction | Pass | Pending |
| Job / Company | Pass | Pending |
| Education | Pass | Pending |
| Missions | Pass | Pending |
| Museum | Pass | Pending |
| Points | Pass | Pending |
| Racing | Pass | Pending |
| Hospital | Pass | Pending |
| Jail | Pass | Pending |

Job/Company is one shared context. Exact fixture kinds in matrix.

## Remaining gates

* Install RC16 in a normal Chrome/Brave/Edge profile; test with and without TornTools/CAT, real page layout/zoom, keyboard/accessibility, true multiple tabs, cold/warm/restart, rate limit, scoped account switching, data and cache recovery. Obtain redacted support report if RC6 symptom recurs. Verify user-reported original four missing pages and market/gym overlap rather than treating fixtures as proof.
* Actual account jump inventory, price/quantity/wallet/perk/cooldown/timing evidence and guided manual return path must be accepted without consuming resources solely to test. Real notification behavior and user comfort with compactness not verified.
* Existing roadmap evidence gaps remain: attributable per-stat gains/actual cost, complete crime eligibility/net expenses, actual trip fees/foreign stock/lot reconciliation, war events/racing driver class. No missing facts invented. More comprehensive goal scenarios, analytical UI reduction and compatibility remain part of roadmap, not removed.
* No final release/tag/merge/store publication until real-account acceptance and explicit approval. Installable RC ZIP has 11 files, 401036 bytes, SHA-256 `c7b37dfd6b50328d3fea33f0c335f7a9ed293fb8785f6f6e03e0492fa8cae79e`; repeated assembly byte-identical, integrity verified.
