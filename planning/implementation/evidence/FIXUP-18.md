# FIXUP-18 — Return from Settings to the task that opened it

- Leaf [#606](https://github.com/Vivekpsps3/vivek-monorepo/issues/606). Parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole implementer on `agent/fixup-18` in `/tmp/vivek-fixup-18`. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/606#issuecomment-7282443975).
- Fresh main `843237aff5b4833b2ed96e601baa8427b4736e4f` already includes FIXUP-17. NAV-02 `8126d6ef` and NAV-04 `2e4a6013` are ancestors. Checked the owner-bound browser return, central Settings index, connector draft guard, and exact task routes. GitHub had no competing claim or open PR.
- Product commit `23f8b1ca1bb43f4fc734666b477bde8b1775d59d`.

## Acceptance

| Row | Browser evidence | Result |
| --- | --- | --- |
| FIXUP-18-A1 | On 390×844 and 1280×800, light and dark with reduced motion, open Settings by touch or keyboard from a synthetic Portland trip with `day=2026-11-23`. The index and child show Back to trip. Go through Game and its Color theme link. Back and Forward preserve the exit. Reload Appearance and use it. The original day is in view and the account menu trigger is focused. See on Town is still an independent preview link. | PASS |
| FIXUP-18-A1 | With 24 synthetic Media books, return from Account through locked Finance Settings and a reload. The original kind, status, sort and search URL and scroll return. The search term does not appear in the Settings history state or fallback link. The selected Hall camera and Progress dial return in all four viewport/theme combinations with focus on the selected object. | PASS |
| FIXUP-18-A2 | Keep editing from a dirty FlightAware form returns to the child with its draft intact. Confirming the exit returns Travel and focus. Browser Forward reopens the Settings index with the same origin. A direct, expired, mismatched-owner or unknown origin returns to Hub. At 320×844 and 200% text the link stays in view with a 44 px target and no horizontal overflow. The existing held-save sign-out journey clears the connector draft and status. | PASS |

Audited build `bb3008249f2f97d88ce89a32a1715fda4c00ab46` opened bare `/settings` from Portland. Appearance had the Settings index link on mobile and See on Town, without a trip exit at either breakpoint. Matched baseline and final captures cover 390×844 and 1280×800 in light and dark. Capture files and command logs are retained in `/tmp/fixup-18-captures`. The suite attaches final images to `settings-navigation.spec.ts`. Browser checks use Chromium 156, synthetic worker-local data, the standard 2026-10-29 19:00 UTC server clock and Los Angeles browser context. All four Appearance captures passed the serious and critical axe checks.

## Deletion and compatibility

| Candidate | Disposition and surviving owner | Proof |
| --- | --- | --- |
| Bare account-menu Settings link | The shell starts the existing ReturnContext scope on the originating browser entry. The same service carries the owner, safe origin and history distance through each Settings link. The existing return directive traverses that distance. | Exact trip/day, Media filters and scroll, and Hall selection and focus on return. Back/Forward and refresh retain the entry. |
| Child Settings index link as the only exit | The shared Settings shell owns the named task exit and still provides section navigation. Account's Finance link and Game's Color theme shortcut carry the same history state. | The rendered exit stays available on the index and each child. Existing connector and preview actions retain their own routes. |
| Potential duplicate query persistence | The new context carries allowlisted coordinates and a one-hour expiry. The original browser entry supplies exact filters, camera and other supported coordinates on a same-tab return. Session state and existing vault guards still own eligibility. | Private search values stay on the originating URL. Expired or mismatched owner state, direct entry and unsupported origins resolve to Hub. |

This is a navigation feature repair. From `843237af`, the complete production diff adds 213 physical lines and deletes 40, net +173. Tests add 159 and delete 2 lines. Guidance adds 4 lines and deletes 1. No files move. Angular and the existing owner-bound ReturnContext still own navigation history state. Settings creates no separate origin store, URL parameter, session storage or API call. The added resize observer waits briefly for the returned layout after a refresh discards Angular’s in-memory scroll map. The observer and timer end on restoration, navigation, session clearing, user input, destruction or timeout. The shell reuses its existing dialog-aware focus procedure for the explicit exit and retains focus assigned by the returned domain view. Native browser Back keeps the normal arrival heading focus. A new Settings section uses the shared registry and sidebar, and a direct cross-section link uses the same ReturnContext call.

## Verification

Final production verification uses `23f8b1ca`. The isolated worktree links the shared Node installation and Python virtual environment. Make uses that venv on PATH. Karma uses Chromium 157. Playwright uses bundled Chromium 156.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-18` | PASS. Resolved docs and Web verification profiles. |
| `make test-fast` | PASS. Planning validator, shared boundaries, 135 Python script tests, and Node script gates. |
| `make lint-web` | PASS. Existing lint baselines and UI/runtime quality checks. |
| `make typecheck-web` | PASS. Seven configured TypeScript projects. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests, 78.13% statements, 66.44% branches, 80.70% functions and 83.66% lines. |
| `npm run test:finance -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 567 tests. |
| `npm run test:site -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 9 tests. |
| `node --test packages/browser/runtime/*.test.mjs packages/ui/*.test.mjs apps/finance/frontend/src/auth-ux.test.mjs` | PASS. 20 tests on Node 24.11.0, the CI major version. The first shell defaulted to Node 20, which rejected TypeScript module imports. |
| `make build-frontends` | PASS. Release `48d904334ab87fd79b4c7487794bf7a33f571580b861cf55016c8d34a05ffb9e`. Initial bundle advisory at 737.14 kB against 650 kB. |
| Finance coastal-theme Playwright, `--workers=1` | PASS. All five existing native Back heading assertions on corrected production. |
| Targeted Finance recovery export route-disposal, `--repeat-each=3 --workers=1` | PASS. 3 tests on the initial product commit. Each retains the zero-download assertion. |
| `npx playwright test --project=suite --workers=2` | PASS. 88 tests. |
| `npx playwright test --config apps/media/e2e/playwright.config.ts --workers=2` | PASS. 216 tests. |
| `npx playwright test --workers=2` in `apps/travel/e2e` | PASS. 232 tests. |
| `make -o build-frontends e2e` | PASS. 308 tests and five existing skips. The same corrected commit had already passed the production build. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts --workers=4` | PASS. 359 tests on the clean full rerun. |
| Web Playwright Hall scene tap, `--repeat-each=3 --workers=1` | PASS. The existing narrow scene assertion passed all three runs. The original concurrent run timed out before the Rules board heading. |

The first Finance run found that native browser Back was restoring the account opener instead of the page heading. The correction scopes opener focus to the named Settings exit. All five coastal-theme tests reran with their existing focus assertions, and the complete Finance and suite gates passed on the corrected bundle.

## Handoff

- The implementation PR closes leaf #606. Refer to the PR timeline for merge and closure.
- Roadmap #134 receives the PR, tested revision and evidence after verified merge and closure.
- The integration owner reconciles the shared queue and completion registry.
