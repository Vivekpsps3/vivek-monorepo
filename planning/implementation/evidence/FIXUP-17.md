# FIXUP-17 — Put app home pages first in the workspace switcher

- Leaf [#605](https://github.com/Vivekpsps3/vivek-monorepo/issues/605), parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole worker on `agent/fixup-17` in `/tmp/vivek-fixup-17`. [Claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/605#issuecomment-7264499123)
- Fresh base `f9172df964aff6e282b1ce542c0c9b9318b784c1`. Tested product `85b9eff31cc24a885ad20924e99865f32e83f99f`.
- NAV-01 (`35c9f241`) and FIXUP-01 (`57caac17`) are main ancestors. Fresh main still has canonical app sections, a vault guard, and direct Clinic and Gym links. No competing claim or open PR at selection.

## Acceptance

| Row | Proof | Result |
| --- | --- | --- |
| FIXUP-17-A1 | At 390 and 320 px, including 320 px with 200% text, the tests visit every app through the switcher with touch. All seven app links fit at the top on each opening, have at least 44 px targets, and use their canonical URLs. The current app has `aria-current="location"`. Opening Finance with an empty synthetic vault reaches Create your vault with `next=/finance`. | PASS in `tests/e2e/direct-destinations.spec.ts` |
| FIXUP-17-A2 | At 390×844 and 1280×800 in both themes, open Clinic, Gym and the saved Harbor Guide Books collection with touch or keyboard. Verify the exact route, active section, and arrival heading focus. Tab and arrow keys follow document order, Home and End reach the first and last links, Escape refocuses the toggle, and Tab out dismisses it. Browser Back/Forward restores Travel, Books, Town and Pixels context. A canceled switch from a dirty Town review leaves the draft and returns focus to the switcher. The locked Holdings link returns to the requested tab after unlock. | PASS in suite, Web and Finance Playwright |

The audited `bb300824` production build has 35 links in the switcher. At 390 px, Town started at y744 and Pixels at y942. Fresh main has 38 links. The revised build exposes the same 38 links with the seven app home pages first. Positions are the top of each link from the initial viewport, before menu scrolling, in both themes.

| Viewport | Town before → after | Pixels before → after | Books before → after | Final menu bounds (left, top, right, bottom) |
| --- | --- | --- | --- | --- |
| 390×844 | 854 → 131 | 1052 → 183 | 700 → 320 | 16, 65, 374, 813 |
| 320×844 | 854 → 135 | 1096 → 187 | 700 → 698 | 16, 65, 304, 813 |
| 320×844, 200% text | 1348 → 361 | 1850 → 417 | 1086 → 1393 | 16, 67, 304, 815 |
| 1280×800 | 330 → 83 | 572 → 83 | 374 → 220 | 92, 69, 860, 600 |

At 200% text all seven app links are visible on opening. Section links below the panel use its native scroll, and keyboard focus scrolls them into view. The 768 px transition, separate Search target, and the 320 px Health Quick add and Gym path are covered. Scoped switcher axe checks report zero violations. Captures and metrics are in `/tmp/fixup-17-captures` under `audited`, `before` and `final`. Browser tests also attach captures. Chromium 156 used local synthetic isolated worker databases and the fixture server clock 2026-10-29 19:00 UTC. Switcher browser journeys use the existing Los Angeles context and exercise light, dark, touch, keyboard and both motion settings.

## Deletion and compatibility

| Previous consumer | Removed or replaced | Verification |
| --- | --- | --- |
| Private shell switcher | Removed the interleaved app-home/section order, `.app-switcher__home`, `.app-switcher__destinations`, boxed group styling and `homeLabel` override. The seven home links share a grid before the same section links. Section columns keep each named group together. | All 38 links remain, with named groups, the same targets, and current-app and current-section marks. |
| Health home and sections | The app link uses the label Health and the existing Clinic target. Gym remains in the Health section group. | The same Clinic and Gym routes, focus and vault behavior pass at mobile, desktop and enlarged text. |

This presentation repair adds 41 and removes 17 physical production lines from the shell template, styles and metadata. Tests add 82 and remove 13 lines. Guidance adds two and removes two. The switcher reuses navigation, keyboard handlers, guard checks, destination definitions, state owners and subscriptions. An `rg` search for the two retired selectors and `homeLabel` returns zero references in Web and suite tests. A new app section still changes the existing app-local list, and the shell is the single app switcher presentation owner.

## Verification

Local worktree reused the repository Node modules and virtualenv. Make had the venv on PATH, Karma used Chrome Headless 157, and Playwright used bundled Chromium 156. An initial Karma run hit an existing auth spec that navigated away from the Karma runner. The complete retry passed at the final production SHA with the auth test intact. Early layout verification prompted compacting the section columns. The browser gates below use the rebuilt final product. Suite Playwright reran on test revision `0726afea`, which waits for the routed page before opening its switcher and measures targets after their entrance animation. The exact 44 px assertion stays in place. A prior in-animation Chromium sample reported 43.9999847 px. The first Finance run under concurrent browser load had two inactive local section headings while its switcher-to-Holdings guard test passed. The full standalone run repeated the same assertions and bundle.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-17` | Printed docs and web frontend profiles. |
| `make test-fast` | PASS. Doc paths, blame revisions, boundary and planner checks, 135 Python and 21 Node tests. |
| `make lint-web` | PASS. Existing lint ratchets and engine purity check. |
| `make typecheck-web` | PASS. Seven TypeScript projects. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests, 78.34% statements, 66.53% branches, 80.81% functions and 83.92% lines. |
| `make build-frontends` | PASS. Release `fa9fc48de25c8ac33d58202f8f704c9dbd498613e09a81b29e692b7c2a2ebfa5`. Initial bundle advisory 733.86 kB against the existing 650 kB budget. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | PASS. 359 tests. |
| `npx playwright test --project=suite --workers=2` | PASS. 78 tests. |
| Suite Playwright, locked 320 px dark journey, `--repeat-each=3 --workers=1` | PASS. 3 tests. |
| `make -o build-frontends e2e` | PASS. 308 tests and five existing skips. Already built the same commit with `make build-frontends`. |
| `npx playwright test --workers=2` in `apps/travel/e2e` | PASS. 232 tests. |
| `npx playwright test --config apps/media/e2e/playwright.config.ts --workers=2` | PASS. 216 tests. |

## Handoff

- Implementation PR targets main and closes leaf #605.
- Roadmap #134 receives the tested revision, PR and evidence after verified merge and closure.
- Next actor is GitHub CI, followed by merge and queue reconciliation.
