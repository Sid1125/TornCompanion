# TornCompanion

A companion project for **Torn**, the browser-based crime RPG.

## Project status

Early setup. The product scope, target platform, technology stack, and feature priorities are not yet locked.

## Goals

- Build useful companion features around the player's Torn gameplay.
- Keep any interaction with Torn compliant with its rules and API terms.
- Prefer reliable, maintainable features over fragile automation.
- Keep secrets such as API keys out of source control.

## Planned discovery

Before choosing an architecture, define:

1. Target experience: web app, desktop app, browser extension, or a combination.
2. First release features and their priority.
3. Whether the app will use the official Torn API, manual inputs, or both.
4. Data storage and privacy requirements.
5. Deployment and hosting expectations.

## Development

No runtime or framework has been selected yet. The initial implementation should follow an agreed product scope rather than introduce an arbitrary stack.

## Security

- Never commit API keys, tokens, passwords, or personal account data.
- Use environment variables or a local, ignored configuration file for secrets.
- Request only the API permissions needed for the selected features.
