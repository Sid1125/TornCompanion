# RC16 additions

See [RC16 product and cache review](RC16_CACHE_AND_PRODUCT_REVIEW.md) for current validation counts, actual tested surface types and page-by-page matrix. The production worker was exercised in Chromium with intercepted API and simulated extension runtime, including remembered worker/session recreation and concurrent sender roles. Actual production UI clicks and HUD reopening were measured separately using the fixture bridge. Full Chrome installation launch failed before registration on OS process-singleton socket restriction. No genuine installed/live/third-party coexistence acceptance claim.

---

# RC15 compatibility and acceptance matrix

No installed or live account validation is claimed by a fixture. RC15 additionally inspected real page structures and prior-extension host presence in the connected Brave session. This is baseline evidence only; RC15 has not yet been installed into that live profile. All included fixtures use synthetic account data, intercept network responses, and do not perform gameplay actions.

| Surface | Tested in this environment | Still required |
|---|---|---|
| Chromium 143 headless shell | Production content bundle at 360×800, 768×1024, 1366×768, 1440×900, 1920×1080; HUD/workspace, 18 contextual routes, new badge focus/visibility and review keyboard interactions; native browser worker fixture | Actual Torn site and browser extension profile |
| Full Chrome for Testing 143.0.7499.169 | Attempted unpacked MV3 persistent-context launch; environment rejected process-singleton socket with Operation not permitted before profile startup | Run installed fixture in normal local full Chrome; confirm live profile separately |
| Chrome normal profile, Brave, Edge | Not available here; manifest targets Chromium MV3 (no implication of store acceptance) | Each real browser with normal user profile; manual live acceptance |
| TornTools / CAT | Simulated toolbar/overlay fixtures; real Brave baseline contained TornTools/CAT structural markers, but updated coexistence not yet accepted | Side-by-side genuine installed extensions, both individually and together; no native control overlap |
| Torn PDA | Not a supported MV3 install target; no own PDA port | Do not claim compatibility; external API clients share user-level limits |
| Dark / light | Neutral dark, neutral light, native active-page theme transition, system workspace, minimal mode; badge fixture dark/light hosts | Actual game themes and typography on real account |
| Account variants | Synthetic reduced scopes, unknown/stale fields, stacked energy, partial logs, small wallet, protected inventory, conflicting goals, account switch and same-account restore | Beginner/intermediate/veteran consenting account cases, actual no-job/faction and travel variations |

Reproduce bundle tests with official Chromium executable:
```sh
npm ci && npm run build
TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-fixture.py
TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-context-fixture.py
TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-badges-fixture.py
TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-worker-fixture.py
TC_CHROMIUM=/path/to/chrome-headless-shell python scripts/browser-intelligence-worker-fixture.py
TC_FULL_CHROMIUM=/path/to/full/chrome python scripts/browser-installed-fixture.py
```

Python scripts require Playwright installed. Last command uses actual unpacked MV3 registration, service worker, disconnected workspace and intercepted host content injection. It is not a live-account check, even when it passes. Then apply [real-account acceptance](REAL_ACCOUNT_TEST_PLAN.md) using a scoped key entered only in extension workspace. Do not paste keys or raw private responses into issue reports.


RC13 additionally ran keyboard dialog focus trapping, explicit return, command navigation, and 125% zoom-equivalent reduced CSS viewports. Real browser toolbar zoom, assistive tech and actual Torn native controls remain unverified. See DESIGN_SYSTEM and DEVELOPMENT_STATUS.

RC15 adds native-root fixture and diagnostic coverage; see [page-by-page audit and live gate](NATIVE_INTEGRATION_AUDIT.md).
