# Install v1.0.0-rc.8

## Ready-to-load ZIP
1. Extract the ZIP into a permanent folder. Confirm `manifest.json` is directly inside it.
2. Open Chrome or Chromium, visit `chrome://extensions`, enable Developer mode and select **Load unpacked**.
3. If upgrading an unpacked preview, replace files in the existing extension directory and select Reload. Do not remove the existing extension unless you intend to lose its extension-origin data. Back up important manual records first.
4. Select the extracted folder. Pin the toolbar icon if useful. Open Torn or reload an existing Torn tab.
5. Open the toolbar workspace, Settings, and enter a Torn API key. Never paste it in chat, GitHub or a Torn page. A session-only connection is the default; “remember” is optional and local.
6. Visit Gym, Items, Item Market, Awards, Bank or other supported Torn pages. An in-flow Companion panel should appear alongside the original game controls. Collapse it or disable **Show companion inside supported Torn pages** in Settings if desired. The In-page modules & compatibility section provides individual switches and placement presets. Start on Home for overall priorities. Initial cold sync can span multiple minute windows, and Torn's own server-side caches can delay inventory and quotes. Missing permissions do not block unrelated data.
7. Open settings to adjust API budget, automatic sync, background sync, notifications, quiet hours and individual alerts. Training & Journal and Merits & progress use optional selected-log and historical-stat reads; either can be disabled independently.

8. If you used earlier versions, optionally import previous history in **Settings → Private history & sync health** from each original surface (HUD and workspace). Only do this while connected to the account that owns those records. New observations are shared automatically.

## Build from source
```bash
git clone --branch intelligent-companion-preview https://github.com/Sid1125/TornCompanion.git
cd TornCompanion
npm ci
npm run typecheck
npm test
npm run build
```
Select the resulting `dist/` directory. Requires Node 22.12+.

## Acceptance
This is an unpacked release candidate, not Chrome Web Store distribution. Test with a real account using [the acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md). A full-access key is accepted, but a scoped key is preferable. You can disconnect at any time.
