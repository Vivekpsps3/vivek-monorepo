# MERGE-02 — implementation evidence

- Leaf issue and parent(s): [#486](https://github.com/Vivekpsps3/vivek-monorepo/issues/486) MERGE-02; parents [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304), [#307](https://github.com/Vivekpsps3/vivek-monorepo/issues/307), [#310](https://github.com/Vivekpsps3/vivek-monorepo/issues/310). Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer for this leaf; `agent/merge-02`; `/tmp/vivek-merge-02`. The shared checkout was not edited. `/tmp/vivek-room-16-archive` and `agent/room-16-archive` were not touched. `queue.json`, `completed/registry.json`, and `roadmap.md` were not edited.
- Base main SHA, current tested SHA: implementation base `18edefa6bedfa149a515417db54ef0cdfdf69c3d` is the merge of #714. `make test-fast` passed on `ba057fb59602d1b4102b8b2afc541cddb9c1b516` before this sentence named that commit. The follow-up that names it was rechecked with the same command.
- Fresh-main/prerequisite/active-PR checks: MERGE-01, SCENE-10, PIX-02, ROOM-15, and ROOM-16 are on this base. After the worktree was created, origin/main moved to `96d3bcaf6561e3e6622af4e52f9ea1a8bfbb86a9` (PR #715), which only archives ROOM-16. That commit touches `queue.json`, `completed/registry.json`, and moves `issues/ROOM-16.md` into `completed/issues/`. This branch was not rebased. Claim comment: https://github.com/Vivekpsps3/vivek-monorepo/issues/486#issuecomment-7426506398

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| MERGE-02-A1 | Legacy `/town/world?day=2024-02-29&note=vault-secret-marker` lands on `/pixels/day?date=2024-02-29&from=year&year=2024` with a Town return and no secret. `week=2026-03-09` stays Monday `2026-03-09` in `America/Los_Angeles`. Sunday `2026-03-08` selects `2026-03-02`. `2026-01-01` selects Monday `2025-12-29`. `2024-02-25` selects `2024-02-19`. `2024-02-29` selects Monday `2024-02-26`. A valid day wins over a conflicting week. Invalid `2023-02-29` and `1900-02-29` do not fall through to a valid week. Empty, duplicate, and unsafe values land on `/pixels/day`. The destination is never `/town/world`. | PASS | `date-visit.spec.ts` `legacy world dates`; `legacy-world.guard.spec.ts`; `legacy-world-redirect.spec.ts` |
| MERGE-02-A2 | An in-app visit from Living `?object=living-frame&date=2024-03-10` stores that canonical room as `next`. Back returns to that room and day. A direct visit with an explicit living `next` does the same, and the gallery section shows `data-gallery-day=2024-03-10`. With no safe previous room, the return is `/town?visit=DATE&from=year&year=YEAR`. Reload, Back, and Forward keep the Pixels day and the Town visit. | PASS | Guard history return; `legacy-world-redirect.spec.ts` `returns to the original room and day` and the four viewport return journeys |
| MERGE-02-LIFE | A held `/api/pixels/day` response stays off the page until return. The return link is visible while the read is pending. After return, releasing a body whose fact title is `vault-secret-marker` does not paint that title. A late day response after the return click does not change the room. A failed read keeps the URL date and the return link. | PASS | `day-page.component.spec.ts` `returns to the original room even when the day is invalid or the read fails` and `ignores a day response that arrives after the legacy return`; `legacy-world-redirect.spec.ts` `a late day response does not change the page after return` |
| MERGE-02-VIEW | 390×844 touch and 1280×800 keyboard, light and night, `reducedMotion: reduce`, timezone `America/Los_Angeles`. The return control is at least 44px, keyboard focus shows an outline, and axe on `app-pixels-day` has no serious or critical violations. Touch uses tap. Keyboard uses Enter. Scene `from=year` and `from=life` stay on World. Life copy remains `Back to this life week in Pixels`. | PASS | `legacy-world-redirect.spec.ts`, 9 passed, inside Town Playwright 392 |
| PLACE-03-DATE | UTC Monday matches World paging, including leap day, Sunday, year boundary, and the 2026-03-09 DST Monday. The function does not read the clock or the local timezone. `2000-02-29` is valid and its Monday is `2000-02-28`. | PASS | `date-visit.spec.ts` `uses the UTC Monday of World paging across leap, Sunday, year, and DST boundaries` |

`legacyWorldGuard` runs on the World route with `runGuardsAndResolvers: 'paramsOrQueryParamsChange'`. A single exact `from=year` or `from=life` stays on World, including an invalid day, so Scene visits keep their camera. Any other `day` or `week` redirects before World loads. The guard does not force `replaceUrl`. An in-app visit pushes Pixels and leaves the room in history. A browser load of the legacy URL replaces that entry. History state is stored only when the canonical previous path equals the destination `next`.

`legacyWorldDestination` is clock-free. A valid civil day wins and ignores `week`. An invalid, empty, or duplicate day does not use `week`. A week-only valid date uses `isoMondayDate`, which copies World `isoMonday` with `Date.UTC` so `America/Los_Angeles` does not shift the day. Return links use `returnPath` and `isReturnTarget`. `next` may be rewritten to its canonical public path, which strips private fields such as `note`. Nested `/pixels/day` and `/town/world` targets are rejected. `/pixels/day` still accepts one safe non-date token so the page can say it is not a date. The day-page return link is outside the loaded detail, so it shows before data arrives and on an invalid date. Labels are Living, Study, Bedroom, Courtyard, Terminal, `Back to this life week`, Pixels, Town, or Back.

When the visit is not a stay, the World camera writes `visit` as the selected civil date and stops writing `day` and `week`, so a reload does not re-enter the redirect. A stay still writes `week` and `day` and does not overwrite `visit`. The standalone World renderer, controller, and routes stay. That deletion is MERGE-03.

No layout room and no migration were added. The Library study and the Home and Terminal galleries were not recreated. The gallery assertion reads `[data-memory-gallery]`, the inner section that carries `data-gallery-day`. Private wall references stay in the existing Finance vault binding. Browser journeys use the synthetic `pixels-facts` seed. No live Immich server was invented. This leaf did not write the vault at `/home/vivek/Deployments/obsidian-vault`. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. Off-host backup is out of scope.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Legacy `day=` and `week=` opened the World camera | Bookmarks, Town date visit, World e2e renderer entries | `legacyWorldGuard` redirects day and week. Scene `from=year` and `from=life` stay. World still owns the renderer | Redirect added. Renderer, controller, and `/town/world` route retained | `town-date-visit.spec.ts` was not edited and still lands on World with `from=year`. `world.spec.ts` renderer entries now use `visit=` of the selected civil date |
| Return allowlists omitted Town `visit` and a Pixels day token | ROOM-16 `returnPath` | `packages/ui/src/return-context.ts` | Extended. `/town` keeps `visit`, `from`, `year`, and `span`. `/pixels/day` keeps one safe date token and a canonical `next` | `return-context.spec.ts` |

- Candidate class and protected counterexamples: entry redirect for legacy day and week links. The World renderer, World route, Library study, and Home and Terminal galleries stay. Scene visits stay on World.
- Comparison base SHA and full replacement closure (including new files): `18edefa6bedfa149a515417db54ef0cdfdf69c3d`. New production file: `apps/web/src/app/platform/legacy-world.guard.ts` (22).
- Production added/deleted/moved; comments/blank-only churn separately: production +259/−21, net +238. That includes the new guard. Guidance is `apps/web/src/app/world/AGENTS.md` +6/−7 (300 words) and `apps/web/src/app/pixels/AGENTS.md` +2/−2 (298 words). `roadmap.md` was not edited. Blank-only lines are not split out.
- Independent equivalent implementations before/after: one World paging Monday and one return allowlist, before and after. `isoMondayDate` duplicates the UTC arithmetic so the platform redirect does not import World. Specs compare the two. No second note store or photo connector was added.
- State/cache owners and public entry points before/after: return state stays in `ReturnContext`. The day page still owns the day read. World still owns the camera query. Direct `/town/world` without `day` or `week` still mounts World.
- Remaining old symbol/path search, including config and discovery: `/town/world` remains mounted in `apps/web/route-examples.json`. `legacy-world-redirect` is on the Town Playwright allowlist. Private layout, Town, and date-visit links to World stay.
- Follow-up change: which production files and independent policy owners now need editing: MERGE-03 removes the standalone World renderer, controller, and routes after this redirect. The queue move waits for the orchestrator.
- Tests/docs/generated changes separately: `date-visit.spec.ts` +139, `day-page.component.spec.ts` +56/−1, `return-context.spec.ts` +17/−1, `legacy-world.guard.spec.ts` 100, `legacy-world-redirect.spec.ts` 177, `world.spec.ts` +21/−21, discovery allowlist +1/−1. No generated bundle is committed. Screenshots stayed under `test-results/` and were not committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: +238. The positive delta is the redirect, the canonical return, and the day-page control. It is not a simplification claim. Coverage floors and the initial bundle budget were not lowered. The production web build warned at 782.25 kB against the existing 650 kB budget. Release `109b12a220c9d82682dbe756c6856a0d4772f4dcf7a0cacfcc52cd856c26799a`. Web Karma measured statements 78.21% (15829/20238), branches 66.24% (7204/10875), functions 81.8% (3359/4106), lines 83.66% (13846/16549).
- No behavior/data/meaningful assertion silently removed: confirmed. Scene year and life visits still open World. The World renderer tests still run through `visit=`. The leap-day trip assertion `Leap harbor` and query date `2024-03-01` stay. #304, #307, #310, #134, and #277 stay open.

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | `ba057fb59602d1b4102b8b2afc541cddb9c1b516` | PASS. 135 unittest tests, doc paths, shared boundaries, e2e discovery. Town files=33. PATH used `/tmp/vivek-merge-02/.venv/bin` |
| `make lint-web` | same product tree | PASS |
| `make typecheck-web` | same product tree | PASS |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same product tree | PASS. 892 SUCCESS |
| `npx ng build web --configuration production` and `node scripts/write-release-manifest.mjs` | same product tree | PASS. Initial total 782.25 kB. Budget was not raised. Release `109b12a220c9d82682dbe756c6856a0d4772f4dcf7a0cacfcc52cd856c26799a` |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | same product tree | PASS. 392 passed (3.8m), including 9 legacy redirect tests |
| `npx playwright test --project=suite` | same product tree | PASS. 118 passed (1.2m) |
| `make test-fast` | follow-up that names `ba057fb59602d1b4102b8b2afc541cddb9c1b516` | PASS. Same 135 unittest tests after this sentence |

`python3 planning/implementation/plan.py launch MERGE-02` names the docs and web_front commands. Server production files were not changed, so the server coverage gate was not required. `make build-frontends` passed earlier on this product tree. The last web production rebuild after the redirect tests wrote the same release id. The owner vault was not opened for a write.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed. Karma and Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #486` only.
- Roadmap #134 append-only status-note URL: after merge.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed. Photo and note links stay on their existing synthetic fixtures. Host Immich stays stopped. Obsidian is not installed.
- Remaining external prerequisites or approved scope decisions: the queue archive is a later orchestrator change. #304, #307, #310, #134, and #277 stay open. MERGE-03 still owns World renderer removal. Off-host backup stays out of scope.
- Next actor: review of this pull request.
