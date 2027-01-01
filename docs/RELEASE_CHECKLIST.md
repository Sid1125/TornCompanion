# Release Checklist

## Before v1.0

- [ ] Confirm user inventory response and category values with a real account.
- [ ] Confirm item IDs, names and quantities against the API response.
- [ ] Confirm item-market quote mapping against a real response.
- [ ] Verify every enabled selection and required access level.
- [ ] Verify happiness item values and modifiers against current game rules.
- [ ] Test happy-jump calculations with owned items, quoted prices, unknown prices and Ecstasy option.
- [ ] Test IndexedDB history persistence across extension reloads.
- [ ] Test SYM II manual goal persistence and confirm the exact target with the user.
- [ ] Validate training and finance field mappings with real responses.
- [ ] Verify HUD appearance on Torn pages at common viewport sizes.
- [ ] Confirm the extension never scrapes inactive pages or performs gameplay actions.
- [ ] Run typecheck, all unit tests and production build.
- [ ] Install the release ZIP from a clean Chrome profile.
- [ ] Review privacy and API key disclosures.
- [ ] Tag the release and publish the packaged ZIP.

## Known real-account validation gate

The developer cannot verify a user's private API response or access level without the user testing the extension. Do not describe v1.0 as production-ready until the user confirms inventory, market quotes and account dashboards work with their own key.
