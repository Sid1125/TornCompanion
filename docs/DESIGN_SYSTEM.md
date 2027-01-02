# RC16 product layout update

The design continues the RC14 neutral token system, with original compact line icons and data-first primitives rather than copied game/third-party art. The default HUD is a resource register, next decision, brief jump status and relevant reminders/links. Inventory uses actual aligned sortable rows; the workspace keeps detailed intelligence behind context-specific sections. Native adapters start collapsed and fail closed for overlapping or resizing inline matches. Prior themes, scroll isolation and preference controls remain. Legacy analytical styles remain in use; the CSS is not yet a wholly consolidated from-scratch system.

# Companion visual system — RC14

RC14 responds to feedback that RC13 still looked AI-generated. Visual patterns are not reliable proof of how a design was made; they are useful critique heuristics. We chose a mature, compact desktop-tool direction rather than a dashboard template. The design is original.

## Research and decisions

| Pattern to avoid | RC14 implementation |
|---|---|
| Every section in an identically rounded, bordered card | One neutral canvas; flat registers, ruled sections and row lists. Surface elevation reserved for actual floating HUD/dialog. |
| Repeated colored edge stripes, decorative badges and headings | Neutral hierarchy; color conveys actual warning/progress status. Remove decorative captions/redundant headings, retain source/age and actionable labels. |
| Oversized metrics, all elements competing for attention | Main recommendation at the top of Home; account readings in a single register; supporting Happy Jump and alerts in a separate rail. Narrow layout preserves reading order. |
| Multiple equivalent primary buttons and repeated calls to action | One primary manual action per workflow; secondary details as text links. Finance actions grouped into a phase-filtered ledger. |
| Generic widgets instead of information structure | Owned inventory ledger, search/filter toolbar, grouped preference sections; precise progress and evidence remain accessible. |

References: [linear visual refresh](https://linear.app/now/behind-the-latest-design-refresh), [NN/g minimalist design](https://www.nngroup.com/articles/aesthetic-minimalist-design/), [NN/g visual hierarchy](https://www.nngroup.com/articles/principles-visual-design/), [Carbon data table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), [Supercharge design pattern critique](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design), and [NN/g data-ink ratio](https://www.nngroup.com/articles/designing-effective-infographics/). These inform the design; no assets or proprietary interface copied.

## Design rules

Use compact neutral typography, square or subtly rounded controls, thin dividers, restrained blue text links, semantic status colors and tabular figures. Preserve the single scroll container and sticky navigation. Home is a decision view, not a data dump; the HUD remains actionable without needing the workspace. Guidance and source limitations are information, not decoration. Settings are organized by connection, appearance, native integration, sync and notifications. Keep the original privacy model and all 18 native contexts; there is no new game interaction, dependency or permission.

Capture RC13 and RC14 production builds using the same fixture, viewport and evidence. Screenshots demonstrate real rendered bundle appearance on a synthetic host, not installed extension behavior on a live account. Actual Torn/TornTools/CAT layouts and subjective user acceptance remain open.

---

# Historical visual system — RC13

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
