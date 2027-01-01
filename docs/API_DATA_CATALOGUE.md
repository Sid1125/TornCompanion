# Torn API Data Catalogue

## Read-only resources currently requested

- GET /v2/user/basic
- GET /v2/user/bars
- GET /v2/user/cooldowns

Torn's API is read-only. The dashboard uses API v2 for basic, bars and cooldowns. The inventory selection is exposed as API v1 in Torn's current selection table and is requested separately only when the player opens Inventory and presses Load. Requests are sequential to avoid continuing with a key that the API has rejected. A permission error on one selection does not hide the other successfully retrieved sections.

## Response mapping

The dashboard adapter recognizes the API v2 response wrappers:

- Basic: profile.name, profile.level, profile.status.description or profile.status.state.
- Bars: bars.energy, bars.nerve, bars.happy, bars.life, each with numeric current and maximum.
- Cooldowns: cooldowns.drug, cooldowns.medical, cooldowns.booster, each a numeric number of seconds remaining (zero means ready).

The adapter tolerates older/unwrapped and object-shaped cooldown values, but the API v2 mapping above is the primary contract. Missing, malformed or differently shaped values are shown as unavailable rather than fabricated. Cooldowns are displayed as a snapshot at refresh time, not a live countdown.

## API key handling

- User enters their own 16-character key.
- Service worker stores it in chrome.storage.session.
- It is not written to sync storage, IndexedDB, repository files or logs.
- Requests go directly to api.torn.com.
- Disconnect removes the session key.

## Request policy

Torn documents a rolling limit of 100 individual requests per user per minute and warns that repeated invalid-key requests may temporarily block an IP. The extension uses three sequential requests per manual refresh and stops if Torn reports an invalid/disabled key. It does not poll automatically.

Official reference: https://www.torn.com/api.html


## Inventory compatibility

- User inventory: `GET https://api.torn.com/user/?selections=inventory&cat=CATEGORY&key=...` (API v1 selection).
- This is intentionally not sent to `/v2/user/inventory`.
- Torn caches the user inventory selection for 15 minutes. Category values are passed through exactly as entered; an "Incorrect category" response is shown rather than silently substituting another category.
- The inventory adapter is best-effort. It displays recognised item names and quantities and retains the raw response for inspection. It does not infer item effects or prices.
