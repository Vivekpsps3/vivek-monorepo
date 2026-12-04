# ROOM-16 — implementation evidence

- Leaf issue and parent(s): [#470](https://github.com/Vivekpsps3/vivek-monorepo/issues/470) ROOM-16; parent [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer for this leaf; `agent/room-16`; `/tmp/vivek-room-16`. The shared checkout was not edited. `/tmp/vivek-room-15-archive` and `agent/room-15-archive` were not touched. `queue.json`, `completed/registry.json`, and `roadmap.md` were not edited.
- Base main SHA, current tested SHA: implementation base `a4c315a87ace07c8c0c6336e1b522fbcb573c149` is the merge of #712. `make test-fast` passed on `e1a77c717dcf3a3df4387814ac053795c4404e0c` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: SCENE-03, PHOTO-04, NOTE-04, HOME-06, and ROOM-15 are on this base. After the worktree was created, origin/main moved to `ae76377efd5ff70ac91ffe31ae38d09401c59d26` (PR #713), which only archives ROOM-15. That commit touches `queue.json`, `completed/registry.json`, and `completed/issues/ROOM-15.md`. This branch was not rebased. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/470#issuecomment-7424332688

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| ROOM-16-A1 | Trip 4, Paper coast, Harbor, days `2024-03-10` and `2024-03-11`. Ten dated notes and two photo pages. The first paint shows photo `asset-a` at 08:15 and notes through cedar-08, hides `asset-c` and cedar-09, and does not send a photo cursor. Show more photos requests `page-2` and links `https://photos.synthetic.test/photos/asset-c`. Show more notes reveals cedar-09 and cedar-10 without another day query. | PASS | `memory-gallery.component.spec.ts` `pages photos and notes without prefetching and keeps exact links`; `home-frames.spec.ts` `pages a trip day and clears private frames without deleting the layout` |
| ROOM-16-A2 | Disconnect photos leaves `Photos are not connected.`, a neutral photo frame, and `Cedar note 01`. Disconnect notes leaves `Notes are not connected.`, a neutral note frame, and zero note deletes. Lock leaves `Finance is locked. Frames stay neutral.` on both regions, drops titles from `localStorage`, and keeps `Sample coastal print` on `app-frame-binding`. `frame_bindings` stays `[]`. Living layout PUTs stay empty and `living-frame` remains. | PASS | Same browser journey. Layout GET still contains `living-frame`. |
| ROOM-16-LIFE | A late photo or note response for the previous day does not apply after the day changes. An owner change drops the held response. A failed same-day retry keeps the URL date and the frames already shown. A failed next photo page keeps page 1 and the cursor. A failed trip reload keeps the days already loaded. Photo disconnect clears only photos. Note invalidation clears only notes. Lock clears both. | PASS | `memory-gallery.component.spec.ts` held day, owner change, failed retry, failed next page, failed trip reload, and lock |
| ROOM-16-VIEW | 390×844 touch and 1280×800 keyboard, light and night, `reducedMotion: reduce`. Day buttons and the Immich link are at least 44px. Axe on `app-memory-gallery` reports no violations. `animationName` is `none` or empty. `scrollWidth` stays within the viewport. Opening the terminal photo keeps `room=gallery` and the selected day. Home room and object links keep `date=2024-03-10`. The first HOME-06 bind/lock journey still passes with the gallery present and no date. | PASS | `home-frames.spec.ts` at all four viewports, 8 passed. Screenshots stayed under `test-results/` and were not committed. Town Playwright 383 and harbor rooms 5 also passed with the gallery mounted. |

The gallery is `app-memory-gallery`, mounted once from the signed-in private layout when the URL is `/town/home/{living,study,bedroom,courtyard}` or `/travel/terminal?room=gallery`. Ferry and exterior are not gallery rooms. No layout room and no migration were added. The gallery does not write `frame_bindings` and does not PUT `/api/town/layouts/`. Private wall references stay in the existing Finance vault binding. Photo reads use `PhotoConnectionService.readDay` and `immichPhotoUrl`. Note reads use `NoteConnectionService.openDay` and `obsidianNoteUrl`. Notes page at 8 from that one response. A truncated day says `Not every note was loaded.` and does not create a file. Photo pages follow the server cursor and are not prefetched.

`immichPhotoUrl` moved from `apps/web/src/app/pixels/photo-open.ts` to `apps/web/src/app/platform/photo-open.ts` so Home and Terminal can use the same function without a town-to-pixels import. The day page imports that platform function. The URL rules are unchanged: `{https origin}/photos/{id}`, no key and no `size=original`. Note links stay `obsidian://open?vault=&file=` with no `path=` and no `obsidian://new`. `remember()` stores the room path and the selected day through `ReturnContext.saveView`. Return allowlists keep `date` on the four home rooms and `room=map|gallery` on `/travel/terminal`. Existing key order is unchanged. The workshop link does not carry the date.

Date membership for `/home/vivek/Deployments/obsidian-vault` is the owner's instruction to use that folder, plus the published `YYYY-MM-DD` Daily Notes default. It is not an observed Obsidian setting. Obsidian is not installed. For this folder only, a note is dated by `Daily Notes/YYYY-MM-DD.md` or an explicit `date: YYYY-MM-DD` property. File modification time is not a date. A date-like filename elsewhere stays undated. This leaf did not write, rename, or delete anything in that directory. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. Host Immich is stopped. No live Immich server was invented. Browser journeys use the synthetic photo origin `https://photos.synthetic.test` and the synthetic note vault. The API key is not placed in the photo URL. Off-host backup is out of scope. Library study from ROOM-15 was not rebuilt.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| No Home or Terminal dated gallery existed. | Wall `app-frame-binding`, Pixels day photos and day notes, Terminal souvenir gallery | Those three plus `app-memory-gallery` for a selected day | Added the gallery. Souvenir headings and the wall binding stay. | `home-frames.spec.ts` still binds, locks, and leaves a deleted source empty. Harbor still finds `Souvenir gallery`. |
| `immichPhotoUrl` in `pixels/photo-open.ts` | `app-day-photos` | `platform/photo-open.ts` | Moved. Day page and memory gallery both call it. | `photo-open.spec.ts` moved with the function. Shared-boundary check passed. |

- Candidate class and protected counterexamples: presentation beside the signed-in outlet. Photo assets, note files, and frame bindings stay on their existing owners. The souvenir gallery and the wall frame were not copied.
- Comparison base SHA and full replacement closure (including new files): `a4c315a87ace07c8c0c6336e1b522fbcb573c149`. New production files: `memory-gallery.ts` (83), `memory-gallery.component.ts` (585), `.html` (85), `.css` (96). `photo-open.ts` moved with no line change.
- Production added/deleted/moved; comments/blank-only churn separately: production +875/−9, net +866. Guidance is `apps/web/AGENTS.md` +1/−1 (300 words) and `apps/web/src/app/town/AGENTS.md` +5/−4 (298 words). `roadmap.md` was not edited. Blank-only lines are not split out.
- Independent equivalent implementations before/after: one Immich connector, one note vault reader, and one `frame_bindings` crypto owner, before and after. The gallery reads those projections and does not add a protocol or a plaintext secret store.
- State/cache owners and public entry points before/after: thumbnails and excerpts stay in the gallery until date change, disconnect, lock, owner change, or destroy. `readDay` and `openDay` are unchanged. Layout GET/PUT stays on the home room.
- Remaining old symbol/path search, including config and discovery: `pixels/photo-open.ts` is gone. `/town/home/living` and `/travel/terminal` keep their existing routes. `app-frame-binding` still owns the wall.
- Follow-up change: which production files and independent policy owners now need editing: none for this leaf. The queue move waits for the orchestrator.
- Tests/docs/generated changes separately: `memory-gallery.spec.ts` 47, `memory-gallery.component.spec.ts` 351, `return-context.spec.ts` +9, `home-frames.spec.ts` +231, `photo-open.spec.ts` moved. No generated bundle is committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: +866. The positive delta is the day selector and the bounded frames. It is not a simplification claim. Coverage floors and the initial bundle budget were not lowered. The production build warned at 776.05 kB against the existing 650 kB budget. Release `60ae9781ec394e60d26990b60215073a3332aa76103ceea239d593503ceee694`. Web Karma measured statements 78.15% (15724/20119), branches 66.19% (7128/10768), functions 81.79% (3347/4092), lines 83.63% (13758/16451).
- No behavior/data/meaningful assertion silently removed: confirmed. The HOME-06 bind, lock, and deleted-source journey stays. Harbor postcard names stay distinct from `Show memory day`. #304, #134, and #277 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `e1a77c717dcf3a3df4387814ac053795c4404e0c` | PASS. 135 unittest tests, doc paths, shared boundaries, e2e discovery. PATH used `/tmp/vivek-room-16/.venv/bin` |
| `make lint-web` | same worktree | PASS |
| `make typecheck-web` | same worktree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same worktree | PASS. 884 SUCCESS |
| `make build-frontends` | same worktree | PASS. Initial total 776.05 kB. Budget was not raised. Release `60ae9781ec394e60d26990b60215073a3332aa76103ceea239d593503ceee694` |
| `npx playwright test tests/e2e/home-frames.spec.ts --project=suite` | same worktree | PASS. 8 passed |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same worktree | PASS. 383 passed |
| `npx playwright test --project=suite` | same worktree | PASS. 118 passed |
| `npx playwright test --project=travel apps/travel/e2e/harbor-rooms.spec.js` | same worktree | PASS. 5 passed |
| `make test-fast` | follow-up that names `e1a77c717dcf3a3df4387814ac053795c4404e0c` | PASS. Same 135 unittest tests after this sentence |

`python3 planning/implementation/plan.py launch ROOM-16` names the docs and web_front commands. Server production files were not changed, so the server coverage gate was not required. The owner-vault pytest was not run. Browser proof stays on the synthetic vault. The real vault directory was not opened for a write.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #470` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. Photo links are synthetic HTTPS URLs. Note links are local `obsidian://open` URIs. Obsidian itself is still not installed. Host Immich stays stopped.
- Remaining external prerequisites or approved scope decisions: the queue archive is a later orchestrator change. #304, #134, and #277 stay open. Off-host backup stays out of scope.
- Next actor: review of this pull request.
