> Historical planning reference. For current RC1 behavior and remaining acceptance gates, see [Development Status](DEVELOPMENT_STATUS.md) and [Real Account Test Plan](REAL_ACCOUNT_TEST_PLAN.md).

# Release Checklist

## Before v1.0

- [ ] Complete [Real-account Test Plan](REAL_ACCOUNT_TEST_PLAN.md), including user inventory response and category values.
- [ ] Confirm the API v1 public item catalogue resolves all happy-item IDs in its single full-catalogue response.
- [ ] Confirm item names and numeric quantities across Candy, Booster, Drug and Special inventory categories.
- [ ] Confirm item-market quote mapping, including `amount`/`quantity` at the lowest listing, against a real response.
- [ ] Verify every enabled selection and required access level.
- [ ] Verify candy, Xanax, DVD, special-item values, cooldowns, Sweet Shop/Grocery Store/Adult Novelties modifiers against current game rules.
- [ ] Test happy-jump calculations with owned items, unowned catalogue items, bounded listing quantities, partial quotes, unknown prices, company bonuses, cooldown reductions and Ecstasy option.
- [ ] Test IndexedDB jump history, SYM progress, training and finance snapshot persistence across extension reloads.
- [ ] Test local drug and booster cooldown reminders.
- [ ] Confirm SYM share holdings, block increments and market price with the user's Limited-access key; confirm the user's next-block cash goal.
- [ ] Validate training and finance field mappings with real responses.
- [ ] Verify HUD appearance on Torn pages at common viewport sizes.
- [ ] Confirm the extension never scrapes inactive pages or performs gameplay actions.
- [ ] Run typecheck, all unit tests and production build.
- [ ] Install the release ZIP from a clean Chrome profile.
- [ ] Review privacy and API key disclosures.
- [ ] Tag the release and publish the packaged ZIP.

## Known real-account validation gate

The developer cannot verify a user's private API response or access level without the user testing the extension. Do not describe v1.0 as production-ready until the user confirms inventory, market quotes and account dashboards work with their own key.
