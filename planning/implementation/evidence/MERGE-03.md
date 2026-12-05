# MERGE-03 — implementation evidence

- Leaf issue and parent(s): [#487](https://github.com/Vivekpsps3/vivek-monorepo/issues/487) MERGE-03. Parents [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304), [#310](https://github.com/Vivekpsps3/vivek-monorepo/issues/310), and [#318](https://github.com/Vivekpsps3/vivek-monorepo/issues/318) stay open. Roadmap [#134](https://github.com/Vivekpsps3/vivek-monorepo/issues/134) stays open. #277 was not edited.
- Agent/context, branch/worktree: sole implementer for this leaf; `agent/merge-03`; `/tmp/vivek-merge-03`. The shared checkout was not edited. `/tmp/vivek-merge-02-archive` and `agent/merge-02-archive` were not touched. `queue.json`, `completed/registry.json`, and `roadmap.md` were not edited.
- Base main SHA, current tested SHA: implementation base `b62dad5c95249aa417b66a1c565206888cf8ff61` is the merge of #716. Product gates ran on the tree committed as `f40ecb029ef24e53a83b7cbbdbb61d46fb396f28`. This sentence names that commit. `make test-fast` was rerun after it.
- Fresh-main/prerequisite/active-PR checks: the worktree was created from `origin/main` at the MERGE-02 merge. SCENE-02, SCENE-09, and ROOM-15 are already on that main. This branch was not rebased.

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| MERGE-03-A1 | Old `/town/world` bookmarks land on the new owners. A valid day or week opens `/pixels/day` with Town return context. `week=2024-02-25` selects Monday `2024-02-19`. Leap week `2024-02-29` selects `2024-02-26`. `2026-01-01` selects `2025-12-29`. DST Monday `2026-03-09` stays `2026-03-09`. Sunday `2026-03-08` selects `2026-03-02`. A valid day wins over week. Invalid days do not fall through. `from=year` and `from=life` open the same Pixels day; life keeps `from=life` and `span`. `visit=2026-10-12` opens that day. A bare `/town/world` opens `/town`. No journey mounts `app-world`. The in-app date visit links straight to `/pixels/day` and returns to Town. Concept bookmarks for `visit=2026-08-15` show the synthetic concept on the Pixels day and link to `/town/library/study/{id}`. Archive and delete leave that heading absent. Study edit, undo, redate, and reload keep the same concept id. | PASS | `legacy-world-redirect.spec.ts`; `town-date-visit.spec.ts`; `world.spec.ts` Library study and annotation tests; `date-visit.spec.ts`; `legacy-world.guard.spec.ts` |
| MERGE-03-A2 | Deleted, moved, and retained paths are listed below. Moved paths: none. Added path: this evidence file. Golden `inputKey` vectors, Monday date vectors, and the concept list journeys stay. Chunk-hash, height, and generator digest cases left with `generateChunk` after that generator had no caller. | PASS | Path ledger in Deletion and compatibility. `golden.spec.ts` inside the 810 Karma run |
| MERGE-03-LIFE | A held `/api/pixels/day` body does not paint after return. The study still drops a losing notebook read and keeps the concept. The World route never mounts a page that could apply a late renderer response. Route leave, session change, and lock still dispose study requests. | PASS | `legacy-world-redirect.spec.ts` `a late day response does not change the page after return`; `world.spec.ts` `keeps the concept when the notebook cannot read notes` |
| MERGE-03-VIEW | 390×844 touch and 1280×800 keyboard, light and night, `reducedMotion: reduce`, timezone `America/Los_Angeles`. Return and study controls stay at least 44px. Axe on the day return and the study reports no serious or critical violations. Town no longer offers a World navigation link or an Explore the world control. The Keepsake shelf link remains. | PASS | Legacy redirect and date-visit viewports; `world.spec.ts` study surface, 1280 light, and 390 night; `town.spec.ts` six districts |
| PLACE-06-ENGINE | `normalizeWeek` still has Town callers (`biomeFor` and `ARTIFACT` in `keepsake-view.ts`). Golden input keys for G1–G4 at seeds `984759769` and `984752576` stay. Biome and lit bands are asserted on `normalizeWeek().days`. `generateChunk`, `mulberry32`, `worldSeed`, and `seed32` have no caller under `apps`, `packages`, or `scripts` and are deleted. Engine purity stays at zero findings. | PASS | `golden.spec.ts`; `keepsake-view.spec.ts`; `scripts/engine-purity.test.mjs`; `make lint-web` eslint-world-engine 0 |

`legacyWorldGuard` still runs on `/town/world` with `runGuardsAndResolvers: 'paramsOrQueryParamsChange'`. It always returns `RedirectCommand` and never mounts a component. The route keeps an empty child so Angular still accepts the parent guard. History state is stored only when the canonical previous path equals the destination `next`.

`legacyWorldDestination` never returns `/town/world`. Day or week is handled first. A single `from=year` or `from=life` uses the scene day URL. Life keeps a valid ISO span. Any other day or week uses the year Pixels day. A visit ISO follows the same split. A legacy token still opens `/pixels/day` so the page can name it. Anything else, including a note-only bookmark, opens `/town`. Duplicate `from` values do not count as a scene stay.

The date-visit action is a link to `/pixels/day` through `historyDayQuery`. Year carries `from=year`, `year`, and a Town `next`. Life carries `from=life`, `span`, and the day year when it matches. `packages/ui/src/return-context.ts` was not modified. `/town/world` stays rejected as a nested return target.

No migration was edited. The server World models, concept API, and `GET /api/world` stay. The client `getWorld` helper left with the controller. `getTown` and the concept methods stay. No live Immich connection was added. Browser journeys use the synthetic `pixels-facts` and `town` seeds. The vault at `/home/vivek/Deployments/obsidian-vault` was not written. `Excluded/secret.md` and `.obsidian/app.json` were not excerpted. Off-host backup is out of scope.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Standalone World page `apps/web/src/app/world/ui/world.component.ts`, `.html`, `.css`, `.spec.ts` | `/town/world` route, private-layout World link, Town explore link, date-visit World query | Library study, Pixels day, `legacyWorldGuard` | Removed. No move | `app-world` count 0 in the bookmark specs. Nav link count 0 in `town.spec.ts` |
| `WorldController` `apps/web/src/app/world/data/world-controller.ts` and spec, `data/index.ts` | World page only. `getWorld` was the controller plus its abort spec | Concept methods on `world-api.ts`. Server `GET /api/world` stays unused by this client | Removed | `rg` has no `getWorld(` under `apps`, `packages`, or `scripts`. Abort spec now calls `listConcepts` |
| Renderer, atlas, camera, fog, chests, reading, cache, paging, invalidation, engine-week, `town-layout.ts` | World page and controller | None. Date Monday arithmetic already lived in `isoMondayDate` | Removed | No import of `world/logic` or `world/render` remains |
| `generate.ts`, `mulberry32.ts`, `seed.ts`, and `seed32` | Chunk renderer only, after the page was gone | `normalizeWeek`, `inputKey`, `fnv1a64`, `biomeFor`, `ARTIFACT` | Removed after the caller search. Golden input keys and biome/lit bands retained in the existing golden files | `golden.spec.ts`. Purity gate |
| Presentation fields on `world.types.ts` and the matching `WORLD_COPY` keys | World page copy | Concept record, draft, field errors, and concept-sheet copy | Presentation keys removed. Concept types retained | Study specs and `world-api.spec.ts` |
| World route component | `routes.ts` `loadComponent` of `WorldComponent` | Guard-only route with an empty child | Route path retained. Component binding removed | Guard spec and Playwright redirects |

- Candidate class and protected counterexamples: standalone presentation and the generator closure that only that presentation called. Protected: source normalization, concept API, Library study, study notebook, concept sheet, Pixels day, return allowlist, server World schema and migrations, Town keepsake biome and artifact mapping.
- Comparison base SHA and full replacement closure (including new files): `b62dad5c95249aa417b66a1c565206888cf8ff61`. No production file was added. This evidence file is the only added path.
- Production added/deleted/moved; comments/blank-only churn separately: production +88/−3753, net −3665, across the files in the table plus `date-visit.ts`, `legacy-world.guard.ts`, `routes.ts`, the Town and private-layout links, `world-api.ts`, `fnv1a64.ts`, `engine/index.ts`, `engine/types.ts`, and `scripts/check-shared-boundaries.py` (seven reviewed edges for the deleted files). Docs +23/−42 (`FEATURES.md`, `apps/web/src/app/world/AGENTS.md`, `planning/technical-debt/2026-11-09-assessment.md`). Blank-only lines are not split out.
- Independent equivalent implementations before/after: one concept store, one return allowlist, and one week normalizer, before and after. The chunk generator is gone rather than copied. `isoMondayDate` was already the redirect Monday and stays.
- State/cache owners and public entry points before/after: `/town/world` is only a redirect. Concepts stay on `/api/world/concepts` and `/town/library/study`. The Pixels day owns the day read and the dated annotation. Town keepsakes still read `biomeFor` and `ARTIFACT`. Return state stays in `ReturnContext`.
- Remaining old symbol/path search, including config and discovery: `generateChunk`, `mulberry32`, `worldSeed`, `seed32`, `WorldComponent`, and `getWorld(` have no matches under `apps`, `packages`, or `scripts`. Historical planning notes still name the old page and were not rewritten. `legacy-world-redirect`, `world`, `town-date-visit`, and `town` stay on the Town Playwright allowlist. No spec was added or renamed, so discovery was not edited.
- Follow-up change: which production files and independent policy owners now need editing: the queue archive is the orchestrator's later change. A concept change edits the Library study. A bookmark change edits `legacy-world.guard.ts` and `date-visit.ts`. Do not put the renderer or the chunk generator back.
- Tests/docs/generated changes separately: tests +174/−1994. Deleted specs are the controller, renderer, atlas, logic, generate, mulberry, seed, and World page specs. `date-visit.spec.ts`, `legacy-world.guard.spec.ts`, `world-api.spec.ts`, `golden.spec.ts`, `golden.fixtures.ts`, and the four e2e files were edited in place. No generated bundle is committed. Screenshots stayed under `test-results/` and were not committed.
- Net production delta and specific reviewed safety/compatibility exception if positive: −3665. The budget was not raised. The production web build warned at 783.09 kB against the existing 650 kB budget. Release `073fdc40455dd757f2a6583690fdeaa38333d6e04b6bde78bef3e1b1b57d626b`. Web Karma measured statements 78.49% (13724/17484), branches 67.01% (6378/9517), functions 81.03% (2999/3701), lines 84.01% (11955/14229).
- No behavior/data/meaningful assertion silently removed: confirmed for owners that still have callers. Concept identity, archive, redate, Monday selection, return context, and `normalizeWeek` input keys still have assertions. Generator-only chunk hashes, heights, and the 500-case digest left with the generator.

### Deleted paths

- `apps/web/src/app/world/ui/world.component.ts`
- `apps/web/src/app/world/ui/world.component.html`
- `apps/web/src/app/world/ui/world.component.css`
- `apps/web/src/app/world/ui/world.component.spec.ts`
- `apps/web/src/app/world/data/world-controller.ts`
- `apps/web/src/app/world/data/world-controller.spec.ts`
- `apps/web/src/app/world/data/index.ts`
- `apps/web/src/app/world/render/renderer.ts`
- `apps/web/src/app/world/render/renderer.spec.ts`
- `apps/web/src/app/world/render/atlas.ts`
- `apps/web/src/app/world/render/atlas.spec.ts`
- `apps/web/src/app/world/logic/cache.ts`
- `apps/web/src/app/world/logic/cache.spec.ts`
- `apps/web/src/app/world/logic/camera.ts`
- `apps/web/src/app/world/logic/camera.spec.ts`
- `apps/web/src/app/world/logic/chests.ts`
- `apps/web/src/app/world/logic/chests.spec.ts`
- `apps/web/src/app/world/logic/engine-week.ts`
- `apps/web/src/app/world/logic/engine-week.spec.ts`
- `apps/web/src/app/world/logic/fog.ts`
- `apps/web/src/app/world/logic/fog.spec.ts`
- `apps/web/src/app/world/logic/index.ts`
- `apps/web/src/app/world/logic/index.spec.ts`
- `apps/web/src/app/world/logic/invalidation.ts`
- `apps/web/src/app/world/logic/invalidation.spec.ts`
- `apps/web/src/app/world/logic/paging.ts`
- `apps/web/src/app/world/logic/paging.spec.ts`
- `apps/web/src/app/world/logic/reading.ts`
- `apps/web/src/app/world/logic/reading.spec.ts`
- `apps/web/src/app/world/town-layout.ts`
- `apps/web/src/app/world/engine/generate.ts`
- `apps/web/src/app/world/engine/generate.spec.ts`
- `apps/web/src/app/world/engine/mulberry32.ts`
- `apps/web/src/app/world/engine/mulberry32.spec.ts`
- `apps/web/src/app/world/engine/seed.ts`
- `apps/web/src/app/world/engine/seed.spec.ts`

### Moved paths

None.

### Added paths

- `planning/implementation/evidence/MERGE-03.md`

### Retained paths

- `apps/web/src/app/world/data/world-api.ts` and `world-api.spec.ts` (`getTown` and concept methods)
- `apps/web/src/app/world/engine/normalize.ts`, `normalize.spec.ts`, `canonical.ts`, `canonical.spec.ts`, `constants.ts`, `constants.spec.ts`, `fnv1a64.ts`, `fnv1a64.spec.ts`, `types.ts`, `index.ts`
- `apps/web/src/app/world/engine/golden.spec.ts` and `engine/testing/golden.fixtures.ts` (input keys and biome/lit bands)
- `apps/web/src/app/world/ui/library-study.component.ts` and its template, style, and spec
- `apps/web/src/app/world/ui/concept-sheet.component.ts` and its template, style, and spec
- `apps/web/src/app/world/ui/study-notebook.component.ts` and its template, style, and spec
- `apps/web/src/app/world/world.types.ts` (concept record, draft, errors, and concept-sheet copy)
- `apps/web/src/app/platform/legacy-world.guard.ts` and `date-visit.ts`
- `apps/web/src/app/town/keepsake-view.ts` (`biomeFor`, `ARTIFACT`)
- `packages/ui/src/return-context.ts`
- Pixels day page and the Library study route
- Server `apps/server/world/` including models, concept routes, `GET /api/world`, and applied migrations

## Verification

| Command | Tested SHA | Result |
| --- | --- | --- |
| `make test-fast` | uncommitted tree on `b62dad5c95249aa417b66a1c565206888cf8ff61`, including this evidence file | PASS. 135 unittest tests, doc paths, shared boundaries, e2e discovery. Planning validation 7 active packets, 9 parents, 212 completion records. Town files=33. `PATH` used `/tmp/vivek-merge-03/.venv/bin` |
| `make lint-web` | same product tree | PASS. eslint-finance 344, eslint-site 9, eslint-packages 1, eslint-world-engine 0, engine purity 1 pass |
| `make typecheck-web` | same product tree | PASS. Seven `tsc` projects |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | same product tree | PASS. 810 SUCCESS. Coverage statements 78.49% (13724/17484), branches 67.01% (6378/9517), functions 81.03% (2999/3701), lines 84.01% (11955/14229) |
| `make build-frontends` | same product tree | PASS. Output `/tmp/vivek-merge-03/dist/web`. Initial total 783.09 kB. Budget was not raised. Release `073fdc40455dd757f2a6583690fdeaa38333d6e04b6bde78bef3e1b1b57d626b` |
| `npx playwright test --config apps/web/e2e/playwright.config.ts legacy-world-redirect.spec.ts world.spec.ts town-date-visit.spec.ts` | same product tree | 39 passed, 1 failed. The Monday case failed in `browserContext.close` with `ENOENT` on a shared `test-results/town` trace while a second Playwright process used that directory. The error context has no assertion failure |
| `npx playwright test --config apps/web/e2e/playwright.config.ts legacy-world-redirect.spec.ts -g "selects Monday"` | same product tree | PASS. 1 passed |
| `npx playwright test --config apps/web/e2e/playwright.config.ts town.spec.ts -g "treasury follows completed budget weeks\|six districts"` | same product tree | PASS. 2 passed. The six-district case expects no `a[href="/town/world"]` and a visible Keepsake shelf. An earlier filtered run of only that case failed later on the Clinic gate because no earlier test had created a vault. That was not a product failure, and the ordered rerun is the recorded result |
| `make test-fast` | follow-up that names `f40ecb029ef24e53a83b7cbbdbb61d46fb396f28` | PASS. Same 135 unittest tests after this sentence |

`python3 planning/implementation/plan.py launch MERGE-03` names the docs and web_front commands. Server production files were not changed, so the server coverage gate was not required. Playwright used Chromium `/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Karma used the same binary as `CHROME_BIN`.

The worktree used symlinks to the shared `.venv` and `node_modules`. Those symlinks are gitignored and were not committed.

## Handoff

- PR URL (leaf closure keyword only): opened after the local gates. Body is `Closes #487` only.
- Roadmap #134 append-only status-note URL: the orchestrator owns that note. This leaf does not comment on #134.
- Merged/activation status (actual evidence, not assumption): not merged and not deployed.
- Remaining external prerequisites or approved scope decisions: the queue archive waits until the orchestrator runs after this pull request merges. #304, #310, #318, #134, and #277 stay open. Off-host backup stays out of scope. No live Immich connection was claimed.
- Next actor: review of this pull request, then merge after Backend, Frontend, Unified Site Release, and Playwright succeed on the current head.
