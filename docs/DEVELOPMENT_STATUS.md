# RC3 implementation and validation

The preview branch extends RC2 (whose live connection was confirmed by the user). New reads checked against official Torn OpenAPI 6.29.2. Documented API v2 GET only, no scraping or gameplay automation.

## Release gates

- TypeScript typecheck, production MV3 build, 95 Vitest tests across 24 files, production and full npm audits.
- Actual bundled HUD and workspace exercised in Chromium at 360×800, 768×1024, and 1440×900: 66 responsive module/settings checks.
- Native Chromium worker fixture verifies actual fetch receiver, private Authorization header, core and extra reads, reminders and private history via intercepted synthetic schema-aware responses. Worker contract tests cover Chrome messaging/storage/alarms and IndexedDB separately.
- Full installed MV3 browser validation and real account response variations remain acceptance steps. No actual user key was accessed or requested. RC2 works live; RC3 new reads require live comparison.
- New private histories are account-scoped and shared across surfaces. Legacy migration is explicit because prior records did not have a verified account owner; preferences and presets remain local shared settings.
- Request budget protects this extension, not other clients. Cold sync may span several budget windows; core reads reserve capacity and deferred extras resume.
- Market quotes are server-cached (hourly) and only distinct server cache observations are captured. Inventory is cached. Scope failures, partial category coverage and unavailable market prices are not assumed to be zero.
- Untracked honors/medals cannot be ranked. Time to unlock, bank bonuses, market sale, travel availability, stock gain and education timing are conditional estimates. Gym modifiers do not guarantee exact training gains. Planner opportunities are informational only.
- Happy Jump alternative search is bounded; it is not a proof of global optimum. Current booster room and wallet estimates do not promise future availability or successful outcome.
- Notifications are observational and best-effort, subject to browser/OS sleep, quiet hours, freshness and permissions. No automatic gameplay, Web Store submission, release tag or main merge before acceptance.

See [acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md) and [privacy](PRIVACY_AND_API_USAGE.md).
