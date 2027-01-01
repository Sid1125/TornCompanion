# Torn Companion — User Guide

## Install the development build

1. Download the latest CI artifact named `torn-companion-extension` from GitHub Actions, or build locally using the development instructions in the README.
2. Extract the ZIP to a permanent folder.
3. Open `chrome://extensions` in Chrome.
4. Enable Developer mode.
5. Choose **Load unpacked** and select the extracted extension folder.
6. Open Torn. The Companion pill appears on Torn pages.

## Connect your API key

1. Open the Companion and Settings.
2. Create a Torn API key with only the selections you need.
3. Paste the 16-character key into the extension and connect.
4. The key is stored in Chrome session storage and is cleared when you disconnect or the browser session ends.

Suggested permissions:
- Minimal: basic, bars, cooldowns, inventory, gym, jobpoints.
- Limited: battlestats, money, networth, stocks (only if you want the relevant dashboards).

The extension does not need your Torn password.

## Happy-jump planning

1. Refresh the Overview to retrieve current bars and cooldowns.
2. Open Inventory and request the Candy category.
3. The planner recognises only happiness items with a sourced base effect.
4. Request market quotes individually for items you may need to buy.
5. Open Jump Planner, choose a target happiness and confirm any active modifiers.
6. Optionally enable the Ecstasy calculation. This is a planning calculation only; check cooldown and overdose risk in-game.
7. Review the required owned quantities, purchase quantities, estimated cost and warnings.
8. Use the manual checklist and record the result after you finish.

Important:
- No item is consumed, bought, sold or used by the extension.
- Unknown item effects are not guessed.
- A missing market quote is never treated as a zero-cost purchase.
- Market listings are cached and are not a guaranteed live purchase price.
- Happiness above the cap can reset at the next quarter-hour boundary.

## Training

Open Training and press Refresh training data. The extension requests battle stats, current gym and job points separately. It stores local snapshots so future versions can compare observed totals. It does not attribute all stat changes to a particular gym session.

## Finance

Open Finance and press Refresh finances. Money, networth and stock selections may require Limited access. Missing permissions are shown as unavailable; they do not prevent other modules from working.

## SYM II and jump history

Open Progress. Enter the verified current and target amounts for your SYM II benefit goal. This is a manual tracker because the extension does not yet have a confirmed API field for that specific upgrade requirement. Jump results can be recorded from the planner and are stored locally in IndexedDB.

## Privacy and scripting compliance

- API key: Chrome session storage only.
- Account snapshots, jump history, training history and goal progress: local IndexedDB.
- Preferences and small jump presets: Chrome Sync storage.
- No Companion backend, analytics or third-party data sharing. See [Privacy & API Usage](PRIVACY_AND_API_USAGE.md) for the full disclosure.
- API calls occur only after a user action.
- The extension does not scrape Torn pages, make hidden non-API requests, bypass CAPTCHA, or automate gameplay actions.
