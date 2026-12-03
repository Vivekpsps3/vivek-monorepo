# PHOTO-04 — implementation evidence

- Leaf issue and parent(s): [#424](https://github.com/Vivekpsps3/vivek-monorepo/issues/424) PHOTO-04; parents [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304) and [#311](https://github.com/Vivekpsps3/vivek-monorepo/issues/311). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/photo-04`; `/tmp/vivek-photo-04`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `4791d5ef973b8b9fd4d17f15d63b40d6780926af`. `make test-fast` passed on `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: `git fetch origin main` on 2026-12-03 returned `4791d5ef973b8b9fd4d17f15d63b40d6780926af`, the PHOTO-03 archive. PHOTO-03 merge `a976ab443280631470e1882235ebdc834931048b` is an ancestor. PIX-02 is already in `planning/implementation/completed/registry.json` (`2aa988de06a73a5c7c3600df41137e7bb986b66a`). The existing `/pixels/day` page was extended. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/424#issuecomment-7392008814. No other open PR claimed #424.

## Acceptance

Synthetic fixtures only. The host `immich_server` container was not started. Nothing was sent to port 2283 or to any other live Immich API. The allowlist in tests is `https://photos.synthetic.test`. The key string `synthetic-photo-key-photo04` is a fixture, not a credential. The live Immich API was not called.

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| PHOTO-04-A1 | Quiet date `2024-03-10` has photos and no app logs. The score vector stays town 0, media 0, trip 0, score 0, level 0. The activity label is "0 activities". The heading is the selected day. The strip says "Photos on 2024-03-10." and shows the capture clock `00:30`. Photo counts are not a score channel. | PASS | `day-detail.component.spec.ts` (`shows dated photos on a quiet day without changing the activity score`). `apps/web/e2e/pixels-photos.spec.ts` opens Sources and score and compares the vector before and after the photos load. `packages/ui/pixels/pixels-score.ts` was not edited. |
| PHOTO-04-A2 | Opening an asset is an explicit link to `{https origin}/photos/{assetId}` with `target=_blank` and `rel=noopener noreferrer`. The key, query, and `size=original` are absent. Return keeps `/pixels/day?date=2024-03-10&from=year&year=2024`, the year colour filter `app` (`pixels.colorBy`), `.day-grid` scrollTop, and `window.scrollY`. | PASS | `photo-open.spec.ts`. `pixels-photos.spec.ts` opens asset-11 at `11:30`, closes the popup, and asserts the day, filter, and scroll. `remember()` calls `ReturnContext.saveView('/pixels/day', date)`. |
| PHOTO-04-LIFE | A disconnected source says "Photos are not connected." and does not call `readDay`. A held day response after disconnect is ignored and the date stays `2024-03-10`. A late page for March 10 is dropped when the date becomes `2024-03-11`. Destroy revokes the thumbnail object URL. `changed$` covers lock and owner change through the existing reader. A failed next page keeps photos already shown. | PASS | `day-photos.component.spec.ts` (disconnected, failure versus empty, losing response, date change, revoke). The same Karma run as below. |
| PHOTO-04-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion, timezone `Asia/Kolkata`. The day is visited while disconnected, then after a synthetic connect. Unreachable copy is distinct from an empty day. Retry is at least 44px. Clocks stay `00:30` through `11:30`, not `14:00`. Axe on `app-day-photos` is empty. No sideways scroll. The open link is at least 44px. | PASS | `npx playwright test --config apps/web/e2e/playwright.config.ts`: 376 passed, including four `pixels-photos.spec.ts` viewports. `npx playwright test --project=suite`: 106 passed. No browser MCP tool was available. Playwright was the substitute. Screenshots were written under `test-results/` for each theme and were not committed. |

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Settings-only `PhotoConnectionService` path. No prior Pixels thumbnail strip. | Settings photo day and the photos section. | The same service, now `apps/web/src/app/platform/photo-connection.service.ts`, so Pixels and Settings share one reader. The strip is `app-day-photos` on the existing day page when `pageMode` is true. | Moved. The year sheet does not mount the strip. Settings photo-day stays the connection-test surface. No second route, key store, or library. | `git diff -M` against `4791d5ef973b8b9fd4d17f15d63b40d6780926af`. Rename similarity 99%. |

- Candidate class and protected counterexamples: feature addition on the existing day surface. The score engine, Finance vault protocol, settings connection test, and year-sheet day selection stay. Notes, QA, HOME, ROOM, and OPS were not implemented.
- Comparison base SHA and full replacement closure (including new files): `4791d5ef973b8b9fd4d17f15d63b40d6780926af`. Closure is the day strip, `immichPhotoUrl`, the platform move of the one reader, and the tests and docs in the diff.
- Production added/deleted/moved; comments/blank-only churn separately: `day-photos.component.ts` 315, its template 64, and its CSS 57. `photo-open.ts` 15. Day-detail wiring is +8/−2. The service move and the two settings import retargets are +1/−1 each. Production added 462 and deleted 5. The moved service body is not counted again.
- Independent equivalent implementations before/after: 1 / 1. The one implementation is `PhotoConnectionService` plus the existing server routes. There is no second photo library and no second key store.
- State/cache owners and public entry points before/after: the vault still owns ciphertext. `PhotoConnectionService` still owns the in-memory capability and clears it on disconnect, lock, and owner change. `DayPhotosComponent` owns thumbnail object URLs and revokes them on disconnect, date change, and destroy. New view entry is the day page's `app-day-photos`. Open uses the Immich UI path only.
- Remaining old symbol/path search, including config and discovery: settings components import the platform service. `tests/e2e/discovery.mjs` includes `pixels-photos`. No photo warehouse table was added.
- Follow-up change: which production files and independent policy owners now need editing: none in this PR. A real day still waits until the owner restores Immich and creates a key.
- Tests/docs/generated changes separately: Karma, Playwright, and discovery tests added 506 and deleted 7. Docs are the two AGENTS.md notes and `connections.md` (7 added, 7 deleted). The production bundle was rebuilt for Playwright and was not committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: +457 production lines. This leaf adds the Pixels strip and the explicit open. The positive delta is the feature, not a copy of the reader.
- No behavior/data/meaningful assertion silently removed: confirmed. Existing `pixels-day` and settings photo Playwright still pass, including the suite run.

## Verification

The live Immich API was not called. Playwright uses scripted responses. The day route in the browser spec is fulfilled locally and is not forwarded.

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. Doc paths OK. Planning validation PASS (23 active packets, 12 parents, 196 completion records). Shared boundaries OK. 135 unittest tests OK. Node tests 21 pass / 0 fail. The same command was re-run after this table named that SHA. |
| `make lint-web` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. ESLint baselines match. |
| `make typecheck-web` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. 833 SUCCESS. Statements 77.81% (14429/18542). Branches 66.06% (6624/10027). Functions 80.8% (3115/3855). Lines 83.35% (12606/15124). |
| `make build-frontends` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. Production budget warning only: initial bundle 737.88 kB versus a 650 kB warning budget. Exit 0. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. 376 passed (3.9m), including four `pixels-photos.spec.ts` viewports. |
| `npx playwright test --project=suite` | `f745bfdc46b4eb03702bb8906b7769cf65b1c68a` | PASS. 106 passed (1.2m). |

`CHROME_BIN` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` were `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`. The worktree used the shared checkout's `.venv` and `node_modules` via gitignored symlinks. Those symlinks were not committed.

CI Playwright on `4331dd4775e17e01c96fc12eacdeb3bf416e4bc8` and again on `fb2d31bef1e034c202a903dabe464ffb863c11d3` failed `settings-navigation.spec.ts` at 1280 light: Enter on Account stayed at `/settings`. The Settings nav sits outside `main` and inside `#workspace-content`. Arrival focus may move to the new main heading once. A later tick was still calling `focus()` on that same heading for the rest of the 400ms window, including the tick that had not placed it yet, so Enter never reached the link. A tick now returns without focusing when that heading element is already placed. A `.settings-nav` link focused during the wait also stops the loop. The link that opened the arrival is a new route: if the heading element is replaced after the first tick, that arrival still moves to the replacement once. The deterministic Karma case is `does not let a pending arrival tick steal a settings-nav link` (private-layout Karma 10 SUCCESS; the partial run's coverage threshold is the included-file gate, not a product failure). `make lint-web` and `make typecheck-web` passed. Suite `tests/e2e/settings-navigation.spec.ts` passed 13 tests on the rebuilt bundle, including deep links at 1280 light (Game heading focused) and the Account Enter assertion at 1280 light. `make test-fast` was re-run after this paragraph.

## Handoff

- PR URL (leaf closure keyword only): opened after this file. Body is `Closes #424` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The live Immich API was not reached. Synthetic 3.3.5 responses are not production activation.
- Remaining external prerequisites or approved scope decisions: the owner must restore `immich_server` and create a key before a real day can be read. #304, #311, #134, and #277 stay open. Notes were not implemented.
- Next actor: review and merge of this leaf, then the archive PR.
