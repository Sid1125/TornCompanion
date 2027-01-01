> Historical planning reference. For current RC1 behavior and remaining acceptance gates, see [Development Status](DEVELOPMENT_STATUS.md) and [Real Account Test Plan](REAL_ACCOUNT_TEST_PLAN.md).

# Torn API Data Catalogue

## Read-only resources currently requested

- GET /v2/user/basic
- GET /v2/user/bars
- GET /v2/user/cooldowns
- GET /v2/user/inventory?cat=CATEGORY&offset=0&limit=250
- GET /v2/user/stocks (Limited access)
- GET /v2/user/battlestats (Limited access)
- GET /v2/user/gym
- GET /v2/user/jobpoints
- GET /v2/user/money (Limited access)
- GET /v2/user/networth (Limited access)
- GET /torn/?selections=items (API v1 public item ID catalogue)
- GET /v2/torn/stocks (API v2 public stock metadata)
- GET /v2/market/{itemId}/itemmarket (public market quote)

Torn's API is read-only. The dashboard uses API v2 for basic, bars and cooldowns. The inventory selection uses the API v2 user inventory endpoint and is requested separately only when the player opens Inventory and presses Load. The full public item catalogue uses its API v1 selection; stock metadata uses the stable API v2 `/torn/stocks` endpoint. The API v2 item-details route requires explicit item IDs and is not a replacement for the all-items catalogue. Requests are sequential to avoid continuing with a key that the API has rejected. A permission error on one selection does not hide the other successfully retrieved sections.

## Response mapping

The dashboard adapter recognizes the API v2 response wrappers:

- Basic: profile.name, profile.level, profile.status.description or profile.status.state.
- Bars: bars.energy, bars.nerve, bars.happy, bars.life, each with numeric current and maximum.
- Cooldowns: cooldowns.drug, cooldowns.medical, cooldowns.booster, each a numeric number of seconds remaining (zero means ready).

The adapter tolerates older/unwrapped and object-shaped cooldown values, but the API v2 mapping above is the primary contract. Missing, malformed or differently shaped values are shown as unavailable rather than fabricated. Cooldowns are displayed as a live estimate projected from the last successful refresh timestamp; the underlying API value is a snapshot.

## API key handling

- User enters their own 16-character key.
- Service worker stores it in chrome.storage.session.
- It is not written to sync storage, IndexedDB, repository files or logs.
- Requests go directly to api.torn.com.
- Disconnect removes the session key.

## Request policy

Torn documents a rolling limit of 100 individual requests per user per minute and warns that repeated invalid-key requests may temporarily block an IP. The Overview refresh makes three sequential requests. Other modules issue only the specific selections requested by the user, and inventory pagination is bounded. Invalid/disabled keys are cleared immediately. No module polls automatically.

Official reference: https://www.torn.com/api.html


## Inventory and market compatibility

- User inventory: `GET https://api.torn.com/v2/user/inventory?cat=CATEGORY&key=...` (API v2, Minimal access). A supported category is required; the UI offers Torn's category enum, and requests one category at a time. Results are paginated in bounded 250-row pages.
- Item market: `GET https://api.torn.com/v2/market/{itemId}/itemmarket` (Public access). The endpoint returns the item market's globally cached listings and average price; it is queried only when the user requests a quote for a recognised inventory item.
- The inventory adapter validates item names and numeric quantities before allowing happy-jump planning. It requests Candy, Booster, Drug and Special categories in bounded 250-row pages; unrecognised or incomplete responses block planning instead of assuming zero owned items. The raw first page is retained for inspection.
- Market quotes are time-stamped estimates. The lowest listing's available amount is tracked separately from its price. The jump optimiser only treats that quoted quantity as priced stock; any additional required quantity remains explicitly unpriced. Market listings are globally cached and are not a guaranteed executable purchase price.


## Happy-jump rules references

The item-effect catalogue is based on the official Torn Wiki pages for [Happy](https://wiki.torn.com/wiki/Happy), [Candy](https://wiki.torn.com/wiki/Candy), [Drug](https://wiki.torn.com/wiki/Drug), [Energy](https://wiki.torn.com/wiki/Energy), [Sweet Shop](https://wiki.torn.com/wiki/Sweet_Shop) and [Grocery Store](https://wiki.torn.com/wiki/Grocery_Store). User-confirmed modifiers are not inferred from the API. Company specials, faction candy bonuses, book effects, event multipliers and cooldown reductions must be checked by the player before relying on a plan.
