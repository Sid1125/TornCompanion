# Torn API Data Catalogue

## Verified request pattern

Torn's official API documentation currently shows API v2 requests in the form:

- `https://api.torn.com/v2/user/basic?key=YOUR_KEY`

The extension currently tests these documented v2 user resource paths individually:

- `user/basic`
- `user/bars`
- `user/cooldowns`

The response is displayed as raw JSON during this integration milestone. Field-level mapping is deliberately deferred until each response schema and access requirement has been verified against the current v2 Swagger/playground.

## API key handling

- Key is entered by the user.
- Key is held in `chrome.storage.session` by the extension service worker.
- Key is never written to `chrome.storage.sync`, IndexedDB, repository files or logs.
- Requests go directly to `api.torn.com`.
- Disconnect removes the session key.

## Request policy

- Only explicit user refresh currently triggers API requests.
- Three selected resource requests are made concurrently.
- No automatic polling is enabled yet.
- API errors are surfaced without logging the key.
- Add additional endpoints only when required by a feature and verified in official docs.

## Official reference

https://www.torn.com/api.html
