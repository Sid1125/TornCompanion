# RC15 P0 native integration audit — 2027-01-02

## Verified evidence and root cause

Read-only inspection of the actual user's connected Brave/Torn session found the prior Companion content host on each audited page. The exact installed prior version was not verified. RC13 source `d94351e` and RC14 source `03d7add` have the same route/title assumptions:

- The router maps `awards.php`, `education.php`, `mission.php`, `travelagency.php`, `points.php`, and `job.php`; the current live menus link `page.php?sid=awards/education/missions/travel/points`, `jobs.php` and `companies.php`. Live Jobs redirected to Companies. Those current URLs previously returned undefined; older quick links were also inconsistent.
- RC13 and RC14 use only visible `.content-title` under broad main-container selectors. Live React Item Market, Awards, Education, Travel, Crimes, Stocks, Points and Racing did not contain that title. The panel silently skipped. Awards after a normal browser reload still had a HUD and native app root but no Companion panel.
- Native badges were conditional on the panel mount, so the same failure prevented the row adapter from running. Even when mounted, the old generic semantic label match was not sufficient on native market tiles, honor descriptions or stock name cells. In particular, stock recommendations previously projected ticker names while the native row displayed the full catalogue name.
- Home, Items, Bank, own Faction and Museum had a prior panel observed. Gym, Hospital and Jail were title-capable but absent at the *first navigation sample*, which does not establish a persistent failure. The actual account could not enter the Museum's full collection layout. Current TornTools/CAT markers were present in the live page shell (e.g. stock filter, travel panel); this was not a comprehensive interoperability test.

The observed structural allowlist is retained in [fixture observations](../fixtures/native-layout-observations-2027-01-02.json). No player names, account values, raw DOM, API keys, screenshots of private account content or game-state network traffic were collected for release files. The live audit verified real layout evidence; it did **not** install RC15.

## Fix and safety boundaries

- Central allowlisted canonical manual menu paths plus legacy aliases; exact origin and route parameters. No broad match on arbitrary `sid`, duplicate route parameters or other faction profiles.
- One visible verified main content shell. Page-specific native app roots, constrained legacy titles and explicit safe parent checks. Native-root insertion is a sibling before the app/root, not inside React-owned or native action controls; title insertion is a sibling after the heading. No guessed hashed selector suffixes; no arbitrary document/body injection fallback. If a shell or anchor cannot be safely established, the HUD's native diagnostics explain why.
- Observe local structural changes only while active; bounded scheduling, focus/visibility gating, route epoch guard against the previous heading, delayed render, root replacement, one owned host, orphan detection, cleanup. Do not reorder unrelated extension panels. No hidden tab DOM scans or game requests.
- Page-specific exact visible row candidates include gym title blocks, Item Market name tiles, award text/description leaves and stock full-name containers (API ticker alias, ignore injected third-party acronym). Semantic heading/list/table labels remain as conservative legacy adapters within the verified page scope. Duplicate labels, unsupported row layouts, invisible labels and interactive ancestors are skipped rather than changing native controls. No SVG glyph reconstruction, scraping hidden mirrors, native-action clicks or DOM-derived API calls. Company, Home, Points, Hospital and Jail are intentionally panel-only. Other modules annotate only if an existing model has fresh compatible evidence and an exact safe label.
- The native panel remains present without API evidence, with connection state and freshness status; no extra permission, key storage, host permission, endpoint, telemetry or gameplay automation. Automatic selected-item API quote is still governed and foreground-only, with tab-local repeat suppression across focus changes.
- **Native page diagnostics** is inside in-game HUD Settings (not a cross-tab DOM report in workspace). It shows detected page, module enabled/disabled, mount/adapter state, safe row availability and per-view API observation freshness / classified failure. It stores and exports nothing; no URL query/hash contents, user/item IDs, raw error messages or API values. Recent envelopes do not certify all required payload fields.

Rules reviewed: [Torn staff scripting clarification](https://www.torn.com/forums.php?a=0&b=0&f=1&p=threads&t=16534470). All gameplay stays manual. The implementation uses authorized API data; local visible page structure and exact labels are used only for current-page display.

## Page-by-page acceptance matrix

The live baseline is a real inspection of **the previous installed Companion** (version not established). "Absent at first sample" is not a persistent failure claim. The fixture columns refer only to the current corrected production bundle under isolated Chromium with synthetic account responses, and real layout structures recreated in minimal synthetic HTML. **Every RC15 live acceptance cell remains pending until the user installs the corrected ZIP.**

| Page | Current verified route | Observed native boundary | Prior live host | RC15 fixture direct / reload / SPA | RC15 installed live |
|---|---|---|---|---|---|
| Home | `index.php` | `.content.m-top10` | panel present | Pass (1440 / 360) | **Pending install** |
| Gym | `gym.php` | `#gymroot` | panel absent at first sample; potentially delayed | Pass (1440 / 360) | **Pending install** |
| Items | `item.php` | `.main-items-cont-wrap` | panel present | Pass (1440 / 360) | **Pending install** |
| Market | `page.php?sid=ItemMarket` | `#item-market-root` | panel absent; no legacy title | Pass (1440 / 360) | **Pending install** |
| Bank | `bank.php` | `.invest-wrap` | panel present | Pass (1440 / 360) | **Pending install** |
| Stocks | `page.php?sid=stocks` | `#stockmarketroot` | panel absent; no legacy title | Pass (1440 / 360) | **Pending install** |
| Awards | `page.php?sid=awards` | `#awards-root` | panel absent also after refresh; route missing and no legacy title | Pass (1440 / 360) | **Pending install** |
| Education | `page.php?sid=education` | `#education-root` | panel absent; route missing and no legacy title | Pass (1440 / 360) | **Pending install** |
| Crimes | `page.php?sid=crimes` | `#react-root` | panel absent; no legacy title | Pass (1440 / 360) | **Pending install** |
| Missions | `page.php?sid=missions` | `#missionsMainContainer` | panel absent; route missing | Pass (1440 / 360) | **Pending install** |
| Faction | `factions.php?step=your` | `#factions` | panel present | Pass (1440 / 360) | **Pending install** |
| Travel | `page.php?sid=travel` | `#travel-root` | panel absent; route missing and no legacy title | Pass (1440 / 360) | **Pending install** |
| Museum | `museum.php` | `.content-title` | panel present; museum access restricted on this account | Pass (1440 / 360) | **Pending install** |
| Points | `page.php?sid=points` | `#points-building-root` | panel absent; route missing and no legacy title | Pass (1440 / 360) | **Pending install** |
| Company | `companies.php` | `.company-wrap` | panel absent; jobs.php redirected to companies.php; both missing from router | Pass (1440 / 360) | **Pending install** |
| Racing | `page.php?sid=racing` | `#racingMainContainer` | panel absent; no legacy title | Pass (1440 / 360) | **Pending install** |
| Hospital | `hospitalview.php` | `.userlist-wrapper.hospital-list-wrapper` | panel absent at first sample; potentially delayed | Pass (1440 / 360) | **Pending install** |
| Jail | `jailview.php` | `.userlist-wrapper` | panel absent at first sample; potentially delayed | Pass (1440 / 360) | **Pending install** |

## Measured RC15 validation

- Chromium 143.0.7499.169 headless shell: **147** new native-layout fixture checks passed, all 18 pages at 1440×900 and 360×800, including direct and reload, SPA route changes, delayed/replaced roots, actual manual fixture navigation, focus loss, settings, disconnected fallback, duplicate/unsafe layouts, and six verified row structures. The 50 screenshots are from synthetic data and recreated structural boundaries only.
- Previous suites: 95 responsive HUD/workspace checks, 60 design checks, 109 context checks, 27 native badge checks, the browser worker fixture, and 16 intelligence-worker checks passed. Existing design and functionality retained. 216 unit tests in 40 files, typecheck, production build, and both full and production dependency audits passed (0 reported vulnerabilities).
- Testing exposed the stock ticker/full-name mismatch, now corrected. A fixture initially omitted the UTF-8 charset, impairing a diagnostic-text assertion; the fixture was corrected and the complete suite passed.
- RC15 unpacked installation was attempted independently in Chrome for Testing 143.0.7499.169, but the environment rejected the process-singleton socket before extension registration. Actual user Brave currently contains the previous build, not RC15. No updated installed/live or full TornTools/CAT compatibility pass claimed.

## Reproduce and live acceptance

Use the scripts in the repository with a real Chromium executable and no Torn API key. `npm ci && npm run build`, then `TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-native-layout-fixture.py`. This tests direct loads, reloads, dynamic route transitions, manually clicked fixture links, focus, duplicate/unsafe layouts, diagnostic state and supported row shapes across desktop and narrow sizes. The screenshot package contains only synthetic account fixtures, not live account screenshots.

After installing RC15 in the existing Brave directory, open Settings in the Torn HUD and expand Native page diagnostics. Follow [the mandatory P0 checklist](REAL_ACCOUNT_TEST_PLAN.md#rc15-mandatory-p0-native-acceptance-real-chromium-profile). A redacted status-only report can help diagnose any remaining unsupported/mismatched layout. No need to consume resources, train, buy/sell, join, travel, or perform other gameplay just to test this. Keep the public v1.0 gate open.
