# FIXUP-06 — One Arcade entry, Media Games as a collection

- Leaf issue and parent(s): [#584](https://github.com/Vivekpsps3/vivek-monorepo/issues/584). Parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304) stay open.
- Agent/context, branch/worktree: sole worker on `agent/fixup-06` in `/tmp/vivek-fixup-06`. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/584#issuecomment-7245587616).
- Base main SHA, current tested SHA: base `45e5680b9b7169a6fa198ae362baece3f13b4af6` (merge of #661, FIXUP-04). Tested product SHA `28557cfd4d3c00cc55eb5721473e2b9ff532d391`. This file names that commit.
- Fresh-main/prerequisite/active-PR checks: ROOM-10 #460, GAME-10 #478, GAME-11 #480, and GAME-12 #481 are closed on that base. Harbor Rhythm stays at `/town/rhythm`. The first daily win in each minigame still grants 5 Stamps, cap 10, and a replay grants nothing. GAME-14 sound and motion preferences are unchanged. Series detail still leads with the saved next episode.

## Acceptance

| Row | Current proof/test | Result | Artifact or command |
| --- | --- | --- | --- |
| FIXUP-06-A1 | One saved game. Arcade from Town and Games from Media. Both canonical games are immediate from Arcade. The saved game is in the first 390×844 viewport from Media Games. Each context has an exit. | PASS | `apps/media/e2e/arcade.spec.ts` entry matrix: 390 light keyboard, 390 dark touch, 1280 light touch, 1280 dark keyboard, plus 320px at 32px root. Town Arcade opens `/media/library?kind=game&entry=play`. Memory Shelves and Harbor Rhythm links, Tracked games, and Back to Town are in view. Tracked games opens ordinary Games with Paper Cartridge inside the viewport and no play tables. |
| FIXUP-06-A2 | Start, pause, resume, and exit both games, and use the Music rhythm entry. Same state and reward identities. No Media mutation. | PASS | Same spec, shared play at 390 light keyboard and 1280 dark touch. Session keys stay `town.memory-shelves.v1.` and `town.harbor-rhythm.v1.`. Town run posts are `memory-shelves` and `harbor-rhythm`. Media writes stay empty and the library total stays 1. Music opens `/town/rhythm?from=music` and Back to Music restores the artist library with the same rhythm status. |

Before this change, Town Arcade and the Media Games link both opened `/media/library?kind=game`, and that page mounted full `media-arcade-tables` above the saved boxes. The audited phone position of the first saved game was about y1682. Music kept a separate Harbor Rhythm panel on the song stage.

After this change, Arcade is the play context (`entry=play`) and ordinary Games is the collection. The launcher links Memory Shelves to `/town/memory?from=arcade` and Harbor Rhythm to `/town/rhythm?from=arcade`. Tracked games returns to `/media/library?kind=game`. Back to Town returns to `/town`. A direct Town visit to either game still uses the Town crumb. Music uses the same Harbor Rhythm route and returns to the library page that opened it. Play still posts only a Town minigame run. Filled game bays lead, and a box card keeps its title beside a 4.5rem face, so one saved game fits the first phone viewport. Empty Playing, Want to play, and Played bays stay on the page after the filled bays.

Layout matrix for the shared surfaces: 390×844 and 1280×800, light and night, keyboard and touch, reduced motion, plus 320px and 200% text. Arcade entry and shared play cover that matrix. Game cabinet 320px / 200% text and the music bar journeys passed in the Media suite.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Removed / moved / retained | Proof |
| --- | --- | --- | --- | --- |
| Media play engine `arcade.mjs`, `arcade.d.mts`, and `media-arcade-tables` | `library.component.ts`, `arcade.test.mjs`, Media arcade browser journey | Town `memory-shelves` and `harbor-rhythm` components, session keys `town.memory-shelves.v1.` and `town.harbor-rhythm.v1.` | Deleted the module, its declaration, and `arcade.test.mjs`. Ordinary Games no longer mounts play tables. `media-arcade-launch` is only the link launcher. | Arcade journeys expect `media-arcade-tables` count 0 and no `media-arcade-play:` key. |
| Inline Music Harbor Rhythm panel | `music-bar.component.ts`, `.rhythm-panel` | Same Town Harbor Rhythm route via `rhythmReturnQuery` | Panel and its CSS removed. The stage links to `/town/rhythm`. | `music-bar.spec.ts` and `music-bar.test.mjs` keep the external-link boundary and the library return. |
| Duplicate exit back to Town from an Arcade visit | Town crumb plus a second Back control | `playReturn` in `apps/web/src/app/town/play-return.ts` | Arcade always returns to `entry=play` and ignores a crafted `return`. Music accepts only an artist, album, or track library URL. A plain Town open keeps one Back to Town crumb. | `play-return.spec.ts`, memory and harbor component specs, and the arcade exit journeys. |

- Candidate class and protected counterexamples: simplification. Stamp grant amounts, receipt rules, GAME-14 preferences, Finance, Travel, Health, and the series-resume assertion stay as they were.
- Comparison base SHA and full replacement closure: `45e5680b9b7169a6fa198ae362baece3f13b4af6`. Production closure is the launcher, library play query, game bay order, box-card layout, music return query, Town exit helper, and the two game templates. Tests are the arcade and music journeys, the node music and library-filter checks, and the Town return specs.
- Production added/deleted/moved: 20 production files, +262 / −865, net −603. Tests 9 files, +239 / −404. Docs 3 files, +4 / −4. Comments and blanks are inside those physical counts.
- Independent equivalent implementations before/after: one Memory Shelves board and one Harbor Rhythm board. The Media engine is gone.
- State/cache owners and public entry points before/after: boards stay in the Town session keys. Reward identities stay `memory-shelves` and `harbor-rhythm`. Ordinary Games stays `/media/library?kind=game`. Arcade adds `entry=play` on that same route. Music adds `from=music` and a validated `return`.
- Remaining old symbol/path search: `arcade.mjs` has no remaining importer. `media-arcade-tables` and `media-arcade-play:` remain only as negative assertions in `apps/media/e2e/arcade.spec.ts`.
- Follow-up change: none in this leaf. Grant rules and series detail stay with their owners.
- Tests/docs/generated changes separately: browser and unit expectations follow the launcher. `docs/MEDIA.md` and the Media and Town agent notes name the same entry split. This evidence file is the planning record.
- Net production delta and specific reviewed safety/compatibility exception if positive: net −603 production lines. The new `play-return.ts` helper is smaller than the deleted Media engine.
- No behavior/data/meaningful assertion silently removed: saved game bays, unopened boxes, music external links, Town rewards, and series next-episode copy remain. The removed assertions covered the deleted Media play engine.

## Verification

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-06` | PASS. Prints the `docs`, `web_front`, and `media_front` commands below. |
| `PATH="$PWD/.venv/bin:$PATH" make test-fast` | PASS. Doc paths, planning fixtures, 135 Python tests, 21 Node tests. A run without the venv on `PATH` fails in `scripts/test_restore_drill.py` with `ModuleNotFoundError: alembic`. The venv run is the recorded result. |
| `make lint-web` | PASS. |
| `make typecheck-web` | PASS. Seven TypeScript projects. |
| `CHROME_BIN` set to Playwright Chromium; `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests. Statements 78.49% (13724/17484), branches 67.01% (6378/9517), functions 81.03% (2999/3701), lines 84.01% (11955/14229). |
| `node --test apps/media/backend/static/tests/*.test.mjs apps/finance/frontend/src/auth-ux.test.mjs` | PASS. 61 tests. |
| `make build-frontends` | PASS. Release `9d7afe6ddf603b0b339c1954bb53ace04bde5936583e86a7ca76bc6b1f08f13d`. The initial bundle advisory stays over the 650 kB warning and under the error budget. Playwright served this build. |
| `npx playwright test --config apps/media/e2e/playwright.config.ts` | First run: 213 passed, 3 failed. Second run: 215 passed, 1 failed. Every failure is `series-resume.spec.ts:60` `boundingBox()` null, called from line 135, on the Now return to Resume Signal. Arcade, game cabinet, music bar, and collections passed in both runs. |
| `npx playwright test --config apps/media/e2e/playwright.config.ts apps/media/e2e/series-resume.spec.ts` | PASS. 7 tests, one worker. The assertion was not edited. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts` | PASS. 348 tests, including Harbor-to-Terminal and Harbor Rhythm reward journeys. |
| `npx playwright test --project=suite` | PASS. 75 tests, including the Hub app switcher. |

Commands ran from `/tmp/vivek-fixup-06` on the tree committed as `28557cfd4d3c00cc55eb5721473e2b9ff532d391`. The series-resume bounding-box miss is the known flake on unrelated commits. The button is in the failure snapshot, and the same file passes alone.

## Handoff

- PR URL (leaf closure keyword only): https://github.com/Vivekpsps3/vivek-monorepo/pull/662. Body is only `Closes #584`.
- Roadmap #134 append-only status-note URL: added after merge with this leaf, the PR number, and the merge SHA.
- Merged/activation status: not merged at the time of this file.
- Remaining external prerequisites or approved scope decisions: stamp grants, receipt rules, and GAME-14 preferences stay unchanged. No deploy.
- Next actor: required checks, then merge.
