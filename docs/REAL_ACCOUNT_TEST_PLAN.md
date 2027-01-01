# Real-account validation plan

This is the final pre-v1.0 gate. Use your own Torn account and API key locally in the extension. Never paste the API key into chat, GitHub issues, screenshots, logs or exported files.

## 1. Connect and overview

1. Create a custom Torn API key with only the required selections.
2. Start with Minimal access: `basic`, `bars`, `cooldowns`, `inventory`, `gym`, `jobpoints`.
3. Connect in the Companion settings and refresh Overview.
4. Confirm player name, level, energy, happy, nerve, life and cooldown values match Torn.
5. If a selection fails, note the selection name and error text only. Do not share the key.

## 2. Inventory and item catalogue

1. Open Inventory and load Candy, Booster, Drug and Special.
2. Confirm all four categories load without an API error.
3. Confirm a known owned item appears with the correct name, item ID and quantity.
4. Load the public item catalogue and confirm an unowned known happy item resolves to the correct item ID.
5. If a category fails, capture only the category, error message and whether the raw response shape was recognised.

Inventory is cached by Torn per category. A recently changed inventory may not appear immediately.

## 3. Market quotes and happy-jump planner

1. Request a quote for one owned happy item and one unowned item.
2. Confirm lowest listing price, available quantity and average price are shown separately.
3. Select a target below your current happy to confirm no extra items are planned.
4. Test a plan that can be fulfilled from owned items only.
5. Test a plan requiring purchases and confirm only the quoted quantity at the lowest price is costed.
6. Confirm any quantity beyond quoted listing availability is labelled unpriced and makes the plan non-feasible until another quote or manual verification.
7. Confirm Xanax energy/happiness is counted once, not as both an item purchase and a separate happy bonus.
8. Review candy/faction/book/event/Grocery Store, company and cooldown modifiers manually against your current situation.
9. Do not execute the in-game actions from the plan without checking current cooldowns, overdose risk and the quarter-hour happiness reset.

## 4. Training and finance

1. If desired, add Limited access for `battlestats`, `money`, `networth` and `stocks`.
2. Refresh Training and compare battle stats, gym and job points with Torn.
3. Refresh Finance and compare wallet, bank, vault, Cayman, points and networth where the key exposes them.
4. Missing fields should show unavailable; they must not be inferred as zero.

## 5. SYM benefit tracker

1. Refresh SYM holdings with the Limited-access `stocks` selection.
2. Confirm owned SYM shares against the Stock Exchange.
3. Confirm the next block share target and current share price.
4. Confirm the manual cash goal target is still the intended $300m budget. It is a savings target, not a substitute for the shares-based benefit requirement.

## 6. Persistence and release package

1. Record a test jump without consuming any item through the extension.
2. Reload Torn and confirm local jump history and SYM goal persist.
3. Refresh Training/Finance twice and confirm deltas are calculated only from two valid snapshots.
4. Schedule a local reminder and confirm it fires without an API request.
5. Install the CI ZIP in a clean Chrome profile and verify the HUD loads on Torn.

## What to report back

Share only:
- which numbered step passed or failed;
- selection/category name;
- exact error message with any key/token removed;
- whether a displayed value differed from Torn, and by how much;
- optional redacted raw response with player ID, API key, names, wallet/bank details and other private data removed.

Never send the API key. Never upload raw account responses to the public repository.
