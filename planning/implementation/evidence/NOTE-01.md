# NOTE-01 — implementation evidence

- Leaf issue and parent(s): [#418](https://github.com/Vivekpsps3/vivek-monorepo/issues/418) NOTE-01; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/note-01`; `/tmp/vivek-note-01`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `71433d763f52a4cada1c6146320532bbe153a2cf`. `make test-fast` passed on `ab214d78be934f1d0cd36d2ae582526994f7e5fc` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: `git fetch origin main` on 2026-12-03 returned `71433d763f52a4cada1c6146320532bbe153a2cf` (PHOTO-04 archive). Packet dependencies: none. #418 was open with no comments before the claim. Open pull requests at claim: none. No competing NOTE-01 claim. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/418#issuecomment-7395742524

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| NOTE-01-A1 | No vault, installer, registry, or read path on this host. A local-only vault is not treated as readable by the hosted app. Hosted state is `unavailable`, which is not an empty day and not `missing-note`. | PASS as an unavailable-source survey. Not a live vault read. | [Obsidian section](../../product-revamp/connections.md) "Observed access" and the commands below. |
| NOTE-01-A2 | Synthetic fixtures `daily-filename-1`, `frontmatter-date-1`, `two-dates-1`, `datetime-1`, `missing-note-1`, `undated-1`, `excluded-files-1`, `sync-excluded-1`, `dot-config-1`, and `unselected-1` each have a separate disposition. Private notes stay out because no folder was selected. Excluded paths are not excerpted. | PASS as a labeled contract. Not observed on a live vault. | Contract table in the same section. Published Daily Notes default is synthetic configuration only. |

Fixture: the named rows in the contract. They were not loaded from a vault. No screenshot, because this leaf does not change an app screen. No note body was opened.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Open Obsidian proposal in `connections.md` (no observed vault, no date table, no exact-open form, transport not decided) | Planning readers and NOTE-02/03/04 packets. No app caller. | The same section, now split into observed access, a labeled contract, and the unselected proposal. | Replaced in place. No production path removed. | `git diff --name-only` has no `apps/`, `packages/`, or `scripts/` file. |

- Candidate class and protected counterexamples: stale planning text. No note client, route, or migration existed on the base, so none was deleted. The weekly review's optional typed link stays. Finance, Media, Travel, and Town behavior stay.
- Comparison base SHA and full replacement closure (including new files): `71433d763f52a4cada1c6146320532bbe153a2cf`. Closure is `planning/product-revamp/connections.md` and this evidence file.
- Production added/deleted/moved; comments/blank-only churn separately: production 0 / 0 / 0.
- Independent equivalent implementations before/after: 0 / 0. No second note store.
- State/cache owners and public entry points before/after: unchanged. No new route or credential store. `apps/web/src/app/town/health/review.ts` still stores only an owner-typed URI.
- Remaining old symbol/path search, including config and discovery: repo search for `obsidian://` finds that review test and the new contract. No connector was added.
- Follow-up change: which production files and independent policy owners now need editing: none in this PR. NOTE-02 must not add a bridge until the owner names a vault and one authorized read path.
- Tests/docs/generated changes separately: planning docs only. No generated bundle.
- Net production delta and specific reviewed safety/compatibility exception if positive: production delta 0. No safety exception.
- No behavior/data/meaningful assertion silently removed: confirmed. NOTE-02, NOTE-03, and NOTE-04 packets were not edited. The three integration shapes remain, marked not selected. `planning/product-revamp/roadmap.md` was not edited.

## What was inspected

2026-12-03, without printing secrets or note bodies.

| Check | Result |
| --- | --- |
| Repo search for Obsidian | Planning text plus the weekly review's optional `http` / `https` / `obsidian:` link. No vault path, token, or env example. |
| `command -v obsidian` | Empty. |
| apt, snap, Flatpak | No Obsidian package. |
| Process list | No Obsidian process. No Syncthing process. |
| `~/.config/obsidian` | Absent. No vault registry. |
| `find` for a `.obsidian` directory under the home directory, `/mnt`, `/opt`, and `/srv` | None. `find` returned permission denied only for `Deployments/immich/postgres`, which was not searched and is not a vault. |
| `obsidian.json` filename hits | Game data files only. Not read as notes. |
| Environment variable names | No `OBSIDIAN`, `VAULT`, or `NOTE` name. |
| `.env.example` | No Obsidian, vault, or note key. |
| `docker ps -a` names and images | No Obsidian, Sync, or note-bridge container. |
| `ss` for ports 27123 and 27124 | No listener. |
| Phone, Sync account, Publish site | Not present on this host. Not assumed. |

No vault file was opened. No container was started. No plugin was installed.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `ab214d78be934f1d0cd36d2ae582526994f7e5fc` | PASS |
| `make test-fast` | same worktree after this table named that SHA | PASS |

Passing worktree run on `ab214d78be934f1d0cd36d2ae582526994f7e5fc`: doc paths OK; planning validation PASS (22 active packets, 12 parents, 197 completion records); blame-ignore revisions OK; shared boundaries OK; Finance UX F1 OK; 135 Python unittest tests OK; e2e discovery guard OK (projects listed, not executed); Node tests 21 pass / 0 fail. `git diff --check` reported no whitespace errors. The same command was re-run after this paragraph named that SHA. The worktree used the shared checkout's `.venv` and `node_modules` via symlinks. Those symlinks are gitignored and were not committed.

App Karma, Playwright, Python coverage, Ruff, and mypy were not required. The diff has no `apps/`, `packages/`, or `scripts/` file.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gate passes. Body is `Closes #418` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. No vault was reached.
- Remaining external prerequisites or approved scope decisions: the owner must name a vault and one authorized read path (HTTPS bridge, mounted read-only export, or browser import of a selected subset) and must confirm the Daily Notes folder, date format, and any exclusion property. Until then NOTE-02 cannot connect. The published `YYYY-MM-DD` default is not the owner's setting. #304, #134, and #277 stay open.
- Next actor: the owner, for the vault and the read path. Review of this discovery PR is separate and does not supply that vault.
