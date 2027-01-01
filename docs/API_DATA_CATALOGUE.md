# Torn API Data Catalogue

## Read-only v2 resources currently requested

- `user/basic`
- `user/bars`
- `user/cooldowns`

Torn documents API v2 as a read-only interface. The app makes requests only after the player presses Refresh. Each selection is requested independently so a key missing permission for one selection does not hide successful results from the others.

## Dashboard field mapping

The dashboard adapter currently recognizes these response fields when present:

- Basic: `name`, `level`, `status.description` or `status.state`.
- Bars: `energy`, `nerve`, `happy`, `life`, each with numeric `current` and `maximum`.
- Cooldowns: `drug`, `medical`, `booster`, each with numeric `time` or `remaining` seconds.

The mapper is deliberately defensive: absent, malformed or differently shaped fields are shown as unavailable, never fabricated. Validate against an actual response from the user's key before expanding the field map.

## API key handling

- User enters their own 16-character key.
- Service worker stores it in `chrome.storage.session`.
- It is not written to sync storage, IndexedDB, repository files or logs.
- Requests go directly to `api.torn.com`.
- Disconnect removes the session key.

## Rate and request policy

Torn documents a rolling limit of 100 requests per user per minute and recommends requesting only the data needed. This prototype uses three explicit requests per manual refresh and does not poll automatically.

Official reference: https://www.torn.com/api.html
