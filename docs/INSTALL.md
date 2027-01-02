# Install v1.0.0-rc.16

## Ready-to-load ZIP
1. Extract the ZIP into a permanent folder. Confirm `manifest.json` is directly inside it.
2. Open Chrome or Chromium, visit `chrome://extensions`, enable Developer mode and select **Load unpacked**.
3. If upgrading an unpacked preview, replace files in the existing extension directory and select Reload. Do not remove the existing extension unless you intend to lose its extension-origin data. Back up important manual records first.
4. Select the extracted folder. Pin the toolbar icon if useful. Open Torn or reload an existing Torn tab.
5. Open the toolbar workspace, Settings, and enter a Torn API key. Never paste it in chat, GitHub or a Torn page. A session-only connection is the default; “remember” is optional and local.
6. Visit Gym, Items, Item Market, Awards, Bank or other supported Torn pages. A compact in-flow Companion strip should appear alongside the original game controls; use Expand for details. Disable **Show companion inside supported Torn pages** in Settings if desired. The In-page modules & compatibility section provides individual switches and placement presets. Start on Home for overall priorities. Initial cold sync can span multiple minute windows, and Torn's own server-side caches can delay inventory and quotes. Missing permissions do not block unrelated data.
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
python scripts/release-zip.py TornCompanion-1.0.0-rc.12.zip
```
Select the resulting `dist/` directory. Requires Node 22.12+.

## Acceptance
This is an unpacked release candidate, not Chrome Web Store distribution. Test with a real account using [the acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md). A full-access key is accepted, but a scoped key is preferable. You can disconnect at any time.

## After upgrading to RC9
Choose a focus on Home or Settings once. All targets, wallet reserves and market thresholds are optional. Goals load only after the account is verified, so the first cold sync may take a moment. Use **Basic reads** to disable optional journal and historical-progress queries or **Detailed insights** to enable them where your key permits. Keep/watch buttons appear inside Items/Item Market and the workspace. Personal preferences can be copied from Settings → Personal goals & spending guard → Transfer preferences; the JSON contains no credentials, account ID or history. Preserve the existing extension directory when upgrading.

## RC10 upgrade
Your existing wallet target and explicitly selected stock goal now participate in optional conservative cash earmarking, enabled by default. Review **Money → Money & stocks → Cash allocation**. Toggle **Protect wallet and selected stock goals from other spending** under Settings → Personal goals → Optional targets & wallet reserve if you want tracking only. No saved goals means no additional earmarking. Existing Happy Jump cash floor and preferences keep their prior behavior.

## Public-beta setup

Start with Basic reads or only the key permissions listed by key info, then optionally enable Detailed insights and the separate crime evidence switch. A Full Access key is not required for unrelated features. In-page badges work only on supported focused visible rows; if layout is unsupported, use the heading panel or workspace. Use the compact toggle and module presets alongside other extensions; lower the local budget when sharing Torn's API cap. Brave/Edge and real TornTools/CAT profiles still require acceptance. See the compatibility matrix and live test plan.


## RC12 upgrade

Preserve the existing unpacked directory and extension ID to retain private history. Older manual plans may appear as **Adopt older shared manual plans into this account** in Settings. Confirm only while connected to the account that owns them. Adoption is one-time and account-private; old shared copies are removed after success. Portable preference export excludes private manual notes/scenarios. Progress sync controls personal crime and racing reads; Basic reads disables them. Faction chain alert is off by default.


After reloading, choose graphite dark, warm light or native-match in Settings. The workspace command search is Ctrl/Cmd+K; the HUD's minimal mode is optional. If prior sync failure recurs, prepare the redacted sync support report from advanced Settings rather than sharing API keys or browser logs.

For RC15 native-page troubleshooting, open the **HUD Settings inside that Torn tab → Native page diagnostics**. The workspace deliberately does not read another tab's DOM. Refer to [the native integration audit](NATIVE_INTEGRATION_AUDIT.md) for the exact live acceptance checklist.
