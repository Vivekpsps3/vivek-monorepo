# FIXUP-07 — Make the Pixels Life atlas readable and orientable on phones

- [Leaf #585](https://github.com/Vivekpsps3/vivek-monorepo/issues/585), [FIXUP tracker #578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578), and [selected design #304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole implementer on `agent/fixup-07` in `/tmp/vivek-fixup-07`. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/585#issuecomment-7263682186).
- Fresh main base `36e77477f527adc539c7f07d56751d7f70202269`. Tested product `419cf9d38291a2296a66ffce80fe5e60c0e79b6b`.
- Verified that [PIX-03 PR #545](https://github.com/Vivekpsps3/vivek-monorepo/pull/545) merged as ancestor `6d86b58b94b813885ee8b82ad096874a9b20b54c`. Its Year and Life views, dated preview, week spans, scope-specific Finance state and private birthday data are present on the base. There was no existing claim or open PR.

## Acceptance

| Row | Verification | Result |
| --- | --- | --- |
| FIXUP-07-A1 | `pixels-facts` spans 1990–2026 with a hidden synthetic birthday, sparse history, a quiet current week and activity on the leap week. The selected date range, current-week text, controls, atlas and ring are in the initial viewport from 320×844 through 1280×800. Choose 1990–1999, jump back via the visible This week button, then tap the leap week square. Opening the same year row in the table preserves the span and activity level. Keyboard arrows, Page Up, T and a visible control move the same selection. | PASS in `pixels-life.spec.ts`, including six arrival captures, actual SVG touch picking, and 320px / 200% table stress. |
| FIXUP-07-A2 | The leap week remains Feb 29–Mar 6. Its ISO and Sunday weeks retain their own boundaries. The nine-day anniversary week Apr 25–May 3 steps forward to May 4–10 and back. Return from Mar 4 focuses the originating link, and refresh preserves that day preview and leap-week summary. Day Back and browser Forward retain the leap day. The browser verifies the seeded zero, one and many activity labels, owner privacy, and score parity across views. | PASS in `pixels-life.spec.ts`, `pixels-atlas.spec.ts`, `pixels-day.spec.ts` and Life/date/score unit vectors. |
| Coverage and recovery | Missing birthday offers Profile settings. Figure help keeps recorded coverage, future weeks and the 90-row surface meaning. The held stale/other-owner day response and unavailable retry remain in the Life page unit suite. Finance still clears on lock. | PASS in the affected browser and Karma suites. |

Fixtures are synthetic. Client and Town clocks use 2026-10-29 19:00 UTC in America/Los_Angeles. Captures used Chromium 156 and reduced motion. Browser tests attach arrival, return, and text-zoom captures. Original audit and final arrival captures and measurement logs are in `/tmp/fixup-07-artifacts`.

| Viewport, both themes | Audit `27c99dc2`: selected heading / poster / This week ring top | Tested capture: heading / poster / ring top |
| --- | ---: | ---: |
| 320×844 | 1253 / 743 / 923 px | 289 / 539 / 566 px |
| 390×844 | 1216 / 683 / 872 px | 292 / 542 / 573 px |
| 1280×800 | 605 / 565 / 1021 px | 303 / 501 / 585 px |

The emitted Life component chunk measured 12,184 bytes gzip on the audit build and 13,257 bytes on the tested build. The document matched the viewport width in all six captures. Axe found no serious or critical violations in the Life matrix and the 200% table check. The audited quiet week rendered “0 activitys”. The same fixture displays “0 activities”.

## Deletion and compatibility

| Candidate | Disposition and proof |
| --- | --- |
| Duplicate shell and coverage tagline, pre-atlas introduction and prefatory copy | Removed the duplicate shell paragraph and unused style, removed the repeated coverage lines, and moved factual coverage, color key and keyboard guide into one expandable block. Year still uses its coverage component. |
| Separate Life legend and inspector Finance controls, child stepper output and footer controls | Removed the second Finance unlock and unused legend branch. The per-week record owns Finance access. The life page owns time navigation, preserving week/year movement through the same selection, and the inspector owns the exact days and source links. |
| Independent Day return path builders | The Life Day link uses the existing owner-scoped history view and return-link directive. The validated direct route uses the same `dayOriginPath`. Browser Back/Forward, Year origin, and leap/anniversary recovery are exercised. |

The change is a usability repair. Full product closure against `36e77477` adds 322 physical lines and removes 223, for 99 added lines across the decade view, table access, focus recovery, and presentation changes. No files moved. Tests add 115 and remove 13 lines, and Pixels guidance adds one line. No generated output is committed. The existing birthday-relative spans, score engine and source data owners remain authoritative. Both renderers now use the same selected decade and the same week summary. Active and future table rows preserve the model's count meanings. A future change to week navigation edits the Life page; a dated-link compatibility change edits the existing Day route owner.

## Verification

Commands ran in `/tmp/vivek-fixup-07` on product tree `419cf9d38291a2296a66ffce80fe5e60c0e79b6b`. The worktree linked the repository venv and Node modules. The venv was on PATH for Make, Chrome Headless 157 ran Karma, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` selected Playwright Chromium 156.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-07` | Printed the docs and web frontend profiles. |
| `make test-fast` | PASS. Doc paths, planning, 135 Python tests and 21 Node tests. Shortened the Pixels instructions after the first run exceeded the 300-word limit. |
| `make lint-web` | PASS. Four lint ratchets and the engine purity check. |
| `make typecheck-web` | PASS. All seven TypeScript projects. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests. Statements 78.44%, branches 66.75%, functions 80.96%, lines 83.98%. |
| `make build-frontends` | PASS. Manifest `1bf366deaf9536e36bc16f544ad322d958c8b130b16d16691fd9a46d5baa490a`. Existing 650 kB initial bundle advisory at 733.26 kB. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts apps/web/e2e/pixels-life.spec.ts apps/web/e2e/pixels-atlas.spec.ts apps/web/e2e/pixels-day.spec.ts` | PASS. 18 tests. An initial focused run identified that Day's original Back link bypassed saved focus. The return directive correction passed the complete focused rerun. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | PASS. 352 tests in 4.2 minutes. |
| `npx playwright test --project=suite` | PASS. 75 tests in 1.6 minutes. |

## Handoff

- Implementation PR targets main and closes leaf #585.
- Roadmap #134 receives the tested revision and merge evidence after confirmed closure.
- Next actor is GitHub CI, followed by merge and queue reconciliation.
