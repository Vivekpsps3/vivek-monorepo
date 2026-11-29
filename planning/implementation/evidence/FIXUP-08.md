# FIXUP-08 — One source trail for Pixels Day

- Leaf [#586](https://github.com/Vivekpsps3/vivek-monorepo/issues/586), under [FIXUP #578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [design #304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole agent in `/tmp/vivek-fixup-08`, branch `agent/fixup-08`. [Claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/586#issuecomment-7264061313)
- Base `62c0aaaa13efa184ab085725937bcb96090603f6`. PIX-02 `2aa988de`, SCENE-09 `45ef8ae6`, SCENE-10 `bcffbb26`, and MERGE-01 `55bd912c` are ancestors of base. No competing claim or open PR. Current product `7354d32b3ed9c6760cabe9d623f4a9d51c2c624b`.
- Browser baseline `27c99dc2` from the packet. Isolated browser database, `pixels-facts`, fixed client and Town clocks at 2026-10-29T19:00:00Z, Chromium 156, reduced motion, and America/Los_Angeles. The direct date is 2026-08-15.

## Acceptance

| Row | Current proof | Result |
| --- | --- | --- |
| FIXUP-08-A1 | Day opens with the first named Town check-in and a 44px action inside the 390×844 viewport. One primary row per exact occurrence. The Portland span, episode watch, book completion, and learning date are distinct. The exercised links select the dated Town check-in, Media's owned episode and book, Travel's actual trip day, and the concept in Library Study. The credit-only case names the prior span and current Town credit date, with trip channel zero. The standalone Keepsakes shelf remains reachable. | PASS on the matched capture and focused real-API Chromium journeys |
| FIXUP-08-A2 | A held Day fact read leaves Finance locked and the failed Keepsakes read retryable. A partial result leaves a readable Town row and truncation, an unavailable Travel source, an empty Media source, and independent disconnected Photos and Notes. The score vector stays equal. The leap day returns to Year and Life, including unlock failure and reload. A canonical concept archive removes the annotation on return without changing the vector. | PASS in focused, Day, and suite browser runs |

At 390×844 the baseline first action starts at y816 and the embedded shelf starts at y3349. The repaired action starts around y433. Portland appears seven times in baseline Day text and once after the change. The baseline first action at 320px starts at y944 and the updated action starts around y454. The 1280px measurement is y761 to y443. The paired light and night captures are in `/tmp/fixup-08-captures`. The saved Media browser case attaches 320px, 390px and desktop screenshots to its Playwright result. Its synthetic completion was saved with the test clock on August 15. A separate rendering uses a booked December 30–31 trip, then advances both clocks to January 1 to test Town credit.

## Deletion and compatibility

| Candidate | Previous/surviving consumers and owner | Disposition and proof |
| --- | --- | --- |
| `recapText`, `DayMemory.recap`, `[data-recap]` | Used by Day and the Year day sheet. The same named facts are represented by the source trail. | Deleted the repeated titles and recap renderer. Count one heading per occurrence in the browser. |
| Embedded Keepsakes cards and second trip renderer | The existing owner-bound Town shelf fetch served the embedded and standalone views. | Pixels Day supplies one template to that reader and joins trip IDs by the exact source route. Media completion and trip credit keep their own event dates. Standalone search, selection, focus and retry remain exercised. |
| Day annotation controls and raw occurrence copy | Year retains its compact-sheet controls and existing routes. Day opens the canonical Library editor using the saved concept ID. | Removed Day's duplicate mutation wiring. Archive in the Study retracts the annotation from Day. Existing Year mutation tests retain draft, failure and score checks. |
| Repeated per-record provenance copy | The existing occurrence API keeps provenance and exact IDs. | Day's one disclosure carries source states, score, calendar spans, and date-rule explanations. IDs remain tracking and navigation keys. |

This is a feature repair with presentation removal. Production has 414 added and 359 deleted physical lines, net +55, across the complete closure. The additions cover owned Media episode and dated Town source navigation and return, plus in-place joining of completion and Town credit data. Tests add 208 and delete 48 lines. Guidance adds and deletes 12 lines. Bundle output is excluded. There are no file moves or minification. One named trail replaces multiple summaries and card lists; one existing Town shelf reader serves both routes. There is one Day-facts loader and one shelf request on initial Day load, with the existing owner, cancellation and date checks. Scoring, source writes, birthday privacy, connectors and data ownership stay with their original owners. A new dated connector can add its source slot at the Day disclosure without another general loader for existing data.

## Verification

All final Web gates use product `7354d32b`. Chromium 156 from Playwright serves browser tests and Chromium 157 serves Karma. The isolated worktree links the existing dependency installation and virtual environment.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-08` | PASS. Expanded docs and Web verification profiles. |
| `make test-fast`, `make lint-web`, `make typecheck-web` | PASS. Existing public boundaries and test discovery pass. |
| `make lint-python`, `make typecheck-python` | PASS. Ruff format and existing Ruff, suppressions and mypy baselines pass. |
| `./scripts/coverage-gate.sh server` | 525 passed, 1 skipped. 83.07% aggregate coverage. The related schema check also passed. Owner-scoped episode link tested with two entries for the same catalog item. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | 810 passed. |
| `node --test apps/travel/backend/static/tests/*.test.mjs apps/media/backend/static/tests/*.test.mjs apps/finance/frontend/src/auth-ux.test.mjs` | 157 passed. |
| `make build-frontends` | PASS. Release `fae8d8c9a7813d2de40a1ad2cd428c9174cce0ac83ed138a62d17caa43e11f43`. Existing initial-bundle warning at 733.26 kB against 650 kB. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | 359 passed on the final bundle. |
| `npx playwright test --project=suite` | 75 passed on the final bundle. |
| `npx playwright test --config apps/media/e2e/playwright.config.ts` | 216 passed on the first complete product build. Media source files are identical on the final commit. |
| `npx playwright test` in `apps/travel/e2e` | 232 passed on the first complete product build. Travel source files are identical on the final commit. |
| Audited and final capture matrix | 6 passed on each build. Focused final held-response, credit day, and 200% text cases passed. |

The initial exact episode focus was redirected to the Media page heading. The final test focuses its existing Unwatch control and keeps the season open. The earlier suite run exposed the locked Finance Activity shortcut being omitted. The final run retains both the unlock and the existing guarded Activity action. The text-zoom test uses the browser's CSS object model to preserve the app's content security policy.

## Handoff

Product merge and issue closure will be verified against GitHub and `origin/main`. The integration owner handles shared queue and registry reconciliation.
