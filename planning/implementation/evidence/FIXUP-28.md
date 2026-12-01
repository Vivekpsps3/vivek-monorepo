# FIXUP-28 — Exact dates and keyboard navigation in Pixels Year

- Leaf [#616](https://github.com/Vivekpsps3/vivek-monorepo/issues/616). Parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- One agent used branch `agent/fixup-28` and worktree `/tmp/vivek-fixup-28`. The audited `bb300824` build ran in a detached worktree. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/616#issuecomment-7291696757)
- Base `e0746ea5546e1e679fc82ec8afaa2357622a63bf`. Confirmed PIX-02 `2aa988de`, PIX-03 `6d86b58b`, FIXUP-07 `62c0aaaa` and FIXUP-08 `f9172df9` are ancestors of main. Rechecked the claim and open PRs before delivery.
- Tested production `f984fa141a912da13d36911eef80d17b84760d75`. The final unit-test revision `53bdae75c3b3ec526eeac4927ec8f0ea039f2c2c` scopes and types the annotation draft input selector. The production and browser test files are identical between those revisions.

## Acceptance

| Row | Executed proof | Result |
| --- | --- | --- |
| FIXUP-28-A1 | In `pixels-year.spec.ts`, native input validation rejects an empty submission. A 44 px date field and 44 px Show day button let touch reach 2024-02-29, 2026-10-29 and 2026-08-15 at 320 and 390 px in both themes. The journey opens Day, reloads on the leap date, and returns to the same URL and the Open this day link. The selected table date, By app filter and exact score vector agree through the round trip. At 320 px with 200% text the document fits, and the scrollable grid has usable height. | Pass |
| FIXUP-28-A2 | At 390 and 1280 px in both themes, the calendar exposes the same row and column orientations it paints, has one Tab stop, and arrow navigation follows the axes. Leap and common date axes align. The table keeps native row and column headers, enters at one date button, and can leave with Tab. Arrows, Page Up/Down, Home/End, Enter and Space reach and open the Portland date. Desktop activation focuses the Day link and return preserves date, button selection and score. Existing atlas/detail suites retain real source states, day-score parity, no external requests, and held-response assertions. Serious and critical axe checks passed on the grid/table and open preview. | Pass |

Synthetic seed `pixels-facts` uses the isolated Town worker and the server/client clock at 2026-10-29 19:00 UTC with America/Los_Angeles civil dates. Chromium 156 ran the reduced-motion browser checks. Matched grid and table captures at 320×844, 390×844 and 1280×800 in light and dark are in `/tmp/fixup-28-captures`. The full Web report also recorded text-zoom date finder attachments.

| Measurement | Audited `bb300824` | Updated `f984fa14` |
| --- | --- | --- |
| Grid cells at 320 and 390 px | 19.30 and 25.14 px | 19.30 and 25.14 px |
| Phone grid ARIA rows × columns | 12 × 31 | 31 × 12, matching paint |
| Desktop grid ARIA rows × columns | 12 × 31 | 12 × 31 |
| Table Tab stops in 2026 | 365 rows | 1 date button |
| Exact date field at 320, 390 and 1280 px | Absent | Height 44 px and top at approximately 529, 476 and 339 px respectively |
| Document width across six captures | Matches viewport | Matches viewport |

## Deletion and compatibility

- Presentation and accessibility replacement. Removed table row click handlers, per-row `tabindex=0`, and explicit Enter-only row activators. Consumers now use a native button in the date header, with one roving Tab stop. Preserved calendar date rows and their existing count, Travel and Finance projections.
- Removed fixed calendar ARIA dimensions and the second set of CSS cell coordinates. The visual grid and ARIA now consume the same rendered row ordering. Existing year axes, date controls, leap slots, selection and dense paint survive.
- Comparison `e0746ea5` to `53bdae75`. Physical production lines +236/−49, tests +127/−12, guidance +1/−0. Production growth covers the accessible date form, table focus and return restoration. No generated output is tracked.
- One Year URL selection owner and one unchanged data/score projection serve all three controls. No additional API or cache. A change to date selection belongs in the Year page, while table and grid own their keyboard and layout semantics. Their shared civil-date calculations remain in `pixels-dates.ts`. The Day page and return context keep existing routes and owner checks.
- Checked the Year table template for retired row shims and the Year grid for retired per-cell CSS coordinate bindings. The selected row metadata remains available to existing selectors and test discovery.

## Verification

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-28` | Expanded the docs and Web front-end profiles |
| `make test-fast` | Pass, including 21 script tests |
| `make lint-web` | Pass |
| `make typecheck-web` | Pass on the corrected unit-test revision |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | Pass, 810 tests on Chrome Headless 157 |
| `make build-frontends` | Pass on the audited and final products. Final release manifest `46521038852dd3a64106747f522d0c3192e76a9ab9ed09c64693baa8fd045d32`. Build still reports the initial bundle over the 650 kB warning threshold at 737.39 kB. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | Pass, 366 tests |
| `npx playwright test --project=suite` | Pass, 88 tests |
| `git diff --check` | Pass |

Checks ran from the isolated worktree using the existing repository Node modules and venv. Playwright used the installed Chromium 156 binary, and Karma used Chromium 157. Initial Karma exposed an annotation test selecting the new first input. The test now names the annotation field and retains its original draft, score and owner-clear checks. The full rerun passed after typing the scoped selector.

The implementation PR closes only #616. The scoped roadmap note records delivery after merge. Production activation is tracked separately by the repository workflow.
