# Torn Companion — Intelligent Companion v1.0 RC2

A local-first, read-only Chrome MV3 companion for Torn. The compact in-game HUD and full extension workspace share one responsive dark interface, designed to answer “what should I do next?” without repeated forms or refreshes.

## Install the release candidate

Download the packaged extension ZIP from the preview branch's CI artifact (or build from source), extract it, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked** on the extracted folder containing `manifest.json`. Open Torn and click the Companion pill. Click the toolbar icon to open the extension workspace and connect a key. The key is entered only there, not in the Torn page.

This is **1.0.0-rc.2**, pending live-account acceptance, not a general production certification. See [installation](docs/INSTALL.md) and [acceptance checklist](docs/REAL_ACCOUNT_TEST_PLAN.md).

## Automatic intelligence

- On opening Torn or the workspace, sync current resources, cooldowns, wallet and travel; refresh core data on a one-minute cadence and richer data on a five-minute cadence. Endpoint freshness, server cache timestamps, deduplication, pagination, shared rolling budget and backoff govern actual HTTP requests.
- Default request budget: 55 requests per rolling minute, configurable 10–70, below Torn's documented 100 per minute. Additional clients using the same key can consume its available budget. Optional background sync is off by default.
- Automatically resolve happy-jump inventory categories, item IDs, company and job-point evidence, market listings and quantities. Show estimates, missing inputs, current booster cooldown and manually confirmed preferences; no automatic purchases or drug use.
- Honor Hunter loads the official detail categories, ranks verified remaining progress and provides minimum energy effort where supported. Untracked honors are not assigned invented numbers.
- Money Advisor shows existing bank maturity and profit, illustrative public bank-term estimates where eligible, SYM incremental capital/benefit scenarios, current stock holdings and shop/listing comparisons. Travel estimates explicitly depend on observed capacity and last travel method; stock, sale timing and individualized bonuses remain uncertain.
- Daily Command Center prioritizes current urgency, near-complete tracked honors and finance actions. Training and net-worth history use actual separate observations; no fabricated trend data.
- Notifications cover energy/nerve, drug/booster/medical, bank, travel, SYM milestones, stacked-energy/supplies and refill goals. Automatically reconcile reminders, deduplicate, allow local quiet hours, 15-minute snooze, per-category switches and a global kill switch. Opening a notification only navigates; it never performs gameplay.

## Privacy and rules

All API calls are documented public API v2 GETs to `https://api.torn.com/` with an Authorization header. Key info restricts user selections to permitted reads; use the least privilege necessary. Keys are session-only by default; optional remembered key is stored in the extension's own IndexedDB, never Chrome Sync. No backend, analytics, undocumented endpoints, page scraping, or gameplay automation. Disconnect removes the key, API cache and scheduled notifications. Local planning histories are separate records and have their own clear control.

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
```

The build uses a separate bundled MV3 service worker, extension workspace, and isolated content IIFE. Load only `dist/`. See [release validation and limitations](docs/DEVELOPMENT_STATUS.md), [user guide](docs/USER_GUIDE.md), and [changelog](CHANGELOG.md). Previous implementation specifications and roadmap describe historical milestones, not guaranteed RC behavior.
