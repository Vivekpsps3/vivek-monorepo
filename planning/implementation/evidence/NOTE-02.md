# NOTE-02 — implementation evidence

- Leaf issue and parent(s): [#419](https://github.com/Vivekpsps3/vivek-monorepo/issues/419) NOTE-02; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/note-02`; `/tmp/vivek-note-02`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `d13f91975b8d064d87734e8bf37f75565cf29daa`. `make test-fast` passed on `6745e51972281d106287cf39c6bc8ab365ef5c0d` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: worktree base `d13f91975b8d064d87734e8bf37f75565cf29daa` (merge of #701). NOTE-01 (#418, PR #697, merge `7cdd23a6085e62eaae184251ce8b66f25b5fa022`) and NAV-04 are on that base. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/419#issuecomment-7416075661

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| NOTE-02-A1 | Synthetic vault drops `Excluded/`, dot paths, symlinks, outside files, frontmatter, and markup. The client drops unsafe ids and any remaining `<>` or `javascript:`. The template interpolates text. The real directory's `Excluded/secret.md` and `.obsidian/app.json` are not excerpted. | PASS | `apps/server/tests/test_note_connection.py`; `note-connection.service.spec.ts`; `notes-section.component.spec.ts`; `tests/e2e/notes-connection.spec.ts` |
| NOTE-02-A2 | Disconnect, lock, and owner change during a held read clear excerpts and ignore the late body. Opens use `O_RDONLY`, `O_CLOEXEC`, and `O_NOFOLLOW`. The real directory's fingerprint is unchanged. | PASS | Same server test, service spec, component spec, and the four Playwright viewports |
| NOTE-02-LIFE | A 422 or unreadable probe keeps the path draft and previously shown notes. Invalidation clears the draft and excerpts. A late response is `published: false` and does not save. | PASS | Service spec held probe, lock, and owner cases; component spec; Playwright disconnect during a held read |
| NOTE-02-VIEW | 390×844 touch and 1280×800 keyboard, light and night, reduced motion. Locked vault, connect, unreadable retry, one safe note, disconnect, 44px targets, focus return, and axe on `app-notes-section`. | PASS | `npx playwright test --project=suite tests/e2e/notes-connection.spec.ts`: 4 passed. No browser tool was available. Playwright was the substitute. Screenshots stayed under `test-results/` and were not committed. |

The owner directory `/home/vivek/Deployments/obsidian-vault` was read by one skipped-unless-present test. CI does not need that path. The synthetic fixture is `tmp_path / "vault-note-02"`. A filename such as `2026-12-04` can be a title. Responses have no date field. The frontmatter value `2026-12-03` is not returned. Status copy says a filename is not a confirmed date.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| No note connector on the base. The weekly review typed URI in `apps/web/src/app/town/health/review.ts` | That review field only. No reader, route, or vault collection. | `note_connection.py` reads one owner-sent directory. `openNoteCredential` stores the path in `note_connections`. Settings section `notes` shows excerpts in memory. | No prior path removed. The review field stays. No second cipher and no server note table. | `git diff` does not touch `review.ts`. The schema test shows sqlite names unchanged after probe and read. |

- Candidate class and protected counterexamples: there was no note projection to delete. The existing schema table `notes` is unrelated and remains. Health collections were not given `note_connections`.
- Comparison base SHA and full replacement closure (including new files): `d13f91975b8d064d87734e8bf37f75565cf29daa`. New production files: `apps/server/note_connection.py` (334), `note-connection.service.ts` (367), `notes-section.component.ts` (260), `.html` (46), `.css` (10). Changed production files: `encrypted_storage.py` (+1), `encrypted-store.persistence.ts` (+51), `encrypted-store.service.ts` (+12), `public-api.ts` (+27), `main.py` (+3/−1), `routes.json` (+1/−1), `settings.registry.ts` (+6).
- Production added/deleted/moved; comments/blank-only churn separately: production about +1116/−2. Guidance and `connections.md` are separate. Blank-only lines are not split out.
- Independent equivalent implementations before/after: 0 / 1. The Finance vault collection is the only path store. The server does not persist the path.
- State/cache owners and public entry points before/after: excerpts live in `NoteConnectionService` until disconnect, lock, or owner change. `POST /api/notes/vault/probe` and `POST /api/notes/vault/read` take the path per request and return `Cache-Control: no-store, private`.
- Remaining old symbol/path search, including config and discovery: `review.ts` still stores only an owner-typed URI. No plugin, port, or API key was added. `note_connections` is on both collection lists that `scripts/check_collection_policy.py` pins.
- Follow-up change: which production files and independent policy owners now need editing: none for this leaf. Date membership stays NOTE-03.
- Tests/docs/generated changes separately: server test 369, finance owner test 83, persistence spec +30, service spec 205, section spec 188, Playwright spec 173. Docs: `connections.md` +38/−14, `DATA_MODEL.md` +4, `LIFECYCLE.md` +1, three AGENTS files trimmed to the 300-word budget.
- Net production delta and specific reviewed safety/compatibility exception if positive: about +1114. The positive delta is the reader, the Settings section, and the vault collection. It is not a simplification claim. Coverage floors were not lowered. Server coverage measured 83.42% against pin 61.87 and floor 61.53. Finance coverage measured 81.41% against pin 82.03 and floor 81.03.
- No behavior/data/meaningful assertion silently removed: confirmed. The 2026-12-03 survey in `connections.md` stays labeled as that survey. The 2026-12-04 directory selection is a separate paragraph. `roadmap.md` was not edited. #277, #134, and #304 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `6745e51972281d106287cf39c6bc8ab365ef5c0d` | PASS |
| `make lint-web` | same worktree | PASS. eslint baselines unchanged |
| `make typecheck-web` | same worktree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 852 SUCCESS. Statements 77.84%, branches 66.05%, functions 80.93%, lines 83.4% |
| `make build-frontends` | same worktree | PASS. Existing initial-size warning 727.80 kB |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same worktree | PASS. 376 passed |
| `npx playwright test --project=suite` | same worktree | PASS. 110 passed, including four notes viewports |
| `make lint-python` | same worktree | PASS. ruff format, ruff baseline, suppressions baseline |
| `make typecheck-python` | same worktree | PASS. mypy baseline |
| `./scripts/coverage-gate.sh server` | same worktree | PASS. 552 passed, 1 skipped. Total 83.42%. Floor 61.53. Pin left at 61.87. Perf gate passed |
| `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 569 SUCCESS. Statements 65.76%, branches 53.38%, functions 62.55%, lines 69.3% |
| `make e2e` | same worktree | PASS. 326 passed, 4 skipped |
| `./scripts/coverage-gate.sh finance` | same worktree | PASS. 162 passed. Total 81.41%. Floor 81.03. Pin left at 82.03 |
| `make test-fast` | same worktree after this table named that SHA | PASS |

`python3 planning/implementation/plan.py launch NOTE-02` printed the commands above except the finance coverage gate, which ran because `encrypted_storage.py` changed. Focused notes Karma was 8 SUCCESS before the full web suite. The real-vault test ran inside the server coverage gate and passed. A later `lstat` of `/home/vivek/Deployments/obsidian-vault` still showed directories mode `0775`, files mode `0664`, and the same four files (`Daily Notes/2026-12-04.md`, `notes/trip.md`, `Excluded/secret.md`, `.obsidian/app.json`). Nothing under that directory was written, renamed, or deleted.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #419` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The read path is the local directory, not an Obsidian app. Obsidian itself is still not installed.
- Remaining external prerequisites or approved scope decisions: date membership stays NOTE-03. The published `YYYY-MM-DD` default was not read from an Obsidian config. #304, #134, and #277 stay open.
- Next actor: review of this pull request. NOTE-03 is a later leaf.
