# Install the development build

## Requirements

- Google Chrome or Chromium
- Node.js 22 or newer
- Git

## Clone and build

```bash
git clone https://github.com/Sid1125/TornCompanion.git
cd TornCompanion
npm install
npm run typecheck
npm test
npm run build
```

## Load into Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose the generated `dist/` directory.
5. Open or refresh Torn at https://www.torn.com/.

The floating **TORN COMPANION** pill should appear near the upper-right of the page. Click it to expand the panel. Open the gear menu to connect a Torn API key.

## API key safety

Use a custom Torn API key with only the permissions required by the features you intend to use. The current prototype holds the key in Chrome session storage and sends requests directly to the official Torn API. It does not send the key to this GitHub repository or a Torn Companion server.

The key is cleared when the browser session ends or when you press Disconnect. Never paste your API key into GitHub issues, source files or chat messages.

## Current prototype limitations

- Overview shows raw API JSON while response fields are being validated.
- Jump planner is a saved preset plus a manually checked workflow.
- No gameplay action is automated.
- Presets sync through Chrome Sync; active checklist progress stays local.
- No automatic API polling or browser notifications are enabled yet.
