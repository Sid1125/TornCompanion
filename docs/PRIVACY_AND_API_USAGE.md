# Privacy and Torn API Usage

Torn Companion is a browser extension for the user's personal Torn account. It uses only the official, read-only Torn API for account data and does not automate gameplay.

| Required disclosure | Torn Companion behaviour |
|---|---|
| Purpose of use | Personal dashboards, inventory-aware happy-jump planning, training/financial tracking, reminders and manual preparation checklists. |
| Data received | Only the API selections the user explicitly requests: basic, bars, cooldowns, inventory, public item catalogue and market item listings, battle stats, gym, job points, money, networth, user stock holdings and public stock metadata. |
| API key storage | Chrome session storage. The key is not written to Sync, IndexedDB, repository files or logs. |
| Account data storage | Locally in the browser. Current dashboard values stay in UI memory; jump history, goal progress and training/finance snapshots are stored in IndexedDB. |
| Data shared with | Nobody. No Companion backend, analytics service or third-party data transfer is used. |
| Data use | Local calculations and display only. No resale, profiling or advertising. |
| Data deletion | Disconnect clears the session API key. The Progress tab has a control to delete local jump history, SYM goal, training and finance snapshots. |
| Request behaviour | Torn API requests are made only in response to explicit user actions. No background polling or page scraping. |
| Gameplay actions | No buying, selling, consuming, using drugs, refilling energy, training, attacking, form submission, CAPTCHA bypass or other game actions are automated. |

## API access guidance

Use the lowest access level that covers the selections you choose. Minimal access is sufficient for basic bars, cooldowns, inventory, gym and job points. Limited access may be required for battle stats, money, networth and stock information. The extension displays selection errors instead of requesting broader permissions automatically.

## Local data controls

- **Disconnect:** clears the API key from Chrome session storage.
- **Clear local history and snapshots:** deletes IndexedDB jump history, SYM II manual progress, training snapshots and finance snapshots. This is irreversible.
- Chrome Sync preferences and jump presets are separate and are not deleted by that control.


## Intelligent Companion preview additions

The preview stores a short-lived local cache for user/basic, user/bars and user/cooldowns responses in Chrome local storage. Cache entries are keyed by selection and never contain the API key or a request URL. The cache remains on the user's device and can be cleared through Chrome extension storage controls. The connected API key remains in Chrome session storage.

When the user opens Torn with a connected key, the extension automatically refreshes these read-only selections. Cooldown notifications are synchronized from the returned cooldown snapshot using Chrome alarms. Energy/nerve reminders are scheduled only when the API supplies validated regeneration values. Notifications prompt the user to open Torn and verify readiness. No gameplay action is performed. Cache entries are cleared when the key is changed or disconnected.
