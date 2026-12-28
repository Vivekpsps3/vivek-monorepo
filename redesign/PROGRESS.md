# Progress

Updated: 2026-12-28 03:56 UTC. Worktree `/home/vivek/Deployments/vivek-visual-redesign` on `feat/visual-redesign`.

## Completed

- Isolated worktree from `303564d4`. Dirty `feat/site-api` checkout left intact.
- Soundings tokens, self-hosted Source Sans 3 / Source Serif 4, theme before paint.
- Shared control restyle with hover, focus, press, selected, disabled, loading, error, success, reduced motion, 44px targets, and light/dark. Gallery inspects those states.
- Page titles use the sans page role. `ui-page-header` `titleRole="title"` selects the serif date/title role.
- Development-only gallery at `apps/gallery`, served with `npm run gallery` on port 4300. Not in the production web project.
- Phone dock: Hub, Apps, Add, Find, Sections, with safe-area padding.
- Auth login/signup restyle, settings indexed register, search dialog.
- Unknown document routes return a designed HTTP 404.
- Hub daily edition: serif date, 64px shoreline, seven-day ruler, habit check-in/Undo through Hub-owned HTTP.
- Hub phone: first two open habits, then **Show all N habits**. Desktop still lists every habit.
- Hub check-in uses Town summary `today`. Live Hub Check in posted `{"day":"2026-10-29"}` and returned 201.
- Shoreline SVGs redrawn in place at 64px. Vault unlock/setup drawings read as a lock with keyhole and cut mark.
- Public home Signal House restyle. About, Work, Secrets empty/error, and 404 share the public header, cut, and measure. Site Karma 20 SUCCESS.
- Town 1280 map recaptured. Pixels Year recaptured after `seed=pixels`.
- Finance Karma 625 SUCCESS reported after Home plot, Close month, Holdings, Activity, and Planning comparison.
- Health room Karma 49 SUCCESS after overlay-exit focus retry. Library/Hall room Karma 10 SUCCESS in isolation.
- Hub Karma 63 SUCCESS after the Town-day check-in change.
- Garage G01 vault policy. G02 unlocked add/refresh browser proof passed: opaque `?v=gar_…`, VIN/plate hidden, title Garage.
- Garage G03: readings, millimetre storage, decrease rejection, meter replacement, closing reading, reverse, edit, remove. Vehicle screen now leads with the dated odometer. Page Karma covers replacement, gap, reverse, edit, and remove.
- Garage G04–G07: owner-entered date/distance reminders, visit save/undo/item removal, fleet Coming up, history filters, archive/restore/delete. Live 02:16–02:21 UTC: reminder preview `due 2027-02-28, at 42,000 mi`; visit save and Undo restored those targets; archive hid Edit/Remove and left the schedule; restore returned Update reading.
- Town tap fallback restored. Health focus-return retry is 480ms.
- Password-only vault unlock skips KDF upgrade when credential wraps are not enrolled. VaultService Karma 47 SUCCESS.
- Independent visual critique: `redesign/evidence/CRITIQUE-2026-12-25.md`.

## In progress

- 28 December `-f` reviews: security Pass; visual, accessibility, consuming-apps, and Garage Fail. Coordinator recaptures after the `-f` merge: Garage Coming up lists Cabin filter, Wiper blades, and Brake fluid; archived wagon hid Add closing reading and Reverse replacement; 390 Add reminder sits below the odometer; selected index carries the cut. Plan 1280 Select weekdays sits at 716–760. Hub 390 at 200% shows Synthetic habit 1 whole above the dock with the 64px shoreline. Media 1280 Save changes sits at 755–799. Media covers typeset titles on word boundaries.
- Garage G03 software keyboard remains unproven. `DISPLAY` is empty.
- Inspection bay after G07, usability timings, contact sheets, and `ASTRA-REVIEW.md` remain.
- `coverage.json`: implementation pending 177 / in-progress 18 / done 1. Verification unverified 195 / verified 1. Do not mark complete from a token swap.

## Not started

- Garage inspection bay / Three.js after G07.
- Full remaining application transformation, usability timings, contact sheets, `ASTRA-REVIEW.md`.
- Production bundle measurement after the redesign.

## Verification this continuation

- Finance Playwright `make e2e`: 341 passed, 4 skipped. Recovery export, recovery tasks, and passphrase-change journeys passed inside that suite.
- Town Playwright including Pixels: 376 passed. Travel Playwright: 242 passed. Media Playwright: 236 passed.
- `make test-fast`, `make lint-python`, `make typecheck-python`, `make lint-web`, `make typecheck-web`: PASS.
- Coverage gates: Finance 81.73%, server 83.41%, Travel 89.68%, Media 75.53%. Travel node 105 pass. Media/auth node 69 pass. UI node 4 pass. Local Node 20 cannot load `packages/browser/runtime/bounded-work.test.mjs` and `calendar-format.test.mjs`; CI uses Node 24.
- Karma: Finance 633 SUCCESS, site 20 SUCCESS, web 1034 SUCCESS.
- Production initial bundle warning 706.29 kB against the 650 kB warning; error budget 1 MB.
- Live recapture: Hub 390 at 200% keeps Synthetic habit 1 and Check in above the phone dock with a 64px shoreline. Hub 1280 at 200% keeps Synthetic habit 3 whole. Media 1280 Save changes stays in the 800px frame. Plan a trip 1280 Select weekdays stays whole. Town 1280 at 200% keeps Synthetic habit 1 whole. Town 390 at 200% keeps Treasury, Terminal, and Theater whole.
- Disposable `:8000` worktree `tests/e2e/server.py --suite town`. `seed=town-rich` applied. Media library total 180. Not production data.
- `:4210` `ng serve web --port 4210 --host 127.0.0.1`, HTTP 200. Owner checkout untouched.
- After the 28 December merge: Hub Karma 38 SUCCESS; Travel `trip-start.spec.js` 13 passed; Media detail/filters/rating 30 passed; Hub Playwright 13 passed; Town/Pixels Playwright in the mixed run passed aside from Hub axe, which then passed 13/13 after the week-label space. Production initial bundle 702.62 kB warning only.
- After the Apps `-e` merge: `make test-fast` PASS. Year-grid Karma 5 SUCCESS. Media detail/library Playwright 35 passed. Finance Home Playwright 18 passed. Town/Health/Pixels mixed Playwright 89 passed after the year-axis repair; Pixels year then 20/20. Production initial bundle 702.85 kB warning only.
- After the Garage `-f` merge: Garage page Karma 34 SUCCESS. Focused coverage-floor exit is expected. Finance Home Playwright 18 passed. Media library/detail 27 passed. Travel `trip-start.spec.js` 13 passed. Pixels Year Playwright 20 passed. Hub Playwright 13 passed after restoring the 64px shoreline. Production initial bundle 704.03 kB warning only.

## Disposable QA

- `:8000` worktree `tests/e2e/server.py --suite town`. Not production data.
- `:4210` `ng serve web`. Inject Playwright cookies `finance_session=synthetic-session` and `finance_csrf=synthetic-csrf`.
- `:4300` gallery.
- Seed: `curl -s -X POST 'http://127.0.0.1:8000/e2e/reset?seed=town-rich|pixels|pixels-empty|town|town-empty'`. Restarting `:8000` wipes the tempfile vault and Garage books.
- Chrome: `CHROME_BIN=/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.
- Vault passphrase: `Synthetic finance test passphrase`.
- Hub and Town habit writes must use Town `today` (`2026-10-29` on this fixture).
- G03 proof: `node redesign/evidence/g03-proof.mjs`.

## Next tasks

1. Open the redesign pull request against `main` and keep CI green.
2. Independent re-review of the repaired 28 December `-f` screens. Inspection bay / Three.js only after G07.
3. Recapture remaining MASTERPLAN screens, then usability timings, contact sheets, and `ASTRA-REVIEW.md`.
4. Do not mark `coverage.json` complete until consuming screens are inspected.
5. Keep `:8000` on the disposable town fixture. Do not point `ng serve` at production.

## Travel / Media continuation

Inspected Travel trips, trip detail, calendar, PTO, Memories and Media Now, Library, Discover, Calendar, and detail at 1280 and 390. Remaining native `.btn` on missing-trip and missing-item recovery now uses `ui-button` `returnLink`, keeping the Open library name and `/media/library` href. Library Filters was already `ui-btn`. Phone map shows Move map at 44px, a place list, and no horizontal overflow. Route prints and missing-art devices use existing tokens from saved coordinates and work identity only. Travel node tests 103 pass. Media node tests 63 pass. `coverage.json` stays pending/unverified. Evidence: `redesign/evidence/travel-*-1280.png`, `travel-*-390.png`, `media-*-1280.png`, `media-*-390.png`.

## Settings, auth, and shell-mobile continuation

Settings index at 1280 is a two-column register with current values and a trailing open mark. Appearance keeps the existing editors and adds a Town crop plus sample table beside the controls. Desktop login/signup uses a 440px reading column beside the 400px form; phone stays stacked. Desktop Hub chrome no longer repeats the Hub label. Phone workspace padding reserves the dock, safe area, and extra space so last rows stay reachable on Hub, Settings, Town, Pixels, and Finance. Focused web Karma for settings, login, signup, and private layout: 67 SUCCESS. Evidence: `redesign/evidence/settings-1280.png`, `settings-390.png`, `login-1280.png`, `login-390.png`. Seed was not reset.
