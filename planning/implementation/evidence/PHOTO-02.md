# PHOTO-02 — implementation evidence

- Leaf issue and parent(s): [#416](https://github.com/Vivekpsps3/vivek-monorepo/issues/416) PHOTO-02; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/photo-02`; `/tmp/vivek-photo-02`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `b1705571c2125d74f441ff8ebc8656ff4236bc1f`. `make test-fast` passed on `3bf8f21229c2a56bb6a32f9f205404c28b70338e` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: `git fetch origin main` on 2026-12-03 returned `b1705571c2125d74f441ff8ebc8656ff4236bc1f`. PHOTO-01 merge `90c60ceca0e8b4fab76a9b674b67cf7f269a8320` is an ancestor. NAV-04's Connections group and settings deep links were already on that base and were extended, not recreated. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/416#issuecomment-7386245188. No other open PR claimed #416.

## Acceptance

Synthetic fixtures only. The host `immich_server` container was not started. Nothing was sent to port 2283 or to any other live Immich API. The allowlist in tests is `https://photos.synthetic.test`. The key string `synthetic-photo-key-photo02` is a fixture, not a credential.

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| PHOTO-02-A1 | Two vault owners. Owner A stores ciphertext at client id `immich_connection` in `immich_connections`. Owner B's list is empty and B's delete returns `{deleted: 0}` without changing A's revision. The browser cache and probe body use only the signed-in owner's key. Switching owners drops capability and cached photo ids. | PASS | `apps/finance/backend/tests/test_immich_connection_owner.py`; `apps/web/src/app/settings/photo-connection.service.spec.ts` (two-owner case). Finance coverage gate: 161 passed. Web Karma: 817 SUCCESS. |
| PHOTO-02-A2 | Disconnect during a held probe. The late connected body includes `photos: [{id: secret-photo}]` and is ignored. The saved map stays empty. A 422 detail equal to the key is not copied into status, URLs, or logs. Server tests reject the key in query strings, log the fixed token `immich_probe_unreachable` instead of exception text, and keep `x-api-key` off the URL. | PASS | Service spec held-probe case; `apps/server/tests/test_immich_connection.py`; `tests/e2e/photos-connection.spec.ts` disconnect-during-hold. Server coverage gate: 536 passed, 1 skipped. Suite Playwright: 102 passed, including the four photo viewports. |
| PHOTO-02-LIFE | A losing response does not publish. Lock and `cleared$` drop capability and photo ids before a late flush. Ordinary unreachable/422 failure sets `keepDraft` and leaves the typed origin and key. Invalidation clears the draft. A failed delete says the saved key remains. | PASS | Service spec lock/failure cases; `photos-section.component.spec.ts` failure and disconnect cases. Same Karma and Playwright commands as above. |
| PHOTO-02-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion. Locked vault shows "Finance is locked." and Unlock Finance, with no API key field. Ready state tests, retries a non-echoing 422, connects to the synthetic 3.3.5 body, disconnects, and disconnects again during a held probe. Status, 44px targets, focus return, axe on `app-photos-section`, and no sideways scroll. | PASS | `npx playwright test --project=suite tests/e2e/photos-connection.spec.ts`: 4 passed. Those four also passed inside `npx playwright test --project=suite`: 102 passed. No browser MCP tool was available. Playwright was the substitute. Screenshots were written under `test-results/suite/` for each theme and were not committed. |

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| No prior Immich connector, photo library, or server key store | None. PHOTO-01 is a labeled contract only. | New owner-scoped vault collection `immich_connections` plus `POST /api/photos/immich/probe`. The probe stores nothing. | None removed. No second crypto protocol and no plaintext key table. | `rg -n -i immich` on the base found planning text and Pixels URL filters only. |
| Duplicated cross-tab invalidate collection list in `market-refresh-coordinator.service.ts` | The invalidate message check. | `FINANCE_COLLECTIONS` in `encrypted-store.persistence.ts`, which now includes `immich_connections`. | The hardcoded twelve-name list was deleted and replaced by that set. | `git diff` on that file. Finance Karma still accepts `holdings` and `assets` invalidations. |

- Candidate class and protected counterexamples: feature addition. FlightAware settings, calendar feeds, and the Finance vault protocol stay. Health collections stay the existing four names.
- Comparison base SHA and full replacement closure (including new files): `b1705571c2125d74f441ff8ebc8656ff4236bc1f`. Closure is the vault collection pair, the probe route, the Photos settings section, the return-context destination, and the tests and docs listed in the diff.
- Production added/deleted/moved; comments/blank-only churn separately: new production files are `apps/server/immich_connection.py` (217), `photo-connection.service.ts` (268), and the Photos section component (255 + 42 + 6). Existing production insertions are the collection name, vault read/save/delete, the public credential opener, router wiring, the settings section, one return destination, and the allowlist swap. The only production deletion is the duplicate invalidate list (4 lines) plus the import line it replaced. Nothing was moved.
- Independent equivalent implementations before/after: 0 / 1. The one implementation is the Finance vault record plus the server probe. There is no second photo library.
- State/cache owners and public entry points before/after: the vault still owns ciphertext. A new in-memory capability and photo-id cache live on `PhotoConnectionService` and clear on disconnect, lock, and owner change. New entry points: `openImmichCredential` and `POST /api/photos/immich/probe`.
- Remaining old symbol/path search, including config and discovery: the deleted list is gone. `FINANCE_COLLECTIONS` and `FINANCE_OWNER_COLLECTIONS` both contain `immich_connections`.
- Follow-up change: which production files and independent policy owners now need editing: none in this PR. PHOTO-03 may read the capability cache. It must not add a browser-held key or call the live server until the owner restores Immich.
- Tests/docs/generated changes separately: new Python, Karma, and Playwright tests; `docs/DATA_MODEL.md`, `docs/LIFECYCLE.md`, `connections.md`, and the two AGENTS.md notes. The production bundle was rebuilt for Playwright and was not committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: positive. This leaf adds the connection. The positive delta is the feature, not a copy of an existing connector.
- No behavior/data/meaningful assertion silently removed: confirmed. Old recovery files still take their collection list from the server snapshot. The health subset was not widened.

## Verification

The live Immich API was not called. Playwright and the server tests use scripted responses. The server autouse fixture refuses any transport that is not the synthetic mock.

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. Doc paths OK. Planning validation PASS (25 active packets, 12 parents, 194 completion records). 135 unittest tests OK. Node tests 21 pass / 0 fail. The same command was re-run after this table named that SHA. |
| `make lint-web` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. eslint-finance 344, eslint-site 6, eslint-packages 1, eslint-world-engine 0, all matching baselines. |
| `make typecheck-web` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. |
| `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 568 SUCCESS. Statements 65.73% (8682/13207). |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 817 SUCCESS. Statements 77.8% (14008/18005). |
| `make build-frontends` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. Production budget warning only: initial bundle 737.88 kB versus a 650 kB warning budget. Exit 0. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS on the rerun: 372 passed (3.8m). The first run, in parallel with Karma and coverage, had 371 passed and 1 failed: `town-review.spec.ts:305` stayed on the vault unlock URL for 90s. That file was not edited. The isolated rerun passed, including that test (1.4s). |
| `npx playwright test --project=suite` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 102 passed (1.7m), including four `photos-connection.spec.ts` viewports. |
| `make lint-python` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 282 files formatted. Ruff 90 and suppressions 6 match the baselines. |
| `make typecheck-python` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. Mypy 79 findings match the baseline. |
| `./scripts/coverage-gate.sh server` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 536 passed, 1 skipped. Total coverage 83.22% versus floor 61.53%. Notice: rose from the pinned 61.87%. The floor was not lowered and was not re-pinned. Perf gate passed. |
| `./scripts/coverage-gate.sh finance` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 161 passed. Total coverage 81.41% versus floor 81.03%. |
| `make e2e` | `3bf8f21229c2a56bb6a32f9f205404c28b70338e` | PASS. 322 passed, 5 skipped (2.6m). |

`CHROME_BIN` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` were `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`. The worktree used the shared checkout's `.venv` and `node_modules` via gitignored symlinks. Those symlinks were not committed.

## Handoff

- PR URL (leaf closure keyword only): opened after this file. Body is `Closes #416` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The live Immich API was not reached. Synthetic 3.3.5 responses are not production activation.
- Remaining external prerequisites or approved scope decisions: the owner must restore `immich_server` and create a key before a real connection can succeed. #304, #134, and #277 stay open. PHOTO-03 and PHOTO-04 were not implemented.
- Next actor: review and merge of this leaf, then the archive PR.
