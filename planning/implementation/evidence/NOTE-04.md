# NOTE-04 — implementation evidence

- Leaf issue and parent(s): [#425](https://github.com/Vivekpsps3/vivek-monorepo/issues/425) NOTE-04; parents [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304) and [#311](https://github.com/Vivekpsps3/vivek-monorepo/issues/311). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer for this leaf; `agent/note-04`; `/tmp/vivek-note-04`. The shared checkout was not edited. `/tmp/vivek-note-03` and `agent/note-03-archive` were not touched. HOME-06 paths were not edited.
- Base main SHA, current tested SHA: base `93299f832a7d6c3853cb4f4163277874ef642fdb` is the merge of #706. `make test-fast` passed on `e5eeca0841371e9d5896610640f6fb5e5c9466a3` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: NOTE-03 is on this base (PR #706, merge `93299f832a7d6c3853cb4f4163277874ef642fdb`). NOTE-03 archive PR #707 merged as `868be302a6d28f89a96186e501c6fcd032001a2c` and only moves the NOTE-03 packet, registry row, and queue row. PIX-02 is already in the completion registry. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/425#issuecomment-7419744135

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| NOTE-04-A1 | Unlock `2024-03-10` on the existing `/pixels/day` page, then lock Finance. The excerpt, path, and Obsidian link clear. A late ready response after `invalidated$` does not restore them. Disconnected copy stays "Notes are not connected." and is distinct from a missing date. | PASS | `day-notes.component.spec.ts`; `pixels-notes.spec.ts` lock step at 390×844 and 1280×800 |
| NOTE-04-A2 | Select `notes/trip.md` (`frontmatter`, excerpt `See the page`). Open uses only `obsidian://open?vault=synthetic-note-vault&file=notes%2Ftrip.md`. The day URL keeps `date`, `from`, and `year`. The selected file and source stay on the page. `missing-note` for `1999-01-01` has no open link and says nothing was created. | PASS | `note-open.spec.ts`; day-detail spec; four Playwright viewports |
| NOTE-04-LIFE | A day change drops the previous excerpt before the old response returns. A failed same-day retry keeps the notes already shown. Lock during a pending read clears text before that response resolves. The client does not send `created`. | PASS | `day-notes.component.spec.ts` held responses; Playwright unreadable retry |
| NOTE-04-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion. List, excerpt, 44px targets, return on the same day page, axe on `app-day-notes`, and no horizontal scroll. The score vector stays the quiet day and does not contain the excerpt. Learning annotations stay outside the note list. | PASS | `npx playwright test --config apps/web/e2e/playwright.config.ts pixels-notes.spec.ts`: 4 passed. Screenshots stayed under `test-results/` and were not committed. |

The list is `app-day-notes` on the existing day surface when `pageMode` is true. There is no second day route. The year sheet still uses the collapsed notes source line. Opening is `obsidian://open` with the configured directory's last segment as `vault` and the vault-relative `.md` id as `file`. `path=`, `obsidian://new`, and `obsidian://daily` are not emitted. The absolute directory is not placed in the href. Obsidian is not installed, so the URI is asserted as navigation and the day stays in this app. It is not an observed Obsidian window.

CI uses the synthetic vault path `/tmp/synthetic-note-vault` and mocked `POST /api/notes/vault/day`. One read-only check of `/home/vivek/Deployments/obsidian-vault` ran as `pytest apps/server/tests/test_note_connection.py::test_owner_vault_is_read_only` and passed. That test fingerprints the tree before and after and asserts they match. It does not write, rename, or delete. Directories stayed mode `0775` and the four files stayed mode `0664`: `Daily Notes/2026-12-04.md`, `notes/trip.md`, `Excluded/secret.md`, `.obsidian/app.json`. Content digests were `1184168ec40c944fe72c39f8d92e1bd25f11f379015910bdcf87bd9a94dd2aba`, `7d7c9ebf467b1e24de13af5dc9edb1534adbd9ea90eb2a5fa1b7b7df922d2489`, `e9e24b0e46328f71d74e19787abc093848c498c2c94586cf8dfdf8916a6df2cc`, and `e44755f5edea07c280feedfdd855542bc0d473f0481aafc9ea1b444b7311ff10`. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. File modified time is not a memory date. The day query for `1999-01-01` stayed `missing-note` with `created: false`.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| No Pixels note list existed. The day page had a collapsed notes source sentence and the photo list. | Year sheet source line, `app-day-photos`, concept annotations, weekly review URI. | `app-day-notes` on `/pixels/day` for the note list. Photos, concepts, and review stay where they were. | On the day page only, the duplicate notes and photos source paragraphs are omitted so each component owns `data-source`. The year sheet source lines remain. | `pixels-day.spec.ts` still expects one absent notes source when disconnected. `review.ts` was not edited. |

- Candidate class and protected counterexamples: display on the existing day page. There was no note-excerpt component to delete. The NOTE-03 reader, route, and credential record stay the owners of dates and paths.
- Comparison base SHA and full replacement closure (including new files): `93299f832a7d6c3853cb4f4163277874ef642fdb`. New production files: `note-open.ts` (36), `day-notes.component.ts` (250), `.html` (48), `.css` (31). Edited production files: `day-detail.component.ts` (+2/−1), `day-detail.component.html` (+2/−1).
- Production added/deleted/moved; comments/blank-only churn separately: production +369/−2. Guidance `pixels/AGENTS.md` is +3/−4 and stays at 299 words. `connections.md` is +3/−2. `roadmap.md` was not edited.
- Independent equivalent implementations before/after: 0 / 1. The day page is the only Pixels excerpt surface. Settings still shows the connection, not this day list.
- State/cache owners and public entry points before/after: excerpts stay in the day component until day change, lock, or owner invalidation. `NoteConnectionService.openDay` is unchanged. Selection is component state, not a URL query, so the private path is not copied into the return URL.
- Remaining old symbol/path search, including config and discovery: `/pixels/day` is still the only day route. `townTestMatch` includes `pixels-notes.spec.ts`. The weekly review link remains a typed URI.
- Follow-up change: which production files and independent policy owners now need editing: none for this leaf. Home and Terminal galleries stay later leaves.
- Tests/docs/generated changes separately: `day-notes.component.spec.ts` 203, `note-open.spec.ts` 30, `day-detail.component.spec.ts` +60/−1, `day-page.component.spec.ts` +6, `pixels-notes.spec.ts` 225, discovery list +1/−1 in two files.
- Net production delta and specific reviewed safety/compatibility exception if positive: +367. The positive delta is the day list, the selected excerpt, and the exact open URI. It is not a simplification claim. Coverage floors were not lowered. Web Karma measured statements 77.74%, branches 66.08%, functions 81.08%, lines 83.27%.
- No behavior/data/meaningful assertion silently removed: confirmed. Score vectors, concept annotations, and photo open stay. #304, #311, #134, and #277 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `e5eeca0841371e9d5896610640f6fb5e5c9466a3` | PASS. 135 unittest tests, doc paths, planning validation. PATH used `/tmp/vivek-note-04/.venv/bin` |
| `make lint-web` | same worktree | PASS |
| `make typecheck-web` | same worktree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 861 SUCCESS |
| `make build-frontends` | same worktree | PASS. Existing initial-size warning 734.79 kB |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same worktree | PASS. 380 passed |
| `npx playwright test --project=suite` | same worktree | PASS. 110 passed |
| `pytest apps/server/tests/test_note_connection.py::test_owner_vault_is_read_only` | same worktree | PASS. Read-only. Vault bytes were not written |
| `make test-fast` | same worktree after this table named that SHA | PASS |

`python3 planning/implementation/plan.py launch NOTE-04` printed the commands above except the owner-vault pytest, which is the read-only vault check for this leaf. Server production files were not changed, so the server coverage gate was not required.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #425` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The open path is a local URI, not an Obsidian app. Obsidian itself is still not installed.
- Remaining external prerequisites or approved scope decisions: Home and Terminal galleries are later leaves. #304, #311, #134, and #277 stay open.
- Next actor: review of this pull request.
