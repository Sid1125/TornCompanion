# Companion visual system — RC13

The design is original, built for quick decisions inside Torn rather than reproducing another product. The existing action-first hierarchy is retained; the workspace is a separate analytic surface, not an enlarged HUD.

## Visual direction

- Graphite surfaces, warm brass action accents, clear green/red/amber states and readable neutral text. Warm light and system/native-match modes share semantic tokens. No external fonts, images, libraries or network requests.
- Compact desktop dock and resource strip; one scrollable content view, sticky shell and side navigation. On short desktop windows the same resources, blockers and current action stay available in a more compact layout.
- Clear primary action, secondary details, one next Happy Jump step and forecast, then alerts. The expanded guide presents five phases with verified completion only, not an implied automatic sequence.
- Workspace navigation groups Home, Training, Money, Merits & progress, Activities, Inbox and Settings. Search commands by label/group; keyboard Ctrl/Cmd+K, arrows, Enter, Escape. Torn links are explicit manual links.
- Native contexts retain conservative matching, small in-flow badges, collapse/expand and heading fallback; no native click or action. Module and theme preferences remain optional.
- Original compass/chevron brand mark and line icons. No decorative visual assets copied from Torn or competing tools.

## Reference principles

Public references informed interaction patterns only: [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh) and [UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), [Raycast visual refresh](https://www.raycast.com/blog/a-fresh-look-and-feel) and [action panel](https://manual.raycast.com/action-panel), [Steam Library](https://store.steampowered.com/libraryupdate), [Chrome extension UI guidelines](https://developer.chrome.com/docs/extensions/develop/ui), [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [TornTools](https://github.com/Mephiles/torntools_extension), and [Torn PDA](https://github.com/Manuito83/torn-pda). The references are not used as source code, logos, exact visual compositions or assets. The companion prioritizes its distinct account-intelligence workflow.

## Reproduce visual review

Use the independently captured RC12 production dist and current production dist. With Playwright and Chromium installed:

```sh
TC_VISUAL_DIST=/path/to/rc12/dist TC_VISUAL_OUT=/tmp/before python scripts/browser-visual-review.py
npm ci
npm run build
TC_VISUAL_OUT=/tmp/after python scripts/browser-visual-review.py
python scripts/browser-design-fixture.py
```

The 26 before/26 after screenshots show normal and narrow workspaces, HUD home, native badge and panel, and onboarding. They are synthetic account fixtures with simulated CAT/TornTools; the screenshots are not evidence of real Torn layout or installed-extension acceptance. The original production-bundle regression exercises all 18 supported contexts and actual interaction rather than only checking element existence. Additional desktop and theme captures and zoom-equivalent layout reflow checks are in the visual review package. Reduced effective viewport simulates actual zoom reflow; real browser zoom and real assistive technology remain acceptance items.
