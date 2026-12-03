# PHOTO-01 — implementation evidence

- Leaf issue and parent(s): [#415](https://github.com/Vivekpsps3/vivek-monorepo/issues/415) PHOTO-01; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer; `agent/photo-01`; `/tmp/vivek-photo-01`. The shared checkout was not edited.
- Base main SHA, current tested SHA: base `e1385af62fa5178ebc4b6f1c50dbfc3935d44346`. `make test-fast` passed on `0d44eb087aebf70b18cac9da50d62ae7a65cf58a` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: `git fetch origin main` on 2026-12-03 returned `e1385af62fa5178ebc4b6f1c50dbfc3935d44346`. Packet dependencies: none. #415 was open with no comments before the claim. Open pull requests at claim: #686 only (`agent/fixup-669`), which does not edit this packet or `connections.md`. No competing PHOTO-01 claim.

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| PHOTO-01-A1 | Synthetic fixtures `hidden-motion-1`, `archive-1`, `partner-1`, `locked-1`, `trash-1`, `timeline-1`, and `missing-date-1` each have an explicit disposition. `hidden` is the v3.3.5 Live/Motion video part. Archive and partner are opt-in. Locked and trash are never included. The day is `fileCreatedAt` plus `localOffsetHours`, not the browser zone. | PASS as a labeled contract. Not a live Immich response. | [Immich section](../../product-revamp/connections.md) visibility table and civil-date rules. Source tag `v3.3.5`, read 2026-12-03, not executed against the stopped server. |
| PHOTO-01-A2 | No API key in this repo or in the host Immich env. `immich_server` is exited. Port 2283 did not connect. Postgres was not queried. The missing server and key stay an owner prerequisite. | PASS | Contract "Observed deployment" and the commands below. No asset request was sent. |

Fixture: the seven named rows in the contract. They were not loaded from the photo library. No screenshot, because this leaf does not change an app screen.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Undifferentiated Immich proposal in `connections.md` (search-or-timeline left open, no visibility row, no transport rule) | Planning readers and PHOTO-02/03/04 packets. No app caller. | The same connections section, now split into observed facts and a v3.3.5 contract. | Replaced in place. No production path removed. | `git diff --name-only` has no `apps/`, `packages/`, or `scripts/` file. |

- Candidate class and protected counterexamples: stale planning text. No Immich client, route, or migration existed on the base, so none was deleted. Finance, Media, Travel, and Town behavior stay.
- Comparison base SHA and full replacement closure (including new files): `e1385af62fa5178ebc4b6f1c50dbfc3935d44346`. Closure is `planning/product-revamp/connections.md` and this evidence file.
- Production added/deleted/moved; comments/blank-only churn separately: production 0 / 0 / 0.
- Independent equivalent implementations before/after: 0 / 0. No second photo store.
- State/cache owners and public entry points before/after: unchanged. No new route or credential store.
- Remaining old symbol/path search, including config and discovery: `rg -n -i immich apps packages scripts` on this base finds only Pixels link filters that ignore thumbnail URLs. No connector was added.
- Follow-up change: which production files and independent policy owners now need editing: none in this PR. PHOTO-02 may add a vault-backed server adapter. It must use this contract and must not add a browser-held key.
- Tests/docs/generated changes separately: planning docs only. No generated bundle.
- Net production delta and specific reviewed safety/compatibility exception if positive: production delta 0. No safety exception.
- No behavior/data/meaningful assertion silently removed: confirmed. PHOTO-02, PHOTO-03, and PHOTO-04 packets were not edited. The old proposal's open date and visibility questions are now the contract, not dropped requirements.

## What was inspected

2026-12-03, without printing secrets.

| Check | Result |
| --- | --- |
| Repo search for `immich` | Planning text and Pixels URL filters only. No URL, key, or env example. |
| Process environment | No Immich variable. |
| Host env file key names | `UPLOAD_LOCATION`, `DB_DATA_LOCATION`, `IMMICH_VERSION=release`, database user, password, and database name. No API key. `TZ` commented. Values of the database settings were not recorded. |
| `docker inspect` image label | `org.opencontainers.image.version=v3.3.5` |
| `docker inspect` container state | `Status=exited`, `ExitCode=255`, `FinishedAt=2026-10-31T15:59:38.15030641Z`, mount error for `/mnt/2tb_hdd/data` |
| `curl --max-time 2` to `http://127.0.0.1:2283/api/server/ping` and `/api/server/version` | Connection failed. Not an HTTP status. |
| `ss` for port 2283 | No listener. |
| Tag `v3.3.5` source | Timeline, search, permission, and asset-response files cited in the contract. |

The server was not started. The database was not queried. No photo file was opened.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `0d44eb087aebf70b18cac9da50d62ae7a65cf58a` | PASS |
| `make test-fast` | same worktree after this table named that SHA | PASS |

Passing worktree run on `0d44eb087aebf70b18cac9da50d62ae7a65cf58a`: doc paths OK; planning validation PASS (26 active packets, 12 parents, 193 completion records); blame-ignore revisions OK; shared boundaries OK; Finance UX F1 OK; 135 Python unittest tests OK; e2e discovery guard OK (projects listed, not executed); Node tests 21 pass / 0 fail. `git diff --check` reported no whitespace errors. The same command was re-run after this paragraph named that SHA. The worktree used the shared checkout's `.venv` and `node_modules` via symlinks. Those symlinks are gitignored and were not committed. Main gained #686 after the claim base; those Town files are not in this diff.

App Karma, Playwright, Python coverage, Ruff, and mypy were not required. The diff has no `apps/`, `packages/`, or `scripts/` file.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gate passes. Body is `Closes #415` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. The Immich API was not reached. The image label is not a running server.
- Remaining external prerequisites or approved scope decisions: the owner must restore `immich_server` and create a read-only key with `asset.read`, `asset.view`, and `user.read`. Until then PHOTO-02 cannot connect. #304, #134, and #277 stay open.
- Next actor: the owner, for the server and the key. Review of this discovery PR is separate and does not supply that key.
