# ROOM-15 — implementation evidence

- Leaf issue and parent(s): [#485](https://github.com/Vivekpsps3/vivek-monorepo/issues/485) ROOM-15; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer for this leaf; `agent/room-15`; `/tmp/vivek-room-15`. The shared checkout was not edited. `/tmp/vivek-home-06-archive` and `agent/home-06-archive` were not touched. `queue.json`, `completed/registry.json`, and `roadmap.md` were not edited.
- Base main SHA, current tested SHA: implementation base `bbe4f6db8564ec8803dbac0d467f3c67a31c6d8b` is the merge of #709. `make test-fast` passed on `8a840b92adf95ed3d48f504913b2e064060d8b8f` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: SCENE-03, MERGE-01, and NOTE-03 are on this base. After the worktree was created, origin/main moved to `085d3ea2de7b2d80ec51cffffed1d43648ecebce` (PR #711), which only archives HOME-06. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/485#issuecomment-7422530977

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| ROOM-15-A1 | Seed `pixels-facts` concept `Synthetic concept`, note `synthetic private note`, understood `2026-08-15`. Redate to `2026-08-01`, reload, and see that date on the study timeline and on `/pixels` for `2026-08-01`. Archive removes the timeline row and the Pixels heading, keeps the Archived shelf card and the note, and leaves the World day list showing the concept. Delete removes the id from both concept lists, the World button, and the Pixels heading. | PASS | `concept-sheet.component.spec.ts`; `world.spec.ts` `redates, archives, and deletes the dated annotation` at 1280 light |
| ROOM-15-A2 | The same concept stays on the shelf and timeline when notes are not connected. Typing `1999-01-01` and showing that date does not call `/api/notes/`, does not change the status `Notes are not connected.`, and keeps the typed date. There is no `obsidian://` link and no second editor. | PASS | `study-notebook.component.spec.ts`; `world.spec.ts` `keeps the concept when the notebook cannot read notes` |
| ROOM-15-LIFE | A failed redate leaves the timeline on `2026-08-15`, shows `That date was not saved.`, and keeps `2026-08-01` in the date input. A patch that resolves after lock does not publish. A failed same-day note read keeps the notes already shown. Lock or disconnect clears the date draft and a late note response. An invalid date keeps the draft and says `Use a real date, like 2024-03-10.` | PASS | `concept-sheet.component.spec.ts` held redate; `study-notebook.component.spec.ts` held read |
| ROOM-15-VIEW | 1280×800 light keyboard redate, archive, and delete, plus 390×844 night touch redate. Timeline links and `Show this date` are at least 44px. Reduced motion has no animations. Axe on `app-library-study` has no serious or critical violations. No horizontal scroll at 390. Focus on arrival stays on the Study heading. | PASS | `world.spec.ts` annotation, notebook, and phone redate tests. Screenshots stayed under `test-results/` and were not committed. |

The study route is still `/town/library/study` and `/town/library/study/:conceptId`, loading `LibraryStudyComponent`. The concept shelf is the existing concept sheet. Its records stay on `GET/POST/PATCH/DELETE /api/world/concepts`. There is no GET-by-id and no second concept store. Unknown and other-owner responses stay 404 with `That concept doesn't exist.` The learning timeline is the same concepts signal: non-archived rows with `understood_on`, ordered by date, name, and id. Redate writes only after the patch succeeds, so a failed redate does not move the saved annotation. Archive and delete still update that one list.

The notebook desk calls the existing `NoteConnectionService.openDay`. It does not add a reader or a general note editor. The Hall weekly reflection at `/town/review` remains the only general review editor. The desk has a date field and buttons, not a second form. An open link is rendered only for a note the day query already returned: `Open {title} in Obsidian`, href `obsidian://open?vault=&file=`. `path=`, `obsidian://new`, and `obsidian://daily` are not emitted. `Excluded/` and dot paths are not linked. A missing date says `Nothing was created.` and does not create a file. When notes are disconnected, the study body does not contain the word Obsidian.

`obsidianNoteUrl` moved from `apps/web/src/app/pixels/note-open.ts` to `apps/web/src/app/platform/note-open.ts` so the study can use the same function without a world-to-pixels import. The day page imports that platform function. The URL rules are unchanged.

Date membership for `/home/vivek/Deployments/obsidian-vault` is the owner's instruction to use that folder, plus the published `YYYY-MM-DD` Daily Notes default. It is not an observed Obsidian setting. Obsidian is not installed. For this folder only, a note is dated by `Daily Notes/YYYY-MM-DD.md` or an explicit `date: YYYY-MM-DD` property. File modification time is not a date. A date-like filename elsewhere stays undated. This leaf did not write, rename, or delete anything in that directory. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. No live Immich connection was invented. Browser journeys use the synthetic `pixels-facts` seed. Off-host backup is out of scope.

One read-only check, `PYTHONPATH=$PWD pytest apps/server/tests/test_note_connection.py::test_owner_vault_is_read_only`, passed. It fingerprints the tree before and after and asserts they match. Directories stayed mode `0775` and the four files stayed mode `0664`: `Daily Notes/2026-12-04.md`, `notes/trip.md`, `Excluded/secret.md`, `.obsidian/app.json`. Content digests were `1184168ec40c944fe72c39f8d92e1bd25f11f379015910bdcf87bd9a94dd2aba`, `7d7c9ebf467b1e24de13af5dc9edb1534adbd9ea90eb2a5fa1b7b7df922d2489`, `e9e24b0e46328f71d74e19787abc093848c498c2c94586cf8dfdf8916a6df2cc`, and `e44755f5edea07c280feedfdd855542bc0d473f0481aafc9ea1b444b7311ff10`. `Daily Notes/1999-01-01.md` was absent. The day query for `1999-01-01` stayed `missing-note` with `created: false`.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Study heading `{{ copy.concepts }}` (`concept-sheet-title`) | `app-concept-sheet` on `/town/library/study` | Same sheet, heading `Concept shelf` (`concept-shelf-title`), plus a derived learning timeline | Heading renamed. Timeline is not a second store. | `world.spec.ts` still finds the concept card, note, source, and understood date. |
| `obsidianNoteUrl` in `pixels/note-open.ts` | `app-day-notes` | `platform/note-open.ts` | Moved. Day page and notebook desk both call it. | `note-open.spec.ts` moved with the function. Shared-boundary check passed. |
| No notebook desk existed. | Weekly review at `/town/review`, note settings, day-note list | Those three plus `app-study-notebook` for a date lookup | Added the desk. No review textarea and no second form. | Disconnected study body does not match `/Obsidian\|import notes/i`. `study.locator('form')` stays 0 after concept save. |

- Candidate class and protected counterexamples: presentation on the existing study route. Concept ids, notes, sources, understood dates, and archive state stay on `/api/world/concepts`. The weekly review editor was not copied.
- Comparison base SHA and full replacement closure (including new files): `bbe4f6db8564ec8803dbac0d467f3c67a31c6d8b`. New production files: `study-notebook.component.ts` (233), `.html` (35), `.css` (60). `note-open.ts` moved with no line change.
- Production added/deleted/moved; comments/blank-only churn separately: production +401/−9, net +392. Guidance is `apps/web/AGENTS.md` +1/−1 (299 words), `apps/web/src/app/world/AGENTS.md` +4/−2 (300 words), and `planning/living-world/README.md` +3/−3 (54 words). `roadmap.md` was not edited. Blank-only lines are not split out.
- Independent equivalent implementations before/after: one concept store and one general review editor, before and after. The timeline reads the sheet's concept list. The desk reads `NoteConnectionService`.
- State/cache owners and public entry points before/after: concepts stay in the sheet. Notebook excerpts and the date draft clear on `invalidated$`. `openDay` and the concept API are unchanged.
- Remaining old symbol/path search, including config and discovery: `/town/library/study` is still the study route. `pixels/note-open.ts` is gone. `/town/review` is still the weekly reflection.
- Follow-up change: which production files and independent policy owners now need editing: none for this leaf. The queue move waits for the orchestrator. ROOM-16 is a later leaf.
- Tests/docs/generated changes separately: `concept-sheet.component.spec.ts` +88/−1, `study-notebook.component.spec.ts` 150, `library-study.component.spec.ts` +6, `world.spec.ts` +119, `note-open.spec.ts` moved. No generated bundle is committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: +392. The positive delta is the shelf heading, the derived timeline, and the notebook desk. It is not a simplification claim. Coverage floors were not lowered. Web Karma measured statements 77.97% (15326/19654), branches 66.2% (6979/10542), functions 81.51% (3277/4020), lines 83.46% (13404/16059).
- No behavior/data/meaningful assertion silently removed: confirmed. Concept create, update, archive, redate, and delete stay. Pixels still hides an archived annotation. The World day list still shows an archived understood concept until delete. #304, #134, and #277 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `8a840b92adf95ed3d48f504913b2e064060d8b8f` | PASS. 135 unittest tests, doc paths, planning validation. PATH used `/tmp/vivek-room-15/.venv/bin` |
| `make lint-web` | same worktree | PASS |
| `make typecheck-web` | same worktree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 875 SUCCESS |
| `make build-frontends` | same worktree | PASS. Existing initial-size warning 735.02 kB. Budget was not raised. Release `973e5f513e95665e1d03de09f57d67691a5b53c9f115770641ac270b9bf4ef59` |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same worktree | PASS. 383 passed |
| `npx playwright test --project=suite` | same worktree | PASS. 114 passed |
| `PYTHONPATH=$PWD pytest apps/server/tests/test_note_connection.py::test_owner_vault_is_read_only` | same worktree | PASS. Read-only. Vault bytes were not written |
| `make test-fast` | same worktree after this table named that SHA | PASS |

`python3 planning/implementation/plan.py launch ROOM-15` names the docs and web_front commands above. The owner-vault pytest is the read-only vault check for this leaf. Server production files were not changed, so the server coverage gate was not required.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #485` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The open path is a local URI, not an Obsidian app. Obsidian itself is still not installed.
- Remaining external prerequisites or approved scope decisions: the queue archive is a later orchestrator change. #304, #134, and #277 stay open. Off-host backup stays out of scope.
- Next actor: review of this pull request.
