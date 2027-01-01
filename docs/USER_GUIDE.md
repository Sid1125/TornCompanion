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
2. Open Inventory and load the happy-jump inventory set (Candy, Booster, Drug and Special).
3. Load the public Torn item catalogue so owned items and unowned purchasable items can be matched to item IDs.
4. In Jump Planner, use **Get market quotes for all recognised happy items** to request sequential item-market quotes, or quote individual items in Inventory.
5. Open Jump Planner, choose a target happiness and confirm active candy, Grocery Store, Sweet Shop, Adult Novelties and cooldown modifiers.
6. Review Xanax energy and happiness contribution together; the same doses are counted once.
7. Optionally enable the Ecstasy calculation. This is a planning calculation only; check cooldown and overdose risk in-game.
8. Review owned quantities, purchase quantities, lowest-listing quantity limits, total estimated cost, cash-budget status and warnings.
9. Use the manual checklist and record the result after you finish.

Important:
- No item is consumed, bought, sold or used by the extension.
- Unknown item effects are not guessed.
- A missing market quote is never treated as a zero-cost purchase.
- The planner only prices the quantity available at the lowest quoted listing; additional units remain unpriced until you refresh or inspect other listings.
- Market requests use your session API key (the endpoint is public-access level, but still requires an API key).
- Market listings are cached and are not a guaranteed live purchase price.
- Happiness above the cap can reset at the next quarter-hour boundary.

## Training

Open Training and press Refresh training data. The extension requests battle stats, current gym and job points separately. It stores local snapshots so future versions can compare observed totals. It does not attribute all stat changes to a particular gym session.

## Finance

Open Finance and press Refresh finances. Money, networth and stock selections may require Limited access. Missing permissions are shown as unavailable; they do not prevent other modules from working.

## SYM II and jump history

Open Progress and refresh SYM holdings. The tracker reads user stock holdings and the public stock catalogue to calculate completed blocks, the next share increment and its estimated current cost. The separate cash goal is manual; the default target is 300m and should be checked against your current plan. Jump results can be recorded from the planner and are stored locally in IndexedDB.

## Privacy and scripting compliance

- API key: Chrome session storage only.
- Account snapshots, jump history, training history and goal progress: local IndexedDB.
- Preferences and small jump presets: Chrome Sync storage.
- No Companion backend, analytics or third-party data sharing. See [Privacy & API Usage](PRIVACY_AND_API_USAGE.md) for the full disclosure.
- API calls occur only after a user action.
- The extension does not scrape Torn pages, make hidden non-API requests, bypass CAPTCHA, or automate gameplay actions.


## Local reminders

On Overview, use the drug cooldown reminder button to schedule a local Chrome notification. The reminder is based on the last successful API snapshot and does not poll Torn or confirm that the cooldown is actually ready; verify in-game.


For the final live-account checks, follow [Real-account Test Plan](REAL_ACCOUNT_TEST_PLAN.md). Never share your API key or raw account response.