# ASTRA brief — Vivek suite discovery synthesis

Written 2026-12-25 for a token-constrained creative director. This brief plus the six contact sheets should be enough to understand the product without reading the repository. It does not redesign or change production behavior.

**Contact sheets** (real synthetic local captures, every tile labeled):

- `redesign/screenshots/contact2-01-public-auth.png`
- `redesign/screenshots/contact2-02-hub-shell-search-settings.png`
- `redesign/screenshots/contact2-03-finance-vault.png`
- `redesign/screenshots/contact2-04-travel-media.png`
- `redesign/screenshots/contact2-05-town-pixels-health.png`
- `redesign/screenshots/contact2-06-components-states.png`

**Sources:** `redesign/01-product-inventory.md` through `07-product-opportunities.md`. Machine inventory: `redesign/coverage.json` (196 records: 165 Angular, 31 extra surfaces; 180 restyle, 15 unknown, 1 replace for the JSON 404). Full `visual2-*.png` (245), `usability2-*.png` (113), `research2-*.png` (32). Three.js notes: `redesign/experiments/three-feasibility/`. Disposable Harbor Morning mock: `redesign/experiments/harbor-morning/`.

---

## 1. Checkout and evidence

The audit checkout is **not clean `main`**.

| Fact | Value |
| --- | --- |
| Branch | `feat/site-api` |
| HEAD | `303564d4` — same as local `main` and `origin/main` (Merge PR #797) |
| Dirty tree | Uncommitted Site API / Finance API work; dirty architecture, security, lifecycle, ops, several `AGENTS.md`, and `routes.json`. Inspected; not altered. |
| Untracked | Site API files; `planning/garage/` plus throwaway `preview.html`; this `redesign/` folder |
| Open PRs | None |
| Other worktrees | Many `/tmp/vivek-*`, `/tmp/ux-*`, `/tmp/mino-*` copies. Uncommitted. Not shipped. |
| Production | `https://vivekpanchagnula.com/` answered 200. `/api/health` ok / database ok / version `2.0.0`. HTML last-modified 19 Dec 2026. Served SHA not exposed. Private production UI not opened. |

**Implemented** means committed `main` `303564d4`. **Proposed** means open issues, planning packets, dirty working-tree code, or isolated worktrees.

Working-tree architecture and security docs already describe API keys as current. On committed `main` those sentences are absent: Finance stays server-blind, `/api/vault/*` is the Finance storage path, `/settings/keys` is not in committed `routes.json`. Contact sheet 02 shows **API keys**; that tile is working-tree UI.

**Dirty `feat/site-api`.** Adds owner Bearer keys, optional Finance API enable, and `/settings/keys`. Mixed cookie+Bearer fails. After enable, the server can return decrypted ledger JSON; locking the vault does not disable the API. Health, Immich, notes, and frames stay closed. No GitHub issue was found. Preserve this uncommitted work. Do not reset, stash, discard, commit, or auto-resolve it.

**Worktree.** Eventual redesign should use an isolated worktree and branch from committed `303564d4`, or from `main` after Site API lands:

```text
git worktree add -b feat/visual-redesign /path/to/vivek-visual-redesign 303564d4
```

Leave this checkout on dirty `feat/site-api`. Do not develop the visual system on uncommitted Site API files.

`FEATURES.md` on `main` omits Immich photos, Obsidian notes, `/pixels/photos`, `/settings/photos`, and `/settings/notes`, and still describes a Hub 13-week Pixels miniature that Hub tests refuse to load. Prefer routes, owners, and closed PHOTO/NOTE leaves. `docs/DESIGN_GUIDE.md` still lists an older paper palette; live tokens are `packages/ui/tokens.css`.

---

## 2. What this product is

A **single-owner personal operating system** with a public portfolio on the same origin.

- **Public:** introduce the person, show selected work, demonstrate browser encryption. `/`, `/home`, `/work`, `/about`, `/secrets`.
- **Private:** money, travel, media, habits, health, dated memories, and a playful Town projection of real activity. Default arrival is compact Hub (`/hub`).
- **Composition:** one Angular 21 app, one FastAPI factory, one SQLite `site.db`, one passwordless session. nginx TLS to `127.0.0.1:8085`.
- **Privacy split:** Finance, Health, weekly review, Immich key, note directory, and frame bindings stay in the browser vault. Travel, Media, Town habits, concepts, birthday, and activity counts are owner-scoped server records.
- **User:** the site owner and invited household/admin accounts. Signup is closed by default.

```text
Public portfolio → /auth/login → Hub
                                 ├ Finance (vault unlock)
                                 ├ Travel / Media (session; vault optional)
                                 ├ Town + Health (Health needs vault)
                                 ├ Pixels (Year / Day / Life / Photos)
                                 └ Settings / Admin
```

Switcher: Hub, Health, Finance, Travel, Media, Town, Pixels. Health’s home is `/town/clinic`. Settings lives in the account menu. Pixels switcher sections list only Life. Day is a named route without a tab.

Already shipping: honest separate data planes; server-blind money and body data; dated memory without becoming a photo or note app; a 2.5D coastal Town with useful rooms; a public/private split that never loads private tracking on `/`.

---

## 3. Major applications and features

**Public site.** Prerendered Home/Work/About plus Secrets, a browser-only ECDH demo. Unknown URLs render raw JSON (`contact2-01`).

**Identity and shell.** Passwordless sign-in unwraps a signing key with the vault passphrase. Session cookie plus CSRF. No password reset and no admin vault recovery. Lost passphrase means start-over plus optional `.vvr` backup. Shell: switcher, Ctrl/Cmd-K, account menu, Hub Quick add, pins, appearance. Search covers Travel, Media, and at most five unlocked Finance names. It does not cover Town, Pixels, Health, concepts, photos, notes, or Settings. Settings on `main` owns account, birthday, Finance lock/backup, appearance, game, PTO hours, FlightAware, Travel+Media ICS, photos, notes. Working tree adds `/settings/keys`.

**Finance.** Browser-side vault after unlock. Four planes stay separate: balance sheet, posted ledger, recurring cashflow, speculative planning. Net worth = manual assets + available portfolio value − liabilities. Transactions never write balances. No stored net-worth series. Imports: bank CSVs and Fidelity holdings; raw CSV stays local. Tickers are a deliberate disclosure. Cross-app: budget-kept projections; session trip-spend link; name search while unlocked.

**Travel.** Trips, itinerary, maps, flight lookup, PTO. Plan from Flight/date, Calendar booking, or Manual. Costs stay per currency. Scheduled / estimated / actual stay distinct. Works with Finance locked.

**Media.** Journal for movies, series, books, games, music. Explicit Save. Providers stay server-side. Notes and ratings are owner-scoped plaintext. Rewatch is unselected.

**Town / Health.** 2.5D map, direct selection, no avatar. Habits, XP, Stamps, rooms, two minigames, Workshop. Server clock owns XP. Health values stay in the vault; Town sees stages/counts. Library study owns concepts. `/town/world` redirects.

**Pixels.** Year, Day, Life, Photos. Score max 9. Photos and notes do not score. Empty days stay unrecorded.

**Implemented:** the list above, Immich/note connections, galleries, frame bindings, UX #730–#788. **Incomplete:** FEATURES lag, stale DATA_MODEL identity rows, unverified live connectors, open parent trackers, QA-05/OPS-06. **Proposed:** Garage, Cards, Sidequests, SimpleFIN. **Absent:** suite search of remaining owners, new destinations in the switcher, photo scoring, locked Hub amounts, public API on `main`.

---

## 4. Technical architecture

One origin, one Angular 21 app, one FastAPI factory, one SQLite file. Public pages prerender. Private routes lazy-load behind `authGuard`. Chart.js, Leaflet, Town audio, and vault modules already use dynamic import. That lazy graph is the insertion point for Three.js.

Rendering today: Town is DOM + SVG with CSS camera; Pixels is HTML grids and tables; Finance charts are Chart.js canvas 2d; Travel maps are vendored Leaflet; Media theaters are DOM. There is no WebGL scene. That is a current preference, not a platform limit.

Tokens: coastal day ivory `#f7f1e5`, navy `#182e40`, teal `#126963`; lamplit night navy `#101f2b`. Shared kit is partial. Town/Media/Travel still keep local `.action` buttons. `--text-muted` is used in Town CSS and is undefined. Theme is documented as applied before first paint; the production shell does not do that.

Vault: browser DEK, AES-GCM records, IndexedDB key handle. Lock deletes the key and decrypted projections (`bindLockSnapshots`, `session.cleared$`). Unlock downloads the full vault. Published Finance projections stay narrow. Do not cache decrypted Finance plaintext in a service worker.

CSP: nonce + `strict-dynamic`, Trusted Types, no `unsafe-eval`, `connect-src 'self'`. `/town` and `/pixels` currently classify as portfolio for `img-src` on refresh. Unknown paths 404. Known paths must refresh.

Budgets, 25 Dec 2026: initial JS+CSS 616,726 raw, under Angular warning 650 kB / error 1 MB. Town pan p95 ≤ 16.7 ms. Town lazy gzip delta 150 KiB vs SVG baseline 13,119. Dist Town chunk 26,405 gzip. Isolated Three.js `0.188.0`: full min 192,572 gzip; tree-shaken scene 135,773 gzip. Core scan: no `eval`, no `new Function`, no `innerHTML`, no `Worker`.

---

## 5. Major constraints

Owner stance: treat architectural constraints as engineering problems to solve while preserving security, privacy, reliability, and performance. Do not prematurely shrink creative ambition. Distinguish genuine limitations from reconsiderable preferences.

**Genuine limitations.** Shared origin with the IndexedDB DEK handle. Strict CSP and Trusted Types. Server-blind Finance on HEAD; unlock downloads the full vault. Lock clears decrypted projections immediately. Published Finance projections stay narrow. Health, Immich, notes, and frames stay vault-backed. Calendar feeds stay Travel + Media. One factory, database, session, SQLite worker. Domain code stays in its app folder. `routes.json` is document authority; refresh must work; unknown URLs 404. Pixels keep tables. Charts keep nearby numbers. Town/Pixels keep keyboard and list equivalents. Quality ratchets stay on unless a reviewed revision lands. Canvas-only Town would fail keyboard/list rules. Snapshotting decrypted Finance DOM across lock is a privacy failure.

**Reconsiderable preferences.** SVG-only Town. Partial design system. DESIGN_GUIDE vs live tokens. Town/Pixels portfolio `img-src`. Town 150 KiB lazy delta vs an SVG baseline. No Three.js dependency. JSON 404. Theme after first paint. Chart tooltip disagreement. Two Town sprite systems. World leftovers. Fragmented motion. No layout primitives.

**Three.js is desired.** Same-origin, lazy, disposable scene with SVG/DOM fallback. Paint SVG/DOM first; dynamic `import('three')` after the scene route is active; hashed chunk; template canvas; same-origin assets; avoid Draco blob workers unless a same-origin worker ships; `runOutsideAngular` rAF; dispose on route leave, lock, owner change, hidden tab, and context loss; adaptive tiers from `SceneAppearanceService`. Keep Three off the initial shell, Hub first paint, Finance unlock, and public prerender. Best insertions: Town exterior, Town rooms, one public moment, optional Pixels/Finance atmosphere that clears on lock.

**Budgets.** Respect existing gates. Do not silently weaken them. Keep initial 650 kB / 1 MB. Keep Town pan p95 ≤ 16.7 ms and task ≤ 50 ms. Keep SVG art delta 300 KiB and coverage floors. The 150 KiB Town lazy delta is arbitrary relative to Three.js: full Three gzip exceeds it; a tree-shaken scene is near remaining headroom on default `/town`. Keep the SVG `/town` journey unchanged. If WebGL loads there, measure and propose a reviewed revision. Prefer a separate optional WebGL budget. If a limit genuinely blocks valuable work, document, measure, and propose a justified revision for review.

**CSP is engineering.** Core Three.js fits nonce + strict-dynamic and Trusted Types. Remaining work is loaders, same-origin assets, and optionally classifying `/town` and `/pixels` as private. Until Site API merges, do not send vault UI traffic through `/api/finance/*`. Keep security surfaces visually quiet.

---

## 6. Visual weaknesses

Captures: Playwright Chromium, synthetic identity, 1280×800 and 390×844, 25 Dec 2026. Visual Town clock was 29 Oct 2026, so some Media/Travel/Pixels “today” labels follow that clock.

**Already distinctive:** public Home/Work/About; Town map, rooms, night Town; Pixels Year including dark mint-on-navy; Finance tabular money, Bills, Calendar, Treasury rooms; dark Hub; auth/vault cards; search focus and mobile bottom sheet.

**Highest-severity problems** (`contact2-01`–`06`):

1. Unknown URLs are raw JSON with no chrome or recovery.
2. Media Now wraps “In progress” into broken syllables and keeps a stray vertical rule.
3. Media detail cover is a broken-image mark.
4. Holdings desktop Price collides with Unknown / No date badges.
5. Finance Home desktop leaves a tall empty beige well with stranded “Refresh prices”.
6. Town Quests, Residents, Discoveries, journal, Memory, and Rhythm drop illustration.
7. Travel trip cards repeat one harbor drawing with generic titles and no destination.
8. Media Calendar “today” is 2026-10-29 while the month is December 2026 in the visual harness.
9. Savings expected return shows `7.000000000000001`.
10. Placeholder covers make Media look unfinished when providers are off.
11. Settings mobile header says “Apps”.
12. Plan a trip is almost empty until a mode is chosen.

Secondary leaks: Game volume slider is default browser blue; Appearance chips use tiny Aa samples; Search last row clips; Hall/Library repeat titles; Gym default screen is a control stack; Hub agenda cells have little weight.

---

## 7. Usability weaknesses

**Worked:** switcher, deep links, login/vault `next`, Settings return, Quick add, short corrections, honest lock copy. **IA splits:** Health vs Town Clinic; Settings off the app map; Pixels Day without a tab; Town destinations split four ways; PTO/FlightAware duplicated.

| Workflow | Steps | Friction |
| --- | --- | --- |
| First account | 5 | Passphrase is also the vault key |
| Add Finance balance | 6 | First steps vs Add asset wording |
| Plan manual trip | ~7 | Must pick Manual before fields appear |
| Choose trip location | +3 | Typed city is not a map point |
| Set up PTO | 6+ | Full policy after trip stored PTO days |
| Mark book Reading | 2 | Must Save; Now/Hub ignore unsaved state |
| Pixels Life | 3+ | Birthday save does not return to Life |
| Add a weight | 5 | Date looks blank; room hides the value |
| Open Settings | 3 | Account menu, not switcher |
| Phone Activity | 3 | Switcher, Sections in, link |
| Unknown URL | blocked | JSON 404 |

Phone: Media’s 10 sections wrap. Town hides Today behind a drawer. Chrome sits in the top ~60 px. Hub first paint shows blank cards; empty cards then vanish. Search forgets Finance names after lock until Finance is reopened. `N` and `?` die off Hub. First Tab on Hub missed Skip to content. Help lists three keys. Life cannot collect a birthday in place.

---

## 8. Design opportunities

Research used Linear, Raycast, Geist, Things, Flighty, Stripe, Mercury, Letterboxd, Porsche, Lucid, Lusion, and Messenger for principles. Copying their IA, social graphs, bank links, or native chrome would fight this suite.

- **Familiar shell, novelty on Town/Pixels.** Hub, Finance, Travel, Media, Settings stay immediately understandable.
- **Quieter chrome.** Shell dimmer than Hub cards. Density from type and alignment.
- **Search as a grammar.** Recents on empty query. Highlighted hit offers open plus one owner action. Locked Finance offers Unlock.
- **Glance, then depth.** One primary fact per Hub card, Terminal line, Media Now, Town Today, Pixels Day.
- **Charts answer a question.** Headline number, stable empty height, nearby numbers, no hover-only values. Finance Home well becomes a chart or a deliberate empty of chart height.
- **Artwork-first Media with honest fallbacks.** Now’s crushed cards are independent of providers.
- **Town inspectors.** Direct selection stays. Rooms and lists remain HTML. Hour light and optional WebGL sit beside SVG.
- **Pixels as recorded facts.** Year/Life/Day keep tables. Empty stays unrecorded.
- **Motion brief and cancelable.** Honor reduced motion. Lock cancels private paint.
- **Public one-moment.** HTML Work remains readable if a heavy scene fails.

Refuse: social graphs; bank aggregation; AI that writes the owner’s life; hidden-only gestures; canvas-only text; autoplaying Town on Hub; scoring photos; public sharing of Pixels/Town/Health.

---

## 9. High-value feature opportunities

Proposed, not shipped. Live queue: only OPS-06 (#277) and QA-05 (#492).

**Harbor Morning** — highest daily leverage, no new store. Hub as today + yesterday + Away-now, with habit check-in on Town’s write path. Unlock once completes Hub private chips, Search names, Treasury, Health, and review. Mock: `redesign/experiments/harbor-morning/`.

**Time as the interface** — composed Pixels Day, On this day, photo walk, year-end private recap. Empty days stay unrecorded.

**Garage (#755, #756–770)** — strongest unbuilt practical app. Encrypted vehicle books beside Pixels, no Town XP, no calendar feed. Launch: add vehicle → reminder → mileage → log visit → next threshold → Undo → archive. Sixteen issues open. Not queued. `preview.html` is a design toy. Ship G01–G07 before any cameo.

**Finance ritual** — month close; optional owner-triggered encrypted snapshots. Do not invent a net-worth series from today’s holdings. Cashflow river or deliberate empty on Home. Cards (#195) still unselected.

**Travel / Media modes** — Travel-day companion and return postcard; Tonight on Media Now; later city atlas; Media canon by year.

**Search / Settings** — destinations, unlocked local names, date jump; connection board.

**Town as lived-in place** — hour light, inevitable frames, optional post-login home, Hub habit check-in. No new currencies.

**Sidequests (#194)** — encrypted stamp cabinet, no due dates. Personality, stamp metaphor, and leading ritual remain owner choices.

**Unlock as a suite event.** Widening Hub private chips after unlock is a privacy decision.

If the goal is releasable product work, finish OPS-06 and QA-05 first. Garage core is Now only if the owner selects it.

---

## 10. Unresolved creative decisions

1. **Arrival.** Compact Hub is the selected home. Town as optional post-login home is an opportunity.
2. **Town on Hub.** Habit check-in is high value. Autoplaying the isometric scene would turn a tool into a game.
3. **Unlock on Hub.** Widening private chips is a privacy decision.
4. **Finance Home well.** Chart or deliberate empty. Historical net worth needs a new encrypted snapshot collection.
5. **Media craft.** Fallbacks must look intentional. Now’s geometry is independent of providers.
6. **Search scope.** Habits, rooms, and dates are high leverage. Server-side Finance amounts or Health values would break the vault.
7. **New destinations.** Garage, Cards, and Sidequests need vault policy, recovery, lock clearing, and switcher placement.
8. **Site API.** Uncommitted work changes the server-blind story after enable. Owner decision. Preserve the dirty tree. Redesign on an isolated worktree.
9. **Three.js.** Desired. SVG/DOM Town remains the accessible fallback and can stay default paint while a lazy WebGL layer loads. Public Work stays readable if a scene fails.
10. **Budgets.** Do not weaken gates in silence. Propose a Town WebGL budget only after measuring a production build.
11. **Docs vs GitHub vs code.** FEATURES lags photos/notes. Parent issues stay open. Shipping map = routes + closed leaves + FEATURES.
12. **Public site.** Craft continuity is an opportunity. Private widgets on `/` are not.
13. **Town/Pixels CSP kind.** Same-origin 3D textures work. Remote textures need a classification fix or must stay same-origin.
14. **Health naming.** Switcher Health vs Town Clinic/Gym is IA, not a security boundary.
15. **Pixels Day.** First-class memory view without a tab. Birthday currently leaves Pixels.

---

## 11. GitHub issues

| Item | Status | Notes |
| --- | --- | --- |
| Garage #755, #756–770 | Open proposals | Not queued. Do not silently reprioritize OPS-06/QA-05. |
| Cards #195 | Discovery merged; implementation unselected | DISC-02 #265 closed. |
| Sidequests #194 | Discovery merged; implementation unselected | DISC-01 #264 closed. Issue text still describes World as a generated explorer. |
| OPS-06 #277 | Open operational evidence | Off-host restore and alert; also #125. Last comments: destination, recovery key, alert recipient absent. |
| QA-05 #492 | Open; waits on OPS-06 | Release rehearsal. |
| Town/Health/World parents #81, #90, #93, #134, #304, PLACE/TOWN/HEALTH | Open stale ledgers | Children closed. |
| PHOTO/NOTE/SCENE/HEAL/FIT, QA-01–04, UX #730–#788 | Closed | Support the implemented list. Closed UX leaves do not erase later visual findings. |
| Site API keys | No GitHub issue found | Dirty `feat/site-api` only. |

`gh` authenticated as `Vivekpsps3`. Open issues: 45. Closed: 349. No open PRs. Garage #755–#770 have zero comments.

---

## 12. Recommended investment

1. Preserve the dirty tree and open an isolated redesign worktree from `303564d4`.
2. Repair JSON 404, Media Now geometry, Media fallbacks, Holdings collision, Finance Home well, Travel trip identity, and Town secondary pages.
3. Close expensive gates: show trip fields immediately; put Day on Pixels; collect birthday on Life; make Media progress honest; keep Town Today available on phone; design Settings as a place.
4. Finish `@vivek/ui`: tokens, `--text-muted`, layout primitives, one button language, theme before first paint.
5. Harbor Morning and walkable time using existing owners.
6. Raise SVG/CSS craft so the fallback renderer is already excellent before WebGL.
7. Land Three.js as a lazy, CSP-safe, disposable Town/public scene after production-build measurement and a budget decision.
8. Owner-selected new objects: Garage core if selected; Cards and Sidequests only after vault policy is ready.
9. Operational proof: OPS-06 and QA-05 remain the live queue.

`coverage.json` is the redesign checklist. After a later pass, every `id` should be marked done, deferred, or out of scope. Filter by `app` or `kind`. `applicableStates` is a source-keyword checklist, not screenshot proof.

---

## 13. Contact sheets and gaps

Scan in order. Sheet 01: public face, auth, JSON 404. Sheet 02: daily shell, working-tree API keys, usability admin. Sheet 03: vault, empty well, hall, crushed Holdings. Sheet 04: repeated Travel art, crushed Media Now. Sheet 05: Town illustration peak, Quests/Residents drop-off, Pixels, Health. Sheet 06: dialogs, empty states, Hub first paint, unsaved Media, phone Town Today. Mobile tiles are real 390×844 captures letterboxed into the grid.

Unverified: live production SHA and private production UI; live Immich/Obsidian/`obsidian://open`; TMDB/RAWG/FlightAware; visual2 admin (redirected; usability2 opened admin only); Clinic/Gym history; loading skeletons; CSV import, backup, API-key mint; Town games/Workshop/review save; calendar feed mint on HTTP; screen reader; dist/CI/Town Playwright budget; Angular production Three.js chunk; runtime `/town` CSP; GPU/context-loss; real vault/photos/notes; improvement worktrees as shipped product.

Missing live-provider states were not fabricated. Contact sheets use real captures only.
