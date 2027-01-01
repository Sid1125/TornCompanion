# Torn API Data Catalogue

## Official v2 request format

Torn's official API documentation shows v2 user resources in the form `https://api.torn.com/v2/user/basic?key=YOUR_KEY`.

The extension currently requests `user/basic`, `user/bars` and `user/cooldowns` only when the player presses Refresh. Responses are displayed as raw JSON until the exact field schemas and access levels are verified against the official v2 Swagger/playground.

## API key handling

- User enters their own 16-character key.
- Service worker stores it in `chrome.storage.session`.
- It is not written to sync storage, IndexedDB, repository files or logs.
- Requests go directly to `api.torn.com`.
- Disconnect removes the session key; it is not persisted across browser sessions.

## Request policy

- Explicit user refresh only; no automatic polling.
- Three selected resource requests are made concurrently.
- Errors are surfaced without logging the key.
- Add endpoints only when required and verified.

## Official reference

https://www.torn.com/api.html
