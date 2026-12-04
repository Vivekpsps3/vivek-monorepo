# NOTE-03 — implementation evidence

- Leaf issue and parent(s): [#420](https://github.com/Vivekpsps3/vivek-monorepo/issues/420) NOTE-03; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/note-03`; `/tmp/vivek-note-03`. The shared checkout was not edited. `/tmp/vivek-note-02` was not touched.
- Base main SHA, current tested SHA: base `961d5db7c9180f28a5acf06e76b0c4c1c1a17adc` is the merge of #705, fast-forwarded onto this branch before the implementation commit. `make test-fast` passed on the worktree before this file named the implementation commit. The follow-up that names that commit was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: NOTE-02 is on this base (PR #704, merge `27c63f28b4395af7b6a5a2f1e49dbb7645963fd1`). NOTE-02 archive PR #705 is merged (`961d5db7c9180f28a5acf06e76b0c4c1c1a17adc`). Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/420#issuecomment-7417913553

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| NOTE-03-A1 | Rename `notes/alpha.md` to `notes/beta.md` on the same filesystem. Identity stays `st_dev:st_ino` from the read-only fd. The path id changes with the file. Two explicit dates on that note stay listed. A second source on the same day stays a separate membership. A filename outside the confirmed daily folder stays undated. Wiki-link text is reduced to its label and the client drops any leftover `[[` or `]]`. | PASS | `apps/server/tests/test_note_connection.py` (`test_rename_keeps_identity_and_a_missing_day_creates_nothing`); service and section specs; Playwright dated state |
| NOTE-03-A2 | Opening `1999-01-01` and `2024-03-12` returns `missing-note` with `created: false`. The synthetic tree and the owner directory gain no file. A day absent from a truncated read is `incomplete`, not a false missing note. | PASS | Same server test; owner-vault read-only test; Playwright missing-date state |
| NOTE-03-LIFE | An invalid daily folder or an impossible civil date keeps the drafts and does not call the day route. A late day response after an owner change is `published: false` and does not restore notes. Lock clears path, daily folder, day, and notes. A 422 keeps the date draft and the notes already shown. | PASS | `note-connection.service.spec.ts`; `notes-section.component.spec.ts`; Playwright disconnect during a held read |
| NOTE-03-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion. Locked vault, connect, unreadable retry, two date sources, missing date, same identity after the day query, disconnect, 44px targets, focus return, and axe on `app-notes-section`. | PASS | `npx playwright test --project=suite tests/e2e/notes-connection.spec.ts`: 4 passed, then the full suite project: 110 passed. Screenshots stayed under `test-results/` and were not committed. |

Obsidian is not installed. The owner rule for `/home/vivek/Deployments/obsidian-vault` is therefore not an observed Daily Notes plugin setting. For that directory only, a file directly under `Daily Notes/` named `YYYY-MM-DD.md` is a memory date, and an explicit `date:` property whose value is `YYYY-MM-DD` is a memory date. A filename elsewhere that merely looks like a date stays undated. File modified time is not a date. The reader does not hardcode that host path or that folder. A filename counts only when the request sends `daily`. An empty `daily` leaves every filename undated. The owner-vault test sends `daily="Daily Notes"` explicitly and asserts the unconfigured read does not treat `Daily Notes/2026-12-04.md` as a date. Frontmatter follows the NOTE-01 contract: any property value that is exactly `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm:ss` counts, including the owner's `date:` key; a zone suffix and a date inside a wiki link do not. CI uses the synthetic fixture `tmp_path / "vault-note-03"` and skips the owner directory when it is absent. One read-only check against the real directory ran inside the server tests. Its fingerprint before and after was `3388ec8841d62833e52a2f6041d370cd4f8d396ebdfff44aa3bde54d9b1ab1aa`. Directories stayed mode `0775` and the four files stayed mode `0664`: `Daily Notes/2026-12-04.md`, `notes/trip.md`, `Excluded/secret.md`, `.obsidian/app.json`. Nothing there was written, renamed, or deleted. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. `note_connection.py` contains neither `st_mtime` nor `getmtime`.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| NOTE-02 reader had no date membership and no stable inode identity. The weekly review URI in `review.ts` is still only a typed link. | Probe and read, Settings notes section, `note_connections` path ciphertext. | The same reader, service, and collection. Dates and identity are fields on the existing note projection. The optional daily folder is an extra field on the same vault record, omitted when empty so older records still load. | No second reader, route family, or collection. Probe still accepts only `{path}`. | `git diff` does not touch `review.ts` or `encrypted_storage.py`. Server tests still show excluded and secret files unopened. |

- Candidate class and protected counterexamples: this extends the NOTE-02 connection. There was no dated-note projection to delete. The schema table `notes` stays unrelated. No Pixels dated list was added (NOTE-04).
- Comparison base SHA and full replacement closure (including new files): `961d5db7c9180f28a5acf06e76b0c4c1c1a17adc`. No new production file. Extended production files and their diffs: `note_connection.py` (+277/−20), `note-connection.service.ts` (+223/−32), `notes-section.component.ts` (+56/−2), `.html` (+34/−2), `.css` (+1), `encrypted-store.persistence.ts` (+9/−6), `encrypted-store.service.ts` (+7/−3), `public-api.ts` (+11/−6).
- Production added/deleted/moved; comments/blank-only churn separately: production about +618/−71. Guidance, `connections.md`, `DATA_MODEL.md`, and `LIFECYCLE.md` are separate.
- Independent equivalent implementations before/after: 1 / 1. The same server reader and the same Finance record remain the only owners.
- State/cache owners and public entry points before/after: excerpts, dates, and the daily folder live in `NoteConnectionService` until disconnect, lock, or owner change. `POST /api/notes/vault/read` accepts an optional `daily`. New `POST /api/notes/vault/day` returns `created: false` and does not create a file. Both keep `Cache-Control: no-store, private`.
- Remaining old symbol/path search, including config and discovery: `review.ts` still stores only an owner-typed URI. Probe body is still `{path}`. `note_connections` is unchanged as a collection name. The server does not store the folder.
- Follow-up change: which production files and independent policy owners now need editing: none for this leaf. Pixels display stays NOTE-04.
- Tests/docs/generated changes separately: server test +189/−4, service spec +123/−12, section spec +83/−6, Playwright spec +77/−7, finance store spec +6/−2. Docs: `connections.md` +8/−2, `DATA_MODEL.md` and `LIFECYCLE.md` one sentence each, three AGENTS files kept at or under 300 words.
- Net production delta and specific reviewed safety/compatibility exception if positive: about +547. The positive delta is date membership, inode identity, the day query, and the optional daily folder on the existing connection. It is not a simplification claim. Coverage floors were not lowered. Server coverage measured 83.50% against pin 61.87 and floor 61.53. Finance Python was not changed, so its coverage gate was not required.
- No behavior/data/meaningful assertion silently removed: confirmed. NOTE-02 exclusion, disconnect, and wiki-link behavior remains. `roadmap.md` was not edited. #277, #134, and #304 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | worktree before the implementation commit; PATH used `/tmp/vivek-note-03/.venv/bin` | PASS. 135 unittest tests, doc paths, planning validation |
| `make lint-web` | same worktree | PASS. eslint baselines unchanged |
| `make typecheck-web` | same worktree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 854 SUCCESS. Statements 77.76%, branches 66%, functions 80.95%, lines 83.33% |
| `make build-frontends` | same worktree | PASS. Existing initial-size warning 727.91 kB |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same worktree | PASS. 376 passed |
| `npx playwright test --project=suite` | same worktree | PASS. 110 passed, including four dated-note viewports |
| `make lint-python` | same worktree | PASS. ruff format, ruff baseline, suppressions baseline |
| `make typecheck-python` | same worktree | PASS. mypy baseline |
| `./scripts/coverage-gate.sh server` | same worktree | PASS. 553 passed, 1 skipped. Total 83.50%. Floor 61.53. Pin left at 61.87 |
| `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 569 SUCCESS. Statements 65.71%, branches 53.37%, functions 62.47%, lines 69.25% |
| `make e2e` | same worktree | PASS. 326 passed, 4 skipped |
| `make test-fast` | after the follow-up names the implementation commit | recorded in that follow-up |

`python3 planning/implementation/plan.py launch NOTE-03` printed the commands above. Finance Python coverage was not in that list and `encrypted_storage.py` did not change. Focused notes Karma was 10 SUCCESS before the full web suite. The real-vault test ran inside the server coverage gate and passed.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #420` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The read path is the local directory, not an Obsidian app. Obsidian itself is still not installed.
- Remaining external prerequisites or approved scope decisions: Pixels dated excerpts stay NOTE-04. The daily folder is per connection, not a shipped vault-root default. #304, #134, and #277 stay open.
- Next actor: review of this pull request.
