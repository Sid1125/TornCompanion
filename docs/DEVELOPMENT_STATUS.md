# RC2 implementation and validation

The preview branch builds on main and the existing v0.6 intelligent preview. Current API schema checked against official Torn OpenAPI version 6.29.2 (the real public schema, not invented UI fixtures). Scripting boundary: documented read-only API, no scraping or automated gameplay.

## Release gates

- RC2 hotfix: confirmed native Chromium worker fetch called with an invalid receiver produced the exact RC1 connection error. The production worker now runs a live native-fetch regression against intercepted synthetic API requests, alongside the existing fixture checks.

- TypeScript typecheck and production MV3 build passed. Vitest: 84 tests / 22 files passed, including unit/adapters/request-governor/worker integration. Both production-only and full npm dependency audits reported 0 vulnerabilities.
- Real headless Chromium tested actual bundled HUD and workspace with synthetic account fixtures at 360×800, 768×1024, and 1440×900: 60 responsive module/settings checks and no page errors.
- The browser fixture injects an isolated mock chrome runtime and retimes synthetic API observations; no calls to Torn are made. The worker integration suite separately exercises Chrome message/alarms/storage contracts with mocked APIs and IndexedDB.
- Full installed MV3 browser validation is a remaining acceptance step: the execution environment prevented the full Chrome extension-host process from launching. No real account/key was accessible or requested in chat.
- Local snapshots are origin-specific (HUD vs workspace) as in the preview; no false claim of shared private history. Key and response cache are handled exclusively by extension worker.
- Market quotes are cached by Torn (hourly); inventory is also server-cached. No promise of instant live stock or market sale. Rate-limit budget protects this extension only, not other clients.
- Honor progress is not always published; untracked effort is unavailable. Bank APR, travel economics and stock benefit values are estimates conditional on actual data and explicit assumptions, not guaranteed returns.
- Happy Jump estimates do not guarantee a successful jump, exact future happy, availability, overdose outcome, or eligibility. Notification "ready" is observational, not gameplay automation.
- No Web Store submission, release tag or main merge until live-account acceptance.

See [acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md) and [privacy](PRIVACY_AND_API_USAGE.md).
