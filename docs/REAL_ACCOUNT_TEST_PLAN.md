# Live-account acceptance gate — 1.0.0-rc.4

Local fixtures are synthetic and do not establish that all permissions/response variations work on a particular account. Never share or copy an API key into a test report. Install the release in your normal Chrome profile and run:

- [ ] Chrome MV3: extension loads without service-worker errors, HUD opens/closes on Torn, toolbar workspace works at desktop and narrow widths.
- [ ] Key: connect scoped key in workspace; verify successful/forbidden selections independently. Optional remembered key survives browser restart, session-only key does not. Disconnect, confirm requests stop, reconnect. Do not report key.
- [ ] Sync: open two Torn tabs and workspace; verify shared budget, freshness and no repeated manual refresh. Check after a cold-cache minute and subsequent five-minute cycle. Test offline/reconnect and reduced permissions.
- [ ] Inventory: compare Candy/Booster/Drug/Special quantities against Torn after Torn's documented cache delay. Check equipped and faction-owned items are not treated as free personal jump stock. Compare current market listing quantities and timestamps.
- [ ] Happy Jump: compare actual energy, happy, owned supplies, quote, company type/rating/perks/job points and booster/drug cooldown. Test both insufficient items and already-owned supplies. Confirm cost, missing data, and manual controls. Observe actual result only if you decide independently to perform the jump.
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
