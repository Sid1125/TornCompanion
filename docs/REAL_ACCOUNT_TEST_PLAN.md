# RC16 P0 cache and product acceptance (perform in normal installed browser)

- [ ] Upgrade existing unpacked folder, Reload extension, reload Torn tabs; keep extension ID. Confirm one cache-only sync status icon and observed time.
- [ ] With a remembered key, open HUD, workspace and three Torn tabs; note request budget/counters. Click workspace categories 20 times, close/reopen HUD, reload and restart browser. Fresh cached values appear immediately with unchanged observation times; only expired/missing selections should fetch. Check session-only connection does not persist after exit.
- [ ] Offline/online, low budget and reduced scopes: valid cached values remain marked cached; deferred local queue is not a Torn rate limit; permission-denied endpoints do not storm. Compare upstream quote time against actual listings, never treat a stale listing as executable.
- [ ] Stacked energy: verify no refill recommendation. With unavailable/unfunded supplies, compare actual blocker, budget and booster limit; inspect any suggested alternative. Do not consume items or train to test merely the interface.
- [ ] All 18 native routes: home, gym, items, market, bank, stocks, awards, education, crimes, missions, faction, travel, museum, points, company, racing, hospital, jail. Direct load, reload, in-site navigation, resize, focus loss, light/dark, expand/collapse persistence, native control geometry and TornTools/CAT overlap. Unsafe layouts may intentionally omit row badges. Record module/mount/badge status from Settings without sending private data or API keys.
- [ ] Test Chrome/Brave/Edge, real 125% zoom and keyboard focus. Verify narrow workspace, sort/search persistence, notification snooze/dismiss, and no Torn scroll leakage.

Earlier live gates below remain mandatory.

# Live-account acceptance gate — 1.0.0-rc.12

Local fixtures are synthetic and do not establish that all permissions/response variations work on a particular account. Never share or copy an API key into a test report. Install the release in your normal Chrome profile and run:

- [ ] Chrome MV3: extension loads without service-worker errors, HUD opens/closes on Torn, toolbar workspace works at desktop and narrow widths.
- [ ] RC6 UX: at ordinary desktop size with TornTools/CAT present, the HUD Home shows the next action, jump card and near-term alert preview. Verify keyboard navigation, return to Home and wheel containment; switch dock edges in Settings if your extension setup overlaps. Narrow screens intentionally allow scroll.
- [ ] RC6 regressions: stacked energy never recommends refill; distant education, OC and bank events appear Upcoming; incomplete Soldier (2,498/2,500) does not read 100%; low cash and a large SYM shortfall are separate. Missing supplies, stale prices and an impossible candy mix must produce a specific blocker, not a shopping checklist.
- [ ] Key: connect scoped key in workspace; verify successful/forbidden selections independently. Optional remembered key survives browser restart, session-only key does not. Disconnect, confirm requests stop, reconnect. Do not report key.
- [ ] Sync: open two Torn tabs and workspace; verify shared budget, freshness and no repeated manual refresh. Check after a cold-cache minute and subsequent five-minute cycle. Test offline/reconnect and reduced permissions.
- [ ] Inventory: compare Candy/Booster/Drug/Special quantities against Torn after Torn's documented cache delay. Check equipped and faction-owned items are not treated as free personal jump stock. Compare current market listing quantities and timestamps.
- [ ] Happy Jump: compare actual energy, happy, owned supplies, quote, company type/rating/perks/job points and booster/drug cooldown. Test both insufficient items and already-owned supplies. Confirm cost, missing data, and manual controls. Observe actual result only if you decide independently to perform the jump.
- [ ] Guided workflow: confirm missing-supply and wallet warning, projected next dose/jump window, quarter-hour reset guard, initial ready alert and manual item/gym links. Verify checklist transitions from bars/inventory/cooldowns, including when inventory has not yet updated; no game action must occur unless you perform it. Test an entirely owned plan and a quote with insufficient quantity.
- [ ] Jump watcher: with normal background sync off, verify reminder appears after a genuinely clear cooldown while Torn tabs are closed and Chrome is running. Test delay/quiet hours/snooze and that a stale or blocked condition never delivers “Happy Jump Ready.” Toggle the separate jump-monitor switch, category, auto-sync and global notifications, and disconnect; verify background work stops. Reopen Torn and verify current data.
- [ ] Training evidence: after a real manually chosen jump, confirm the ready bar observation, actual gym log and energy spent align. Without selected-log access, show review instead of a verified completion. Verify earlier or unrelated gym logs do not mark a jump complete.
- [ ] Honors: compare unlocked/locked, exact tracked counters and requirements (including untracked). Confirm no rank claims for unknown counters.
- [ ] Money: compare wallet/active bank amount, maturity, projected profit, holdings, SYM block cost and published fees. Check travel status and capacity; don't assume foreign shop stock, sell-through, personalized bank rate or travel method eligibility.
- [ ] Notifications: allow system notifications; test clear/near-full bars, cooldown expiry, maturity, return and SYM; test duplicate suppression, quiet hours, snooze, global and category off, and disconnect. Check handling after sleep/browser restart. Don't manipulate game data for testing.
- [ ] Verify jump history, training and networth samples and chart after distinct observations, manual preset/history preservation, page-aware links and keyboard navigation.
- [ ] Planner: compare education prerequisites and active timing, accepted missions and deadlines, your own organized crime slot, virus completion, stock benefits, gym availability, skill and property values, and museum collection counts. Check unknown scope and incomplete coverage.
- [ ] Verify new notification inbox dismiss/resume/snooze and defaults. Confirm stale conditions do not trigger alerts.
- [ ] Verify shared history across HUD and workspace; if applicable, explicitly migrate earlier history from each original surface while connected to the right account. Confirm account-specific separation if switching keys.
- [ ] Insights: test Full/Custom log permission and opt-out; compare selected gym, drug and refill records/energy with Torn logs, including missing fields, partial page scan and day rollover at TCT midnight. No raw log text or unrelated IDs should appear. A three-day complete observation baseline is required; sparse days stay missing.
- [ ] Historical statistics: compare returned timestamps and counters with Torn 7/30-day views; test absent or reset counters. Merit pace requires exact reconciliation.
- [ ] Money: compare protected inventory flags, personal quantities, disclosed shop/listing assumptions, cash payout descriptions and block requirements. Test partial stock holdings and unpriced payouts; no purchases/sales executed.
- [ ] With a low API budget and an idle-suspended worker, check that optional groups continue advancing across multiple windows without displacing core observations.
- [ ] Review errors without secret data. Share only selection, status code, redacted shape, symptom and expected behavior. No full private API response required.

Release only after installed browser and live account checks, fixing any blocking misinterpretation, unsafe suggestion, key leak or unwanted request/notification behavior.


### RC7 contextual page acceptance (manual)
- Upgrade without deleting extension-origin data. Open Gym, Items, Item Market, Bank, Stocks, Awards, Education, Crimes, Missions, own Faction, Travel, Museum, Points, Job and Home. On layouts with the supported heading, verify exactly one panel in normal page flow. If no panel appears, report page URL/viewport and a redacted screenshot; no API key or raw private responses.
- Switch market items and browser back/forward; confirm API-backed selection and quote age, no auto-buy, and no duplicates. Disable automatic sync and confirm opening another item does not cause auto-quotes. Check the global inline-panel switch and independent HUD.
- With TornTools/CAT installed, verify native controls remain reachable on the actual account. Collapse the panel if it blocks your preferred layout. Test manual review links only; no resources need be consumed.


### RC8 release candidate checks (manual; pending)

- Reproduce the prior generic sync error if possible, note the redacted category and HTTP/API code in Advanced Settings, and confirm cached values are retained but actions become stale. Reconnect on real invalid-key errors; never copy the key or raw responses into reports.
- Use two normal Torn tabs, close/reopen them, suspend and resume the worker/browser, test both low-access and authorized high-access keys, confirm no duplicate native panels or excessive requests. Test account switching and disconnect retention/migration as above. Lower the budget when TornTools/CAT or other API tools are in use.
- Test each native page switch and preset alongside installed TornTools/CAT; verify real Chrome and Brave, Edge if available, at desktop and narrow widths. Verify keyboard navigation and native controls remain usable. No actions are required for these checks.
- Verify the blocked jump report matches expected owned/missing counts and quoted quantities, quote age, affordability and feasible lower-target alternatives; do not consume supplies merely to exercise a fixture.
- Compare the native travel baseline and stock blocks against actual Torn menu values. Differences due to personal perks/method, stock availability, transaction and sale costs must remain clearly labelled. Ensure travel conflict warnings and market reserve are visible.


## RC9 personal intelligence acceptance
- [ ] Choose each focus and confirm that stacked jump, immediate deadlines and blocked states remain authoritative. Changes reflect across open HUD/workspace/native panels.
- [ ] Test optional cash floor and wallet/stock target using observed account values only; check jump cost guard and travel/stock affordability. Restore preferred values afterward.
- [ ] Protect/unprotect a reviewable item; own active OC requirement is protected even without a keep flag. Do not sell anything for acceptance.
- [ ] Add an item from Item Market, check the watchlist and edit/remove a threshold. A recent affordable below-threshold listing should alert at most once until rearmed; unknown/stale/unfunded values are not ready. Do not buy anything for acceptance.
- [ ] Check previous-day gym coverage and 24h/7d observation windows; missing history must show unavailable, not zero or estimated earnings.
- [ ] Export preferences, verify no key/account ID/history, preview import, cancel and confirm no changes; optionally import own settings. Basic reads turns off log and historical requests. Confirm reconnection retains this account's own goals. Do not share credentials or private account data in bug reports.


## RC10 cash and progress acceptance
- [ ] Set optional wallet goal above floor and an explicit stock goal; check allocation of observed wallet once. Review jump budget priority, shortfall, unknown quote/stock cost, and disabled goal protection. Ensure no bank amount or inventory estimate is added to cash.
- [ ] Confirm stock target uses its assigned budget; alternative stock/bank/travel/market and watch alerts use discretionary cash. No units or funds actually transferred.
- [ ] On Item Market test quote-backed trade review, invalid/excess quantity, hypothetical sale price, standard tax, break-even, downside, and protected owned stock. Compare manual shop availability independently; do not buy/sell solely for acceptance.
- [ ] Confirm Crimes 2.0 current counters match API and history begins collecting attributed account snapshots. Comparisons should remain unavailable until appropriately spaced observations exist; no v1 reset or missing data interpreted as growth.
- [ ] Set optional training-stat target. Conditional duration appears only with fresh live stats and positive 7/30-day counter intervals. Check actual dates, disable historical comparisons, restore preferred settings.

## RC11 added acceptance scenarios (manual; pending)

- [ ] With the same unpacked directory, upgrade and reload Torn. Verify guided jump preferences on the same verified account; explicit import only for legacy settings you own. Disconnect and connect another consenting account and compare the default profile, history, alerts and cached observations without disclosing any secret. Return to the first account and verify its preferences return.
- [ ] Open the supported native pages in a real Torn profile with TornTools and CAT enabled separately and together. Check visible matching labels, exact facts (owned, needed, protected, quote age, incremental shares/shortfall, remaining honors, course prerequisites, skill, bank/travel timing). A nonmatching layout should keep the panel, not annotate the wrong row. Tab to Review, press Enter and ensure no native action occurs. Scroll, navigate, back/forward, rerender, switch tabs and minimize; badges disappear when unfocused and reappear at most once. Test light/dark and widths 360/768/1440; disable badge and module switches if collision occurs.
- [ ] Choose education with no unreserved cash, a missing OC item and an elapsed mission: verify specific blocker, no false completion or immediate spending prompt. Stack energy while jump supplies are missing; compare preparation funding with protected inventory and cash floor. Confirm notification category toggles and deduping.
- [ ] Keep selected crime evidence off initially. Enable with a consenting Full/Custom log scope, compare exact returned recognized attempts and outcomes under the selected IDs, actual sample counts, same-record cash and nerve, and partial/unknown labels. Repeat reduced/denied scope and opt-out. Never share raw logs. No resources need be consumed to test this.
- [ ] In Training compare per-stat energy samples only against matching gym records; compare observed stat changes with timestamps, not estimated gains from unrelated actions. In Travel check current flight departure/arrival/method against personal actual flight, not as a prediction of future cost/stock.
- [ ] In Merits compare available and spent points with current upgrade levels, the next-level increment and scenario cost. Unknown/inconsistent data disables advice; no merits need be spent.
- [ ] Reproduce the old sync symptom if possible; share only redacted endpoint, code, timestamp and expected state, not key or full response. Check stale cache, retries, cold start, inactive tab, low budget, no faction/job and small wallet.
- [ ] Run Chrome, Brave, Edge on separate consenting normal profiles if available (see compatibility matrix). Document exact browser and extension versions and tested/missing scenarios. Do not distribute to store or label v1.0 complete before these gates and explicit approval.


## RC12 new live acceptance checks (pending)

- [ ] Upgrade without removing extension directory; connect original account. Manual plans either already private or offered for one-time explicit adoption. Confirm only if they belong to you; another account must not see them.
- [ ] Open two Torn tabs and workspace; switch/disconnect, then try saving a stale tab's old edit. It must not write into new account or expose another owner's history. Reconnect original account and verify restoration.
- [ ] With a scoped key permitting crimes, wait through cold-budget rotation. Check lifetime counters; absent permissions, partial response, initial no baseline and actual near-7/30-day intervals. Test zero-nerve, no-faction, no-job and no-race-history accounts. Do not consume resources.
- [ ] Check own racing records, used car class (not driver class), sample coverage, unknown outcomes. No other drivers; no assumed timing units.
- [ ] Enable chain alert and check one review notification only (quiet hours, expiry, snooze, disabled sync); no attack needed. Check null/no-faction chain.
- [ ] Review travel break-even, fee/depth and 10% downside; confirm no assumption of overseas stock or personal charges. Check pending jump, faction/mission deadlines and unreserved wallet.
- [ ] Validate actual TornTools/CAT side-by-side in Chrome/Brave/Edge, normal/narrow windows, dark/light; all 18 panels and exact-label badges, route/focus cleanup, keyboard and fallback.
- [ ] For prior RC6 failure, report only redacted endpoint status, freshness, scope, error category/HTTP or API code from Advanced Settings; report precise Happy Jump blocker, never key/raw private data.

Do not publish, tag final, merge main or submit to store until live acceptance and owner approval.


## RC13 incremental live acceptance (retain every prior check)
- [ ] Upgrade without removing the old unpacked extension ID. Check remembered/session key, account-local preferences and history still present. Use only your key entered in toolbar workspace, never send it to support.
- [ ] At normal desktop/laptop and narrow widths, real Chrome/Brave/Edge with TornTools/CAT independently and together: verify contextual badges, no native control overlap, keyboard-only navigation, actual browser zoom 125–200%, light/dark/native appearance, minimal mode, focus trapping/return, safe page scroll and no unintended navigation. Repeat with real accessibility settings.
- [ ] Read first action before opening other views; open blocker detail, follow manual page link, return to HUD. Do not spend resources to test. Verify evidence-reported progress changes only after actual authorized API observations.
- [ ] Confirm paired training stats and exact observation dates; no implied causal gains/efficiency/cost where missing. Check crime exact unique match, enhancer count, nerve review, expense sample coverage and unknown prerequisites against actual game. Compare travel entitlement/method, flight reference, current slots and quote age; no foreign availability/realized profit assumption. Verify own chain report only when scope supports it.
- [ ] On intermittent API failure, leave key private, record redacted support JSON (Settings → Private history & sync health → Redacted sync support report); check stale vs unavailable and recover. Verify reduced-scope key, no faction/job, cold cache, offline/429, multiple tabs, switch accounts and optional progress off clears new observations. Record real profile-specific acceptance and approval before publication.

## RC15 mandatory P0 native acceptance (real Chromium profile)

1. Replace the existing unpacked files, Reload on the extension-management page, then hard refresh Torn. Confirm the extension version is 1.0.0-rc.15; retain the directory identity to preserve private local history.
2. Start with Awards, Item Market, Travel and Jobs/Company using Torn's current visible menu links. On each, verify the Companion panel appears and native controls are usable. Open **Companion HUD → Settings → Native page diagnostics**. Record detected page, panel mount, adapter, badge reason and freshness; do not share player identifiers, API keys, account values or raw page data.
3. Repeat for the 18-page matrix in NATIVE_INTEGRATION_AUDIT. Open directly, refresh, and use Torn's own menus/back/forward. For supported headers/roots expect one panel. If unavailable, the diagnostic must explain whether a setting, delayed/missing layout, duplicate host, unsupported route or account evidence is responsible.
4. On visible rows with matching verified API evidence, verify the badge is accurate and review opens Companion only. On unsupported, hidden, duplicate, unsafe or unverified rows the panel remains the fallback; missing badges are not automatically a fault. No game actions need to be performed.
5. Toggle each reported module and global switch; test logged-out/disconnected or reduced-scope API state without exposing credentials. Switch tabs, minimize, return, scroll, use keyboard and test narrow viewport. Check TornTools/CAT separately and together if already installed. Do not change other extensions without the user's approval.
6. Live acceptance is not satisfied by synthetic layout fixtures. Use the actual installed build on a normal foreground Torn tab, record pass/fail per page, and keep public-release approval separate.
