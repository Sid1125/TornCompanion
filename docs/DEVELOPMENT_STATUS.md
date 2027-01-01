# RC4 implementation and validation

RC4 extends the tested RC3 preview. New selections and request parameters checked against official Torn OpenAPI 6.29.2 and official API usage rules. Only documented v2 GETs are used. Actual gameplay remains entirely manual.

## Release gates

- TypeScript, production MV3 build, 109 Vitest tests across 26 files, production-only and complete dependency audit.
- Actual bundled HUD and workspace exercised in Chromium at 360×800, 768×1024 and 1440×900: 72 responsive module/settings checks, including the new Insights and Money views, interacting with the journal filters and protection toggle.
- Native Chromium worker browser regression verifies private key header, native fetch, connection, refresh, extra selection reads, selected log filtering, historical stats, activity and training records, notifications and disabling the journal. All responses are synthetic schema-aware fixtures; no real API key or user's private responses exercised.
- Integration tests cover custom log scope, nanostamp pagination and deduplication, partial coverage, history account isolation and raw log field exclusion, historical-counter matching, stock payout math, and constrained-budget scheduler rotation through recreated AccountSync instances.
- No full installed MV3 live-account validation of RC4. RC2 was confirmed working by the user; all new integrations require real-account comparison and possible schema variation fixes before production certification.

## Limitations

- Calendar-window historical stats are dated API observations; each metric's actual interval is shown. Missing/reset values are not invented. Past merit pace is only an estimate for exact reconciled counters.
- Dynamic log titles and data vary; only selected, explicitly matched types and numeric observed energy are interpreted. Up to 300 log rows/day per scan; partial scopes and truncated scans are disclosed. No guessed happy or training gain from a drug→gym sequence. Archive aggregates are gathered only on successful scans of a previous day, so offline gaps are possible.
- Inventory subtotal covers only fresh complete synced personal categories with tradability metadata. Protected collection/consumable items are omitted from sale review. Quotes and catalogues are cached; listing proxies do not prove liquidity or guaranteed sale. Stock yields exclude price movements/exit fees, and unparsed/passive bonuses remain unpriced; additional capital and full-block yield are separate.
- Budget is local to this extension; all user's other API clients count toward Torn's limit. Cache, continuation, and low-budget rotation help but initial sync is not instantaneous.
- Private history is account-scoped; settings and manual presets remain extension-local shared settings. Journal off prevents additional selected log reads; older summary history remains until cleared.
- Extension-host fixture simulates Chrome APIs and uses native Chromium worker fetch; an installed real extension in the user's profile is still required. No Chrome Web Store submission, main merge or release tag before acceptance.

See [live acceptance](REAL_ACCOUNT_TEST_PLAN.md), [API catalogue](API_DATA_CATALOGUE.md) and [privacy](PRIVACY_AND_API_USAGE.md).
