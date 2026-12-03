# PHOTO-03 — implementation evidence

- Leaf issue and parent(s): [#417](https://github.com/Vivekpsps3/vivek-monorepo/issues/417) PHOTO-03; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/photo-03`; `/tmp/vivek-photo-03`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `3a55f46200a7e91ccf6e189a12a02899359acb41`. `make test-fast` passed on `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: `git fetch origin main` on 2026-12-03 returned `3a55f46200a7e91ccf6e189a12a02899359acb41`, the PHOTO-02 archive. PHOTO-02 merge `95ece1e3d752374ead3735d8d2de2ebf11b30e9b` is an ancestor. The existing vault collection and probe were extended. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/417#issuecomment-7389371069. No other open PR claimed #417.

## Acceptance

Synthetic fixtures only. The host `immich_server` container was not started. Nothing was sent to port 2283 or to any other live Immich API. The allowlist in tests is `https://photos.synthetic.test`. The key string `synthetic-photo-key-photo03` is a fixture, not a credential. The live Immich API was not called.

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| PHOTO-03-A1 | One civil day is filtered from the month bucket. 300 timeline assets (`asset-0000` through `asset-0299`) return in six pages of 50. Repeating page 1 is identical. Ids are not duplicated. A cursor that is not on the day is 422 and returns no asset ids. Locked, trash, and missing-zone rows stay out of the page and are counted. | PASS | `apps/server/tests/test_immich_day.py` (`test_three_hundred_assets_page_without_duplication`). Server coverage gate: 544 passed, 1 skipped. Playwright pages `asset-a`, `asset-b`, then `asset-c` once. |
| PHOTO-03-A2 | Missing `localOffsetHours`, a failed thumbnail, excluded locked and trash assets, and a disconnected source are separate sentences. An empty ready day says "No photos on this day." only when the day total is zero. A disconnected source does not. The browser zone is `Asia/Kolkata` and the shown clock stays `00:30`, not `14:00`. | PASS | Server day and thumbnail tests; `photo-day.component.spec.ts`; `photo-connection.service.spec.ts`; `tests/e2e/photos-day.spec.ts` at 390×844 and 1280×800, light and dark. |
| PHOTO-03-LIFE | An owner change during a held day read returns `published: false` and does not restore photo ids. Disconnect during a held thumbnail returns `disconnected` and clears the cache. A 422 detail equal to the key is not copied. A failed next page keeps the photos already shown and the selected date. A late day response after `changed$` does not replace the current view. | PASS | Service spec held day and thumbnail cases; `photo-day.component.spec.ts` losing response and next-page failure. Same Karma run as below. |
| PHOTO-03-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion, timezone `Asia/Kolkata`. Disconnected read does not call the day route. After a synthetic connect, the day shows the clock, locked and trash sentences, the missing-zone sentence, a failed thumbnail, and one more page. Status receives focus after the read. The first new tile receives focus from the keyboard. Targets are at least 44px. Axe on `app-photos-section` is empty. No sideways scroll. | PASS | `npx playwright test --project=suite tests/e2e/photos-day.spec.ts`: 4 passed. Those four also passed inside `npx playwright test --project=suite`: 106 passed. No browser MCP tool was available. Playwright was the substitute. Screenshots were written under `test-results/suite/` for each theme and were not committed. |

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| No prior selected-day reader, thumbnail cache, or second credential store | None. PHOTO-02 owns the vault record and the probe. | The same `immich_connections` vault collection, `PhotoConnectionService`, and `apps/server/immich_connection.py`. New routes are `POST /api/photos/immich/day` and `POST /api/photos/immich/thumbnail`. | None removed. The month bucket is not stored. Object URLs are revoked on disconnect, lock, owner change, date change, and destroy. | `git diff` against `3a55f46200a7e91ccf6e189a12a02899359acb41`. The probe and vault collection remain. |

- Candidate class and protected counterexamples: feature addition. FlightAware settings, calendar feeds, the Finance vault protocol, and Pixels activity scores stay. PHOTO-04 was not implemented.
- Comparison base SHA and full replacement closure (including new files): `3a55f46200a7e91ccf6e189a12a02899359acb41`. Closure is the day and thumbnail routes, the settings day view, and the tests and docs in the diff.
- Production added/deleted/moved; comments/blank-only churn separately: `immich_connection.py` +464/−29, `photo-connection.service.ts` +272, `photo-day.component.ts` 246, its template 57, and its CSS 30. Section wiring is +2/−1. Production added 1072 and deleted 30. Nothing was moved.
- Independent equivalent implementations before/after: 0 / 1. The one implementation is the existing connection. There is no second photo library and no second key store.
- State/cache owners and public entry points before/after: the vault still owns ciphertext. `PhotoConnectionService` still owns the in-memory capability and clears it on disconnect, lock, and owner change. The day component owns thumbnail object URLs. New entry points: `readDay`, `thumbnail`, `POST /api/photos/immich/day`, and `POST /api/photos/immich/thumbnail`.
- Remaining old symbol/path search, including config and discovery: the probe route and `immich_connections` remain. No photo warehouse table was added.
- Follow-up change: which production files and independent policy owners now need editing: none in this PR. PHOTO-04 may show this day in Pixels. It must not add a browser-held key or call the live server until the owner restores Immich.
- Tests/docs/generated changes separately: new Python, Karma, and Playwright tests (879 added, 2 deleted). Docs are `docs/DATA_MODEL.md`, `docs/LIFECYCLE.md`, `connections.md`, and the two AGENTS.md notes (14 added, 11 deleted). The production bundle was rebuilt for Playwright and was not committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: +1042 production lines. This leaf adds the day read. The positive delta is the feature, not a copy of an existing reader.
- No behavior/data/meaningful assertion silently removed: confirmed. Existing photo-connection Playwright still passes, including the four viewports inside the suite run.

## Verification

The live Immich API was not called. Playwright and the server tests use scripted responses. The server autouse fixture refuses any transport that is not the synthetic mock.

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. Doc paths OK. Planning validation PASS (24 active packets, 12 parents, 195 completion records). 135 unittest tests OK. Node tests 21 pass / 0 fail. The same command was re-run after this table named that SHA. |
| `make lint-web` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. eslint-finance 344, eslint-site 6, eslint-packages 1, eslint-world-engine 0, all matching baselines. |
| `make typecheck-web` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. 825 SUCCESS. Statements 77.82% (14253/18313). |
| `make build-frontends` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. Production budget warning only: initial bundle 737.88 kB versus a 650 kB warning budget. Exit 0. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. 372 passed (3.8m). |
| `npx playwright test --project=suite` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. 106 passed (1.2m), including four `photos-day.spec.ts` viewports and four `photos-connection.spec.ts` viewports. |
| `make lint-python` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. Ruff 90 and suppressions 6 match the baselines. |
| `make typecheck-python` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. Mypy 79 findings match the baseline. |
| `./scripts/coverage-gate.sh server` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. 544 passed, 1 skipped. Total coverage 83.30% versus floor 61.53%. Notice: rose from the pinned 61.87%. The floor was not lowered and was not re-pinned. Perf gate passed. |
| `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS. 568 SUCCESS. Statements 65.69% (8676/13207). |
| `make e2e` | `27c5bc59a1e13637d3c1985c61ae4a61fa9ec1b7` | PASS on the rerun: 322 passed, 5 skipped (2.7m). The first run had 321 passed, 5 skipped, and 1 failed: `planning-study.spec.ts` expected the inspector beside a row at 1280 light. That file was not edited. The isolated rerun of `planning-study.spec.ts` passed (9 passed), and the full `make e2e` rerun passed. |

`CHROME_BIN` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` were `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`. The worktree used the shared checkout's `.venv` and `node_modules` via gitignored symlinks. Those symlinks were not committed.

## Handoff

- PR URL (leaf closure keyword only): opened after this file. Body is `Closes #417` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The live Immich API was not reached. Synthetic 3.3.5 responses are not production activation.
- Remaining external prerequisites or approved scope decisions: the owner must restore `immich_server` and create a key before a real day can be read. #304, #134, and #277 stay open. PHOTO-04 was not implemented.
- Next actor: review and merge of this leaf, then the archive PR.
