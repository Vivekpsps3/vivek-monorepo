# Product inventory

Agent 1 — Product Intelligence. Written 2026-12-25 for later redesign agents.

This document inventories every application, feature, workflow, journey, and intended use in the personal site and private workspace. It separates **implemented** behavior on committed `main` from **proposed**, **in-progress**, **incomplete**, and **stale** work. It does not redesign the product.

A previous inventory at this path is replaced in full. Later agents should treat this file as the product map.

## How to read this inventory

| Label | Meaning |
| --- | --- |
| **Implemented** | Present on committed `main` at `303564d4` (Merge PR #797, `fix/mino-last-group`). Confirmed from committed routes, owners, domain docs, closed GitHub leaves, and source. |
| **Incomplete** | A selected product surface exists, but a documented journey, connector, or reference is unfinished, unproven live, or contradicted by current code. |
| **Proposed** | Open GitHub issues, committed design packets, or untracked planning. Not shipping on `main`. |
| **In-progress** | Uncommitted working-tree code or isolated worktrees. Not `main`, not an open PR. |
| **Stale tracker** | GitHub parent or scope issue still open after child leaves closed and the feature is on `main`. |
| **Unverified** | Claimed in docs or issues, but this pass did not prove live production revision, live Immich, live Obsidian, live providers, or a signed-in browser session. |

Authoritative product description of `main` is intended to be [FEATURES.md](../FEATURES.md). Architecture: committed [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). Security: committed [docs/SECURITY_MODEL.md](../docs/SECURITY_MODEL.md). Remaining queue: [planning/implementation/README.md](../planning/implementation/README.md).

Prefer committed `apps/web/routes.json`, Angular route modules, closed PHOTO/NOTE/HOME/QA leaves, and vault collection policy when `FEATURES.md` is silent or stale. `FEATURES.md` on `main` still omits Immich photos, Obsidian notes, `/pixels/photos`, `/settings/photos`, and `/settings/notes`. It also still describes a Hub 13-week Pixels miniature that current Hub tests refuse to load.

Working-tree copies of `FEATURES.md` were not dirty. Working-tree copies of architecture, security, lifecycle, operations, Finance/server/settings `AGENTS.md`, and `routes.json` **are** dirty and already describe API keys as current. Use `git show HEAD:` for shipped contracts.

---

## 1. Checkout and evidence caveats

The audit checkout is **not clean `main`**.

| Fact | Evidence |
| --- | --- |
| Branch | `feat/site-api` |
| HEAD | `303564d4d072f989b2221e316af03af4a895eb29` — same commit as local `main` and `origin/main` |
| Dirty tree | 68 porcelain paths. Uncommitted Site API / Finance API work: API keys, `/settings/keys`, `/api/finance/*`, ledger-key enable, related tests, and edits to architecture/security/lifecycle/ops docs and several `AGENTS.md` files |
| Untracked planning | `planning/garage/` (proposal docs and a local HTML preview). Left untouched except as evidence |
| Untracked redesign | `redesign/` from the previous audit pass. This file is the only redesign artifact this agent writes |
| Open PRs | None on GitHub at audit time |
| Other worktrees | Many `/tmp/vivek-*`, `/tmp/ux-*`, `/tmp/mino-*`, `/tmp/finance-*`, `/tmp/settings-*`, `/tmp/perf-*` trees. Several sit on `303564d4` with uncommitted “improve” diffs. Treated as in-progress, not shipped |
| Production | Public origin `https://vivekpanchagnula.com/` answered 200. `/api/health` returned `{"status":"ok","database":"ok","version":"2.0.0"}`. Public HTML `Last-Modified` was `Sat, 19 Dec 2026 20:20:56 GMT`. Served git SHA was not exposed. Private signed-in routes were not opened |

Working-tree `docs/ARCHITECTURE.md` and `docs/SECURITY_MODEL.md` already describe API keys and optional Finance API access as if they were current. On committed `main`, those sentences are absent: Finance stays server-blind, `/api/vault/*` is the Finance storage path, and `/settings/keys` is not in committed `routes.json`.

This pass inventoried source, docs, GitHub, public HTTP headers, and worktree status. It did not walk a signed-in UI, open a vault, or copy private records.

---

## 2. Product purpose and ecosystem map

This is a **single-owner personal operating system** with a public portfolio on the same origin.

- **Public:** introduce the person, show selected work, and demonstrate browser encryption.
- **Private:** run money, travel, media, habits, health, dated memories, and a playful Town projection of real activity.
- **Composition:** one Angular 21 app, one FastAPI factory, one SQLite `site.db`, one passwordless session.
- **Privacy split:** Finance, Health, weekly review, Immich key, note directory, and frame bindings stay in the browser vault. Travel, Media, Town habits, concepts, birthday, and activity counts are owner-scoped server records, not Finance-style end-to-end encryption.
- **Intended user:** the site owner and invited household/admin accounts. Signup is closed by default.

```text
Public portfolio (/ /home /work /about /secrets)
        │
Shared identity (/auth/login /auth/signup) ── session cookie
        │
Private workspace
  Hub (/hub, /hub/agenda) ── search, Quick add, agenda, summaries
  Health (/town/clinic, /town/gym) ── vault unlock required
  Finance (/finance/*) ── vault unlock required
  Travel (/travel/*)
  Media (/media/*)
  Town (/town/*) ── habits, rooms, games, Library study
  Pixels (/pixels, /day, /life, /photos)
  Settings (/settings/*)
  Admin (/hub/admin)
```

Entry table from [README.md](../README.md):

| Entry | Opens |
| --- | --- |
| `/` | Public portfolio |
| `/auth/login` | Shared sign-in |
| `/hub` | Workspace and upcoming activity |
| `/finance/`, `/travel/`, `/media/` | Finance, trips/PTO, Media journal |
| `/town`, `/pixels` | Town, private Health, dated activity |
| `/settings` | Account, preferences, calendar subscriptions |

Default private arrival is compact Hub (`NAV-03` / #388, closed). Town is one action away. Design intent in [planning/product-revamp/design.md](../planning/product-revamp/design.md): 2.5D isometric Town, direct building/object selection, no avatar movement.

The switcher lists apps first, then one app’s sections: Hub, Health, Finance, Travel, Media, Town, Pixels. Health is a switcher app whose home is `/town/clinic`. Settings lives in the account menu. Pixels switcher sections currently list only Life; Year/Photos live as in-app tabs. Day is a named route without a Pixels tab.

---

## 3. Complete route catalog on committed `main`

Document paths come from committed `apps/web/routes.json`. Angular mounts can be narrower than the manifest. Unknown paths stay 404. There is no wildcard document fallback.

### 3.1 Public

| Path | Surface |
| --- | --- |
| `/`, `/home` | Portfolio home |
| `/work` | Selected engineering work |
| `/about` | Background, experience, education, skills |
| `/secrets` | Browser-only ECDH + AES-GCM demo |
| `/blog` | Alias to `/home` |

Five public routes are prerendered. Public pages do not call private APIs.

### 3.2 Identity and shell

| Path | Surface |
| --- | --- |
| `/auth/login`, `/auth/signup` | Shared sign-in and permitted enrollment |
| `/login`, `/signup`, `/enroll`, `/auth`, `/auth/enroll` | Aliases |
| `/hub` | Compact workspace |
| `/hub/agenda` | Expanded agenda |
| `/hub/admin`, `/admin`, `/admin/users` | Admin |
| `/account` | Redirect to `/settings/account` |

### 3.3 Settings on committed `main`

Registry groups: Account and security, Preferences, Connections.

| Path | Group | Purpose |
| --- | --- | --- |
| `/settings` | Index | Grouped links |
| `/settings/account` | Account and security | Display name, username |
| `/settings/profile` | Account and security | Birthday, Show my age |
| `/settings/finance` | Account and security | Lock, auto-lock, backup/restore, passphrase |
| `/settings/appearance` | Preferences | Theme |
| `/settings/game` | Preferences | Town sound, volume, motion, decoration |
| `/settings/travel` | Preferences | Time off / workday hours |
| `/settings/connections` | Connections | FlightAware schedules |
| `/settings/calendars` | Connections | Travel/Media ICS feeds |
| `/settings/photos` | Connections | Immich origin and scoped key (vault) |
| `/settings/notes` | Connections | Obsidian directory and daily folder (vault) |
| `/settings/about` | Redirect | Opens Settings index |

Working tree adds `/settings/keys`. That path is **not** on committed `main`.

### 3.4 Finance

Mounted product paths: `/finance`, `/finance/have`, `/finance/spending`, `/finance/imports`, `/finance/bills`, `/finance/pay`, `/finance/planning` plus `retirement`, `simulation`, `savings`, `debt`, `projection`, `research`, `/finance/embed`, `/finance/vault/setup`, `/finance/vault/unlock`.

Legacy aliases still in the manifest: `balance-sheet`, `portfolio`, `transactions`, `calendar`, `income`, `fixed-expenses`, `subscriptions`, `investment-insights`, `stock-lab`, `charts`, `recurring`.

Section list: Home, Accounts, Holdings, Activity, Calendar, Bills, Pay, Planning, Imports.

Treasury Town entry opens `/finance/have` with Town return. Accounts hall and holdings gallery are Finance rooms, not a second ledger.

### 3.5 Travel

`/travel`, `/travel/trips/new`, `/travel/trips/:id`, `/travel/terminal`, `/travel/memories`, `/travel/calendar`, `/travel/pto`, `/travel/settings`.

Section list: Trips, Terminal, Memories, Calendar, PTO.

### 3.6 Media

`/media`, `/media/library`, `/media/search`, `/media/calendar`, `/media/add`, `/media/item/:id`, `/media/item/:id/season/:n`, `/media/item/:id/discography`. `/media/new` redirects to `/media/add`.

Section list: Now, Movies, Series, Books, Music, Games, Calendar, Search, Add, All items.

### 3.7 Town, Health, World, Library

Manifest allows `/town` plus `world`, `clinic`, `gym`, `library`, `library/study`, `library/study/:id`, `hall`, `hall/journal`, `keepsakes`, `cosmetics`, `workshop`, `review`, `memory`, `rhythm`, `quests`, `residents`, `discoveries`, `home/:room`.

Mounted rooms include Home (`/town/home` redirects to living), Reading Hall, Hall, journal, quests, residents, discoveries, workshop, keepsakes, Memory Shelves, Harbor Rhythm, Clinic, Gym, weekly review. `/town/cosmetics` redirects into Home or Workshop. `/town/world` is a platform redirect, not a renderer.

Health switcher sections: Clinic, Gym. Town switcher sections: Home, Reading Hall, Hall, Workshop, Memory Shelves, Harbor Rhythm. Clinic/Gym are reached as the Health app, not as Town section links.

### 3.8 Pixels

`/pixels` Year, `/pixels/day`, `/pixels/life`, `/pixels/photos`. In-app tabs: Year, Life, Photos, plus Birthday → `/settings/profile#birthday`. Day is opened from Year, Life, World redirects, Town date visits, and keepsakes.

---

## 4. Shared platform: identity, shell, search, settings

### 4.1 Identity and session — implemented

Owner: `apps/server/identity/`. Passwordless:

1. Browser generates encryption/signing material.
2. Sign-in unwraps the signing key with the vault passphrase and signs a server challenge.
3. Server verifies the signature and sets HttpOnly `finance_session` plus readable CSRF cookie.
4. Unknown usernames get decoy wraps. Email is not a login alias.
5. Signup modes: closed (default), invite, allowlist, open. First account is admin.
6. No password reset and no vault recovery by admin. Lost passphrase means start-over after destructive reset, plus optional portable `.vvr` backup.

Admin at `/hub/admin`: users, invitations, sessions, disable, reset contents, delete. Cannot decrypt Finance or reset a vault passphrase. Cannot delete self or the last active admin. Raw SQL console is disabled.

Auth/privacy: session is suite-wide. A path such as `/travel` is not a security boundary. All private features share one origin. Password-only migration endpoints return 404.

`docs/DATA_MODEL.md` still describes `users` as email + password hash and `audit_events` as password reset. Treat those identity rows as stale.

### 4.2 Shell and navigation — implemented

Owner: `apps/web` private layout.

- Persistent switcher: apps first, then one app’s sections.
- Hub pins: up to three allowlisted destinations per owner and device. Reset restores default order.
- Shortcuts: `N` Quick add, `?` help, Ctrl/Cmd-K search. Help currently lists only those three.
- ReturnContext preserves owner-bound unlock/settings return, including Treasury rooms and Town entry.
- Light/dark/system appearance in Settings.
- Shared dialogs, menus, confirmations, 44px targets, keyboard focus.
- Compact phone navigation landed in PR #797 / issues #746–#747.

Quick add on Hub opens existing editors:

- Plan a trip → `/travel/trips/new`
- Add media → `/media/search`
- Add transaction → Finance Activity for today (unlock if needed)
- Record a measurement → `/town/clinic`
- Start or resume a workout → `/town/gym`

Hub destination tiles: Holdings, Trips, Library, Health, Pixels, Town, Weekly review.

Hub compact body currently shows: greeting/date, Quick add, Up next, destination tiles, Next trip, In progress Media (including compact mark-next), Net worth when unlocked, Town name/level/XP/habits-done/streak. Hub does **not** fetch `/api/pixels` and does not render a year strip. Date exploration stays on Pixels. Locked Finance shows an unlock sentence and no amounts.

Admin-only health chip exists in Hub code. This pass did not open `/hub/admin` in a browser.

### 4.3 Unified search — implemented, narrow

Header search and Ctrl/Cmd-K. Queries of at least two characters. Debounce 150 ms, 8-second deadline.

| Source | What is searched | Privacy |
| --- | --- | --- |
| Travel | Owner trips, stays, plan items | Server `/api/search` |
| Media | Owner library entries | Server `/api/search` |
| Finance | At most five already-loaded account, holding, and bill names | Browser only, unlocked vault |
| Locked Finance | Unlock row, no decrypted names | Names never painted |

Search does **not** cover Town habits, Pixels days, Health values, Library concepts, photos, notes, Settings, Garage, Cards, or Sidequests. Media provider discovery (`/media/search`) is a separate screen. Recents persist `{app, kind, id}` only. Closed issue #773 required search not to claim an exhaustive miss when Finance names were never loaded.

### 4.4 Settings and connectors — implemented on `main`

Calendar feeds: identity-owned, hash-only tokens, one-time URL disclosure, Travel + Media only. No Finance, Health, photos, or notes in feeds. Supported feed URLs require a configured HTTPS origin.

Photos: vault stores Immich origin and scoped key. Server allowlists reads and stores neither key nor library. Disconnect, lock, and owner change drop caches.

Notes: vault stores a directory and optional daily folder. Server reads one owner-sent directory, stores no path, and does not write. Excluded and dot paths stay hidden. File time is not a memory date.

FlightAware: site key takes priority; a saved personal key can still be removed while the site key is in use. The same editor opens from Settings, transport dialog, and flight-first planning.

### 4.5 Site API keys — in-progress, not on `main`

Uncommitted `feat/site-api` work would add:

- Owner Bearer keys (`vk_…` prefix in UI), hashed at rest, mint/rotate behind vault challenge.
- Default mint scopes observed in working-tree UI: `account:read`, `town:read`, `town:write`, `travel:read`, `travel:write`, `media:read`, `media:write`, `search:read`, optional `pixels:read`, 90-day default.
- Optional Finance API enable: server holds a derived ledger key; `/api/finance/*` returns decrypted ledger JSON to keys with `finance:read`.
- Working-tree `LEDGER_COLLECTIONS` names the Finance money collections separately from Immich/notes/frames.
- Health, Immich, notes, and frame bindings stay closed in the described design.
- Locking the vault would not disable the Finance API.
- Mixed cookie + Bearer is 400. Management stays session-only.

No GitHub issue titled for this work was found. Treat as local in-progress, not a selected public roadmap leaf. Do not send vault UI traffic through `/api/finance/*` until a merge exists.

---

## 5. Per-app inventory

### 5.1 Public Site (`apps/site`)

**Purpose.** Public portfolio and a local encryption demo.

**Routes.** `/`, `/home`, `/work`, `/about`, `/secrets`. `/blog` redirects to `/home`.

**Current public copy (source, not a private record).** Home presents the owner as a software engineer, selected work, and contact links. Work lists production infrastructure, alerting, and AI tools. About covers background and history. Secrets starts an interactive browser demo.

**Journeys.**

1. Land on Home, open Work or About, optionally enter Workspace.
2. Open Secrets, run ECDH + AES-GCM in the browser. No server secret vault.

**Data owned.** Static public copy and demo state. No private tracking.

**Auth/privacy.** No session required. Public/private transitions use document navigation where CSP changes. Public `/` CSP observed `img-src 'self' data:`. Private `/media/` CSP additionally allows the documented image and tile hosts.

**Implemented vs proposed.** Implemented. Public art direction was explicitly out of the 2026-11-17 workspace amendment. Closed public/site leaves include #670, #752, #786. Worktree `/tmp/vivek-site-public-improve` has uncommitted public-page edits — in-progress, not on `main`.

### 5.2 Finance (`apps/finance`)

**Purpose.** Encrypted personal finance: net worth, ledger, recurring cashflow, speculative planning. Computation and CSV parsing run in the browser after unlock.

**Four data planes (do not mix).**

| Plane | Records | Used for |
| --- | --- | --- |
| Balance sheet | Assets, liabilities, holdings, brokerage accounts | Current net worth |
| Posted ledger | Transactions, bank accounts, import receipts | Activity, spending, date summaries |
| Recurring cashflow | Jobs/pay, fixed bills, subscriptions | Scheduled income/costs |
| Speculative planning | Profiles, Stock Lab scenarios | Goals, debt, Monte Carlo, research |

**Invariant.** Net worth = manual assets + available portfolio value − liabilities. Transactions, income, imports, stock-compensation reports, and planning results never write balances. There is no stored historical net-worth series. Users must avoid recording the same dollars as both a manual cash asset and a brokerage sweep.

**Primary journeys.**

1. First run: sign in → set up vault → empty Home first steps → add accounts/holdings or import.
2. Daily: unlock → Home net worth and combined cashflow → Activity / Calendar / Bills / Pay.
3. Import: attach bank CSVs (Capital One, Chase, Amex, Citi, Bank of America, X Money) or Fidelity holdings → preview, map accounts, commit encrypted rows → resume/undo receipts. Raw CSV stays local.
4. Plan: open a tool, save encrypted profile, run Monte Carlo locally. Stock Lab discloses tickers only.
5. Recover: download `.vvr` portable backup; restore merge or typed REPLACE.
6. Lock: clears local keys and decrypted projections; suite session remains. Auto-lock Off / 5 / 15 / 60 minutes, including activity across tabs.

**Money rules worth keeping.** Refunds reduce spend. Payments and transfers are excluded from spend. Ambiguous credits stay out of totals until classified. Combined cashflow counts job pay and posted income within 20% once, and a recurring bill within four days and 2% or $1 of a posted purchase once. Quote freshness is stale after more than three calendar days. Tax document BLOB storage was removed and must not return without a new decision.

**Data owned (vault collections on `main`).** Finance owner subset: `transactions`, `bank_accounts`, `import_batches`, `assets`, `liabilities`, `holdings`, `brokerage_accounts`, `job_incomes`, `fixed_expenses`, `subscriptions`, `planning_profiles`, `stock_lab_scenarios`, `immich_connections`, `note_connections`, `frame_bindings`. Health owner subset is separate. Recovery is the union. `planning_runs` is not allowed; Monte Carlo is ephemeral.

**Auth/privacy.** Session + unlocked vault. Server stores ciphertext, wraps, revisions, optional blind indexes. Ticker symbols are a deliberate disclosure for quotes/research. CSV only today. SimpleFIN is a documented later wish. Plaid is not intended.

**Cross-app exports.** Budget-kept weekly/daily projection for Treasury and Pixels. Trip-spend registry: id, cents, date, category for one Travel link. Name search facade while unlocked. Note credential and frame bindings live in the Finance vault even though they are not money records.

**Implemented vs proposed.** Core product implemented, including December 2026 Finance UX fixes (#732–#734, #751, #772, #779–#783). Cards tracker (#195) is proposal only. SimpleFIN unimplemented. Finance API / keys are working-tree only. `/finance/cards` is absent from routes and source.

### 5.3 Travel (`apps/travel`)

**Purpose.** Trips, itinerary, maps, flight lookup, PTO and sick leave.

**Primary journeys.**

1. Plan a trip: Flight/date, Calendar booking (one VEVENT), or Manual. Draft may hold one outbound leg without inventing a return or PTO charge.
2. Build itinerary: cities, transport, daily plans, parking, reminders, notes, extra costs. Inclusive dates. Costs stay per currency.
3. Look up a flight with FlightAware when a key exists; manual entry always works. Scheduled / estimated / actual stay distinct. Lookup windows: operational, schedules, history back to 2011-01-01.
4. Allocate PTO per trip day (0 / 0.5 / 1). Policies accrue in hours. Forecasts are planning estimates, not payroll.
5. Inspect Terminal rooms: booking desk, itinerary table, map, souvenir gallery. Town Harbor door lands here.
6. Browse `/travel/memories` as trip cards derived from saved trips (no separate memory table). Cards show Away now / Upcoming / Past.

**Data owned.** Owner-scoped SQL: trips, stays, transport, plans, parking, reminders, notes, costs, PTO allocations, leave policies and entries, drafts.

**Auth/privacy.** Session required. Works with Finance locked. FlightAware and Nominatim credentials/pacing stay server-side. Map tiles see site origin as Referer. Travel never writes Finance balances.

**Cross-app.** Hub next trip and agenda; Town Inn XP and keepsakes; Pixels trip days; optional session link from a booked Travel cost to one posted Finance transaction tagged to the trip. Town credits a booked or completed trip once, on the day after it ends, only when logged on or before that last day. Pixels counts each civil day of the span.

**Implemented vs proposed.** Implemented, including flight-first capture, ICS booking preview, Terminal, memories, and December Travel UX fixes (#731, #750, #774–#776). Email ingest and arbitrary document storage are out of scope in the product plan. Worktree `/tmp/vivek-travel-improve` has uncommitted Travel diffs — in-progress.

### 5.4 Media (`apps/media`)

**Purpose.** Personal journal for movies, series, books, games, artists, albums, and songs.

**Primary journeys.**

1. Now: continue in-progress items, next episode, upcoming works.
2. Library: Movies, Series, Books, Music, Games collections; kind/status/favorite/tag filters; All items mixed view.
3. Discover: provider search (transient, no query history) or manual add; save hydrates by provider identity.
4. Detail: progress, rating 0–10 in half-point steps, note, favorite, tags; explicit Save; conflict checks; up to ten per-tab drafts.
5. Series: mark next, caught up, Undo; lifecycle separate from personal completion.
6. Calendar: saved dates; explicit refresh; month/year movie dates stay imprecise bands.
7. Music: artist-centered grouping. Following an artist does not save every album/song. Albums and Songs remain explicit views.

**Providers.** TMDB, TVMaze, MusicBrainz, Cover Art Archive, Open Library, RAWG/Steam, optional iTunes, Wikimedia Commons portraits, Wikidata follow-ups. Keys stay server-side. Saved reads are database-only.

**Data owned.** Shared catalog identity vs owner membership, rating, note, progress, experience history, artwork override.

**Auth/privacy.** Session. Works with Finance locked. Notes and ratings are owner-scoped plaintext on the server, not vault records.

**Cross-app.** Hub in-progress and mark-next; Town Theater, episode lounge, Music bar, Arcade game boxes; Pixels Media counts and day links; calendar feeds. Town play does not create Media saves.

**Implemented vs proposed.** Implemented, including artist-centered music grouping and December Media UX fixes (#736–#737, #753–#754, #777–#779, #785). Rewatch history is not a selected product decision. Worktrees `/tmp/vivek-media-improve` and `/tmp/perf-reliability` have uncommitted Media diffs — in-progress.

### 5.5 Town and Health (`apps/web` Town + `apps/server/town`)

**Purpose.** Personal visual projection of habits and life activity, plus private Clinic/Gym and optional game layer.

**Town server owns.** Habits, check-ins, XP, levels, streaks, Stamps, layouts, quests, residents, discoveries, play receipts, Town clock.

**Health vault owns.** Measurements, labs, checkups, PRs, workouts, weekly review.

**Districts and buildings (implemented).**

| District | Buildings / rooms |
| --- | --- |
| Residential | Home: living, study, bedroom, courtyard; furniture placement; photo/note frames; dated gallery |
| Civic | Treasury (Finance rooms); Hall (XP, quests, residents, discoveries, weekly review, journal) |
| Harbor | Terminal (Travel); Inn XP from Travel activity |
| Culture | Library / Reading Hall, Theater, Music bar, Arcade |
| Wellness | Clinic, Gym |
| Garden | Six habit lots, unlocked by Town level |

**Primary journeys.**

1. First run: name Town, choose a habit, check in. Media/Travel contributions start from founding.
2. Daily: Today list, check in / undo, inspect history. Server clock owns eligibility and XP.
3. Decorate Home, unlock Workshop furniture with Stamps, place courtyard ornaments at milestones.
4. Enter a room and open the canonical Finance, Travel, Media, or Health editor.
5. Play Memory Shelves or Harbor Rhythm; complete chapters, talk to residents, record discoveries.
6. Unlock Clinic/Gym, log measurements or a workout, lock to clear plaintext. Town sees stages/counts only.
7. Weekly review: one encrypted editor at `/town/review`, also linked from Hub destinations.
8. Visit an exact past Town date and return to Pixels.

**Health detail.** Clinic: weight, resting heart rate, blood pressure, sleep, lab results, checkups; display units do not rewrite stored values. Gym: workouts default view, Start/Resume, routines, load/bodyweight/assistance/time/distance sets, local rest timer, upstairs progress/records/trophies. Twenty settled Health badge names stay separate from game medals.

**Tuning (source values, FEATURES.md).** 10 XP manual check-in; 5 per eligible episode; 10 for finishing movie/series/book/game; 5 travel reminder; 30 completed trip; 10 seven-day streak. Library/Inn daily caps 10/15. Levels 0…5000. Habit lots at levels 1, 1, 3, 5, 7, 9. Stamps: welcome 2, chapter 10, first daily minigame win 5. Workshop: twelve fixed-price furniture unlocks.

**Data owned.**

- Server: Town profile, habits, XP events, stamps, layouts, game state.
- Vault Health subset: `health_stats`, `health_prs`, `health_workouts`, `town_reviews`.
- Vault `frame_bindings`: frame id + photo or note source id.

**Auth/privacy.** Town scene and habits need a session. Clinic, Gym, review, photos, and notes need the vault. Exterior Town never receives Health values or Finance amounts. Treasury uses the approved budget-kept projection and a locked sprite when Finance is locked.

**Implemented vs proposed.** FEATURES.md and closed SCENE/HEAL/FIT/ROOM/HOME/QA-01–04 leaves describe this as shipped. Parent trackers #81, #90, #252–254, #256–258, #304, #306–318 remain **open** on GitHub. Treat parents as stale scope ledgers unless a later audit finds unmet acceptance. Standalone World map is retired. Worktree `/tmp/vivek-town-ux` has uncommitted Town/Pixels/Health diffs — in-progress.

### 5.6 Library study and World (`apps/web/src/app/world`)

**Purpose.** Saved learning concepts. Historical World terrain explorer is gone.

**Routes.** `/town/library/study` and `/town/library/study/:conceptId` are the editor. `/town/world` redirects: a day/week/visit bookmark opens the Pixels day with Town return; a life visit keeps `from=life`; a bare World URL opens Town.

**Journeys.** Create/edit concept, mark understood, archive, copy source as text. Pixels day lists that date’s learning annotations and links back. Notebook desk can open an existing connected note. Closed #777 made dated notes reachable without traversing the entire learning timeline.

**Data owned.** Owner-scoped `/api/world/concepts` (name, note/source, understood date, archive). Town keepsakes still call `biomeFor` / `normalizeWeek` bands. Chunk generation, camera, and standalone World page are gone.

**Auth/privacy.** Session. Concepts are not vault records. Note excerpts still require vault + notes connection.

**Implemented vs proposed.** Implemented as study + redirect. `planning/living-world/README.md` still says World displays terrain and is historical. GitHub #134 text still says “World remains available for dated exploration,” which is stale relative to `main`. Local branch `feat/world-revamp` (`e99fc291`) is not an ancestor of HEAD; its worktree `/tmp/vivek-world-revamp` is prunable. `main` already redirects World.

### 5.7 Pixels (`apps/web/src/app/pixels`)

**Purpose.** Dated activity atlas: Year grid, Day memory, Life poster, Photos browser.

**Score.** `min(Town,3) + min(Media,3) + 2×min(trip,1) + min(Finance,1)`, max 9. Photos and notes do not score. Locked/no-plan Finance contributes zero to the score and keeps a separate status. Daily levels 1–4 begin at scores 1, 3, 5, and 7. Dominance ties break Travel, Town, Media, Finance.

**Journeys.**

1. Year: pick year, scan intensity or dominant source, open a day, use table alternative.
2. Day: source facts, Media/Travel/Town links, concepts, Immich photos, Obsidian excerpts, optional unlock for Finance/Health context. Invalid day links offer a date choice (#739).
3. Life: weeks since birthday; requires Profile birthday; Show my age is display-only. Empty Life links to Profile; saving birthday does not automatically return to Life.
4. Photos: browse Immich timeline by all dates, year, or capture month; open original in Immich without the key.

**Data owned.** Server activity counts and day facts (`GET /api/pixels`, `GET /api/pixels/day`). Finance budget-kept days join in the browser. Photo/note reads are live projections, not stored libraries.

**Auth/privacy.** Session for scores. Vault for photos, notes, Finance join, birthday writes. Birthday is owner-only.

**Implemented vs proposed.** Year/Life/Day/Photos implemented per closed PIX/PHOTO/NOTE leaves and current routes, despite `FEATURES.md` silence. Live Immich reachability and a real Obsidian open on a device with the app installed were **not** re-verified in this pass. PHOTO-04 evidence states the live Immich API was not called during that leaf. NOTE-04 recorded a read-only fingerprint of a local directory and stated Obsidian was not installed.

### 5.8 Server / identity / composition (`apps/server`)

**Purpose.** Compose domains, identity, search, calendar feeds, Town/World/Pixels projections, Immich and note adapters, migrations, health.

**Committed composition.** Identity, account, birthday, search, calendar feeds, Immich connection, note connection, Finance vault/market, Travel, Media, Town, Pixels, World concepts.

**Owns.** Users, sessions, challenges, admin, calendar feed capabilities, Town clock and game state, concept storage, Pixels facts, Immich allowlisted reads, read-only note directory reads.

**Does not own.** Finance plaintext (on `main`), Health values, photo libraries, note bodies.

**Ops.** Offline Alembic for `site.db`. Hourly local backups, 30-day window, at least seven verified copies. Opt-in encrypted off-host adapter. `SITE_ALERT_MODE` defaults off. OPS-06 (#277) still requires real destination/restore/alert evidence. Public `/api/health` answered ok during this pass; that is not restore proof.

### 5.9 Packages (`packages/`)

| Package | Role |
| --- | --- |
| `@vivek/ui` | Shared Angular controls, theme, charts, ReturnContext, Pixels score engine, trip-spend registry types |
| `@vivek/browser` | Dates, formatting, crypto primitives, bounded work, export helpers |
| `@vivek/auth` | Username validation and session contract |

Packages are not user-facing apps. They constrain redesign: new UI should reuse these owners. Tokens live in `packages/ui`. `docs/DESIGN_GUIDE.md` still leads with Finance dashboard rules and an older paper/teal description; Town/World/Pixels are mentioned as scenes.

### 5.10 Scripts and quality (`scripts/`, Makefile)

Not a user product. They own install/build/test, coverage gates, shared-boundary checks, migrations, backup/restore drills, and guidance budgets. A passing fixture is not production activation. `scripts/restore-drill.py` restores into a disposable directory and does not prove an off-host destination.

---

## 6. Cross-app connections that exist today

| From | To | What crosses | What does not |
| --- | --- | --- | --- |
| Hub | Travel, Media, Finance, Town, Pixels, Health | Summaries, agenda, Quick add, destination tiles | Second domain stores; Pixels year strip |
| Search | Travel, Media, unlocked Finance names | Deep links | Town, Health, photos, notes, concepts |
| Finance | Town Treasury, Pixels | Budget-kept weeks/days | Amounts, merchants, account names on the server Town payload |
| Finance | Travel | Session trip-spend link | Descriptions, merchants, accounts, ledger writes |
| Finance vault | Photos, notes, frames, Health, review | Unlock eligibility | Server plaintext of those records |
| Media | Town Theater / lounge / Music / Arcade | Canonical saved entries | Duplicate Media saves from Town play |
| Travel | Town Inn, Terminal, Pixels, memories | Trip identity, dates, destinations | Finance totals |
| Town | Pixels | Habit/activity counts, keepsakes, date visits | Health values |
| Library study | Pixels day | Concept annotations | Competing concept editor |
| Immich | Pixels day/photos, Home/Terminal galleries, frames | Thumbnails and source ids | Photo library copy; score changes |
| Obsidian directory | Pixels day, Library study, frames | Dated excerpts and `obsidian://open` | Note writes |
| Calendar feeds | External calendar apps | Travel + Media ICS | Finance, Health, photos, notes |
| Settings | Travel FlightAware, Immich, notes | Connector config | Provider work on ordinary saved reads |

Date meanings stay distinct: habit day, trip local dates, episode air dates, Media completion, photo capture civil date, note date property/daily filename, Finance posted date, Health logged date, Town trip-credit day after a trip ends.

A past-day view cannot reconstruct today’s holdings or body measurements for an arbitrary historical day.

---

## 7. Implemented vs incomplete vs proposed

### 7.1 Implemented on `main` (high confidence)

- Public portfolio and Secrets demo
- Passwordless identity, invitations, admin
- Hub, agenda, Quick add, pins, search, calendar feeds
- Full Finance vault product: net worth, ledger, imports, recurring, planning, recovery
- Travel trips, Terminal, memories, PTO/sick, flight lookup, maps
- Media journal, providers, series progress, calendar, artist-centered music
- Town isometric exterior, rooms, habits, XP, Stamps, games, Workshop, Home layout
- Clinic, Gym, weekly review
- Library study; World redirects to Pixels/Town
- Pixels Year, Day, Life, Photos
- Immich connection and note directory connection
- Home/Terminal dated galleries and frame bindings
- December 2026 UX audit fixes #730–#788, merged through PR #797

Closed implementation leaves supporting that list include HUB-01/05/06, NAV-01–04, PHOTO-01–04, NOTE-01–04, HEAL-01–05, FIT-01–07, SCENE-01–10, ROOM-11–16, HOME-06, MERGE-02/03, PIX-01/02, QA-01–04, DISC-01/02 (design only), OPS-01–05 (code/synthetic proof), and the December UX issues.

### 7.2 Incomplete on an otherwise shipped surface

| Item | Why incomplete | Cite |
| --- | --- | --- |
| `FEATURES.md` product reference | Omits photos/notes routes; still describes a Hub 13-week Pixels miniature that Hub no longer loads | `FEATURES.md`, Hub spec, committed routes |
| `docs/DATA_MODEL.md` identity | Still mentions email, password hash, password reset | committed DATA_MODEL |
| `planning/product-revamp/roadmap.md` | Still lists Immich/Obsidian surveys as remaining scope | PHOTO-01 / NOTE-01 closed |
| `planning/living-world/README.md` | Still says World displays terrain | MERGE-03 closed |
| Live Immich | Code and Settings exist; PHOTO evidence used synthetic servers | PHOTO-04 evidence, connections.md |
| Live Obsidian open | URI constructed; app window not observed | NOTE-04 evidence |
| Live provider keys | TMDB/RAWG/FlightAware not re-verified here | e2e strips keys |
| Production revision | Public host answered; SHA not exposed | §1, §12 |
| Parent GitHub trackers | Children closed; parents still open | §8 |
| QA-05 / OPS-06 | Release rehearsal and live ops evidence still open | #492, #277 |

### 7.3 Proposed or unfinished

| Item | Status | Cite |
| --- | --- | --- |
| Garage maintenance log | Proposal only; no `/garage` on `main` | #755, #756–#770, untracked `planning/garage/` |
| Cards credit-card tracker | Discovery merged; implementation unselected | #195, DISC-02 #265 closed, `planning/implementation/cards.md` |
| Sidequests experience cabinet | Discovery merged; implementation unselected | #194, DISC-01 #264 closed, `planning/sidequests.md` |
| SimpleFIN aggregation | Documented wish | committed ARCHITECTURE, DATA_MODEL |
| Finance origin split (`finance.` host) | Documented future cutover | committed SECURITY_MODEL |
| Site API keys + optional Finance API | Uncommitted working tree | `feat/site-api` dirty files |
| OPS-06 live off-host restore and alert | Open operational evidence | #277, #125 |
| QA-05 release rehearsal | Open; waits on OPS-06 | #492 |
| Local improvement worktrees | Uncommitted diffs on copies of `main` | §1, §11 |
| People/places map | Distant discovery, not selected | `planning/product-revamp/connections.md` |

### 7.4 What the workspace still does not do

- Search Town, Health, concepts, photos, or notes
- Put Garage, Cards, or Sidequests in the switcher
- Score photos/notes
- Show Finance amounts on Hub while locked
- Show a Pixels year strip on Hub
- Provide a people/places map
- Expose a public owner API on `main`
- Track vehicles, card benefits, or one-off experiences as first-class products
- Keep a historical net-worth series
- Put Town, Pixels, photos, or notes into calendar feeds

---

## 8. GitHub issue map

Issue access: `gh` authenticated as `Vivekpsps3` with `repo` scope. Open issues: **45**. Closed issues: **349**. Open pull requests: **0**. All 45 open issues were fetched with bodies and comments. Garage #755–#770 have **zero comments**. Relevant closed leaves were re-checked as CLOSED, including NAV/SCENE/HEAL/FIT/PHOTO/NOTE/HOME/MERGE/QA-01–04 and UX #730–#788.

### 8.1 All 45 open issues

| # | Title | Class |
| --- | --- | --- |
| 755 | Garage parent proposal | Proposed product |
| 756–762 | Garage G01–G07 core | Proposed launch slices |
| 763–770 | Garage G08–G15 extensions | Proposed later slices |
| 492 | QA-05 release rehearsal | Open executable leaf; waits on OPS-06 |
| 277 | OPS-06 off-host restore and alert | Open operational evidence |
| 125 | Operations parent | Open; remaining live evidence |
| 134 | Roadmap | Stale tracker; body still lists closed FIXUP/PHOTO/NOTE work as open |
| 304 | Personal world parent | Stale tracker; 10 comments, last progress notes from 2026-11 |
| 318 | PLACE-14 release readiness tracker | Stale except QA-05 |
| 317 | PLACE-13 Hub/dated navigation tracker | Stale; listed children NAV-02/03, SCENE-07, SCENE-10, PIX-02 are closed |
| 316 | PLACE-12 residents/ambience tracker | Stale scope ledger |
| 315 | PLACE-11 trip souvenirs tracker | Stale scope ledger |
| 314 | PLACE-10 Media keepsakes tracker | Stale scope ledger |
| 313 | PLACE-09 milestone ornaments tracker | Stale scope ledger |
| 312 | PLACE-08 Town layout tracker | Stale scope ledger |
| 311 | PLACE-07 Pixels memory atlas tracker | Stale scope ledger; Photos later shipped under PHOTO/NOTE |
| 310 | PLACE-06 World objects tracker | Stale; World presentation later retired |
| 309 | PLACE-05 habit garden feedback tracker | Stale scope ledger |
| 308 | PLACE-04 coastal Town scene tracker | Stale scope ledger |
| 307 | PLACE-03 exact-date visits tracker | Stale scope ledger |
| 306 | PLACE-02 dated facts tracker | Stale; one comment; PIX-01/02 and SCENE-09 closed |
| 258 | HEALTH-03 stage-only Town integration | Stale scope ledger |
| 257 | HEALTH-02 Gym PRs and badges | Stale scope ledger |
| 256 | HEALTH-01 Clinic | Stale scope ledger |
| 254 | TOWN-06 weekly reflection | Stale; SCENE-07 closed |
| 253 | TOWN-05 Town Hall | Stale; SCENE-06 closed |
| 252 | TOWN-04 Town interaction findings | Stale; QA-01 closed |
| 195 | Cards proposal | Proposed; implementation unselected |
| 194 | Sidequests proposal | Proposed; implementation unselected |
| 93 | Workspace parent | Stale; NAV and SCENE-07 closed; body still shows SCENE-07 unchecked |
| 90 | Health parent | Stale; HEAL/FIT/ROOM/QA-03 closed; body still shows those leaves unchecked |
| 81 | Town parent | Stale; SCENE/QA-01/02 closed; body still shows those leaves unchecked |

Parent bodies from the 2026-11-17 amendment still say “No implementation is claimed.” Use closed children, routes, and FEATURES over parent checklists.

#134 has 100 comments, mostly historical engineering exports. Its current body still lists FIXUP-07/08/17–20/28 and PHOTO/NOTE/HOME/MERGE as open work. Those issues are CLOSED. Remaining live queue items named there are QA-05 and OPS-06.

### 8.2 Live execution queue

`python3 planning/implementation/plan.py list --live`:

1. **OPS-06 #277** — Record real off-host restore and independent alert activation evidence. Conflicts: runtime-activation, operations-docs.
2. **QA-05 #492** — Rehearse preserving rollout and record integrated release readiness. Waits on OPS-06.

Garage, Cards, and Sidequests are **not** in `planning/implementation/queue.json`. #755 states these proposals do not silently reprioritize the queue.

### 8.3 OPS-06 and QA-05 evidence already on the issues

OPS-06 comments from 2026-11-18 and 2026-12-03 record prerequisite checks: off-host destination absent, recovery key absent, alert recipient absent, `SITE_BACKUP_OFFHOST=off`, `SITE_ALERT_MODE=off`. No transfer, restore, or alert was executed. Next actor: repository owner. This pass did not re-read host env or maintenance process state.

QA-05 has no comments. Packet still says planning only, no implementation claimed. Dependencies QA-01–04 are closed; OPS-06 remains open.

#125 remaining scope is live destination/alert evidence plus recovery objectives. OPS-05 closed as synthetic proof only.

### 8.4 Cards #195

Discovery only. DISC-02 #265 closed. Design PR #501 / archive #502. Proposed route `/finance/cards`. Finance-owned encrypted records. Links existing liabilities; does not replace net worth. Distinguishes debt balance, statement, renewal, benefit, benefit use, unknown, overdue. No issuer feed, no full card numbers, no background notifications in v1. Implementation unselected. No `/finance/cards` in source.

### 8.5 Sidequests #194

Discovery only. DISC-01 #264 closed. Design in `planning/sidequests.md`. Proposed route `/sidequests`. Encrypted vault records. Bundled deck plus user-written ideas. No due dates, streaks, XP, location, or AI. Personality, stamp metaphor, and leading home ritual remain owner choices. Issue body still says “World remains the generated history explorer,” which is stale. No `/sidequests` in source. #194 has one comment (leaf publication) and no later merge-status comment; the body itself records DISC-01 merged.

### 8.6 Closed work that later agents should not reopen as missing product

The suite UX audit #788 (42 findings) is CLOSED. Child fix issues #730–#787 are CLOSED. That does not mean every visual or usability complaint from later redesign audits is gone; it means those GitHub leaves are closed on `main`. This inventory does not re-score visual craft.

---

## 9. Garage #755 and #756–#770

All sixteen issues are **OPEN**, labeled enhancement, updated 2026-12-12. None have comments. None are in the active implementation queue.

**Product.** Private maintenance log and planner. First screen answers: which vehicle needs attention, what triggered it, how to record the work. One owner, multiple vehicles including EVs and incomplete histories. Owner supplies intervals. No diagnostics, VIN lookup, outbound notifications, bank connection, or calendar feed.

**Launch loop (core G01–G07).** Add vehicle → define reminder → update mileage → log visit → see next threshold → correct or Undo → archive sold vehicles.

**Storage proposal.** Lazy web feature at `/garage` in `apps/web/src/app/garage/`. One v2 encrypted `garage_books` record per vehicle via Finance vault capability. Separate Garage owner subset; portable recovery includes Garage. Caps proposed: 12 books, 384 KiB per book. No plaintext vehicle tables. No Town XP or Pixels score.

**Core slices.**

| Issue | Key | Outcome | Requires |
| --- | --- | --- | --- |
| #756 | G01 | Vault collection + recovery policy | None |
| #757 | G02 | Open Garage, add first vehicle | G01 |
| #758 | G03 | Odometer readings and meter replacement | G02 |
| #759 | G04 | Date and distance reminder schedule | G03 |
| #760 | G05 | Multi-task service visit and Undo | G04 |
| #761 | G06 | Fleet overview and history | G05 |
| #762 | G07 | Archive, restore, deliberate remove | G06 |

**Extension slices.**

| Issue | Key | Outcome | Requires |
| --- | --- | --- | --- |
| #763 | G08 | Observations and appointments → confirmed visits | G07 |
| #764 | G09 | Renewal terms and warranty thresholds | G07 |
| #765 | G10 | Tire sets, storage, installed distance | G07 |
| #766 | G11 | Fuel and charging with honest coverage | G07 |
| #767 | G12 | Ownership cost drill-through | G08, G09, G11 |
| #768 | G13 | CSV import with duplicate review and Undo | G07 |
| #769 | G14 | Redacted print/export report | G07 |
| #770 | G15 | Opt-in Hub dates and Quick add into Garage editor | G08, G09 |

Local `planning/garage/` matches the issue text and includes `preview.html`, a throwaway one-vehicle prototype. Untracked; not an implementation. No `apps/web/src/app/garage/` exists. Source search for Garage product code found only Travel parking place names and redesign notes.

Garage is the clearest **new destination** currently specified. It would sit beside Pixels as a vault-backed web feature, not a Town building.

---

## 10. Town, Pixels, workspace, and public-site plans

### 10.1 Selected 2026-11-17 design — largely implemented

From #304 and `planning/product-revamp/design.md`:

- Hub remains practical home.
- Town is 2.5D, direct selection, useful rooms.
- Health includes full workouts and PRs.
- Pixels Day is a memory view, not only a score.
- Photos and notes attach to dates without changing scores.
- World terrain retires after study + redirects.

QA-01–04 closed. QA-05 remains for rollout rehearsal and depends on OPS-06.

`planning/product-revamp/applications.md` still speaks in planned-outcome tense. Treat it as design history unless a row is still absent from routes.

### 10.2 Workspace plan (#93)

Agenda, search, Quick add, settings, and calendar subscriptions are implemented. Parent stays open. Compact Hub is the selected arrival. Hall-owned weekly reflection has one editor and one Hub link (SCENE-07 closed). Parent checklist still shows SCENE-07 unchecked.

### 10.3 Pixels plan

Year and Life stay numerical and accessible. Day expands into named records, photos, and notes. Photos tab is an additional implemented browser. PLACE-07 (#311) remains an open scope tracker. Pixels in-app nav has no Day tab; Day is a destination, not a peer of Year/Life/Photos.

### 10.4 Public portfolio

Shipped and recently touched for phone tap targets (#752), skip-link (#730), Secrets first action (#670), and public bundle (#786). No open public-site product issue. Redesign of public art was out of the 2026-11-17 amendment. In-progress public edits exist only in `/tmp/vivek-site-public-improve`.

### 10.5 Connector surveys vs remaining live risk

PHOTO-01 and NOTE-01 are closed. Later PHOTO/NOTE leaves are closed. `planning/product-revamp/connections.md` still records an earlier Immich survey in which the container was stopped, then a later 2026-12-07 note that a running server reported 3.4.2. This pass did not call Immich or read a note vault. Remaining connector risk is live configuration and reachability, not missing product code.

---

## 11. In-progress worktrees (evidence only)

These trees were inspected only for branch and dirty-file presence. Their diffs are **not** shipped.

| Worktree | Branch | Nature of dirty work |
| --- | --- | --- |
| `/tmp/vivek-hub-shell-ux` | `agent/hub-shell-ux` | Hub, switcher, search, settings shell, ReturnContext |
| `/tmp/vivek-media-improve` | `agent/media-improve` | Media library/detail/calendar/Town projections |
| `/tmp/vivek-site-public-improve` | `agent/site-public-improve` | Public Home/Work/About/Secrets |
| `/tmp/finance-ux-correctness` | `fix/finance-ux-correctness` | Finance accounts, holdings, planning, vault, imports |
| `/tmp/vivek-travel-improve` | `fix/travel-usability` | Travel drafts, PTO, calendar, trip page |
| `/tmp/vivek-town-ux` | `fix/town-pixels-world-health-ux` | Town, Pixels day, Health rooms, study |
| `/tmp/settings-account-ux` | `fix/settings-account-ux` | Account, appearance, calendars, Finance settings |
| `/tmp/vivek-private-a11y` | `fix/private-a11y-empty-focus` | Shell, search, Town, study a11y |
| `/tmp/vivek-dx-docs-ops` | `fix/dx-docs-local-ops` | Docs, Makefile, seed, CI |
| `/tmp/perf-reliability` | `agent/perf-reliability` | Media calendar/summary queries |

Many older `/tmp/ux-*` and `/tmp/mino-*` worktrees are marked prunable. `/tmp/vivek-world-revamp` exists as a prunable worktree on `feat/world-revamp`. None of these had open GitHub PRs at audit time.

The shared checkout’s dirty Site API work is separate from those improve trees.

---

## 12. Duplications, gaps, underserved needs

Inventory-level only. Later agents own visual critique, usability scoring, architecture, research, and opportunity ranking.

### 12.1 Duplicated or overlapping surfaces

| Overlap | Notes |
| --- | --- |
| Hub vs Town rooms | Same Finance/Travel/Media/Health editors reached from dashboard and buildings |
| Health as switcher app vs Town Clinic/Gym | Same rooms; Health is a top-level app whose URLs live under `/town` |
| Media library vs Town Theater/Library/Music/Arcade | Canonical Media records; Town is a styled projection |
| Travel Terminal vs trip detail | Same trips; Terminal is a room presentation |
| `/travel/memories` vs Pixels Day vs Town keepsakes | Three dated views of trips |
| Pixels Day vs `/pixels/photos` vs Home gallery | Photos appear in day, gallery browser, and frames |
| Library concepts vs Obsidian notes | Two knowledge stores; study can open a note |
| Finance liabilities vs proposed Cards | Cards would link liabilities, not replace net worth |
| FEATURES.md vs routes/owners/Hub tests | Feature reference lags photos/notes and still describes a Hub Pixels strip |
| Parent GitHub issues vs closed leaves | Trackers duplicate completed scope |
| `planning/living-world` vs current World | Historical docs describe a retired map |
| Working-tree security docs vs `main` | Dirty tree describes API keys as current |
| Sidequests issue text vs current World | Proposal still describes World as a generated history explorer |

### 12.2 Gaps and missing connections

- No vehicle maintenance product; Finance can store a vehicle as an asset value only.
- No credit-card benefits/renewals product; liabilities are balances only.
- No “things I have not tried” product distinct from habits.
- Search stops at Travel, Media, and unlocked Finance names.
- Hub agenda has no Garage, Health due items, or photo/note memories.
- Hub no longer carries the Pixels year strip that FEATURES still documents.
- Travel costs and Finance ledger meet only through a session link.
- SimpleFIN / live bank feeds absent.
- No historical net-worth series.
- Calendar feeds omit Town, Pixels, photos, notes.
- Public site and private workspace share art tokens; public redesign was out of the workspace amendment.
- Finance origin isolation remains future work; XSS on the shared origin can use an unlocked vault key.
- Site API automation is not on `main`.
- Pixels Day is a first-class memory view without a Pixels tab or switcher section.

### 12.3 Underserved needs visible from the product itself

- Owner cannot answer “which car needs service?” inside the suite.
- Owner cannot see card due dates, annual fees, or unused benefits.
- Owner cannot keep one-off experiences without turning them into habits or trips.
- After unlock, search still cannot find a habit, workout, concept, photo, or note.
- Dated life review requires hopping Pixels, Town, Travel memories, and Media.
- Locked Finance makes Hub and Treasury quiet; that is intentional privacy, and it is also a daily interruption.
- Production recovery and alerting are unproven (OPS-06).
- Connector features depend on owner-supplied Immich/Obsidian configuration that this pass did not re-prove live.
- Life in Pixels requires a Settings detour for birthday.

### 12.4 Possible new experiences (inventory only)

- Garage (#755)
- Cards (#195)
- Sidequests (#194)
- Suite-wide search across remaining owners
- A single dated “today / this day” home that composes existing sources
- Owner automation via API keys (in-progress, uncommitted)
- Distant people/places map (not selected)

How those could evolve is Agent 7’s job. This inventory only records that the suite already has the vault, Hub, Pixels Day, and Town rooms those ideas would have to respect.

---

## 13. Open questions and unverified claims

1. **Live production revision.** Public origin answered, `/api/health` reported ok / database ok / version `2.0.0`, HTML last-modified 2026-12-19. Served git SHA was not exposed. `/health/ready` is not published on the public vhost.
2. **Live Immich.** OPERATIONS.md documents `IMMICH_ALLOWED_ORIGINS` and Settings → Photos. PHOTO evidence used synthetic servers. Current reachability, version, and key are unverified here.
3. **Live Obsidian.** NOTE-04 recorded a read-only fingerprint of a local directory and stated Obsidian is not installed, so `obsidian://open` was not observed as an actual app window.
4. **Parent issue closure.** Should #134, #304, #81, #90, #93, and PLACE/TOWN/HEALTH trackers close now that children and QA-01–04 are closed? Product code says the selected design shipped; GitHub says the parents remain open. QA-05 is the remaining release leaf.
5. **FEATURES.md completeness.** Photos, notes, `/pixels/photos`, and the retired Hub Pixels strip are undocumented or stale in the feature reference.
6. **DATA_MODEL.md.** Still mentions email, password hash, and password reset. Auth is passwordless.
7. **Site API intent.** Working tree implements keys and optional Finance API. No GitHub issue or `planning/` packet was found. Is this selected product scope?
8. **Improvement worktrees.** Uncommitted Hub/Media/Site/Finance/Travel/Town diffs exist off to the side. None are open PRs. Do not treat them as `main`.
9. **Garage preview.** `planning/garage/preview.html` is a design toy, not a product.
10. **QA-05 / OPS-06.** Release readiness is explicitly blocked on external backup destination, recovery key, and alert recipient. Last issue comments say those prerequisites were absent; this pass did not re-check host configuration.
11. **Cards and Sidequests.** Design PRs merged; owner has not selected implementation.
12. **World revamp branch.** `feat/world-revamp` exists locally and is not on `main`. `main` already redirects World.
13. **Browser verification.** This agent inventoried source, docs, GitHub, and public HTTP. It did not walk the signed-in UI.
14. **Private data.** No real vault, trip, health, photo, or note contents were copied into this artifact.
15. **Admin UI.** Not opened in a browser this pass.
16. **Provider keys.** TMDB, RAWG, FlightAware, and map tiles were not live-tested.

---

## 14. Source index for later agents

| Need | Start here |
| --- | --- |
| Shipped behavior | Committed `apps/web/routes.json`, Angular route modules, closed leaves; use `FEATURES.md` with the gaps in §7.2 |
| Owners | Root and nested `AGENTS.md` on **committed** `main` when the working tree is dirty |
| Security | `git show HEAD:docs/SECURITY_MODEL.md`, not the dirty working tree |
| Town / Health | `apps/web/src/app/town/AGENTS.md` |
| Pixels | `apps/web/src/app/pixels/AGENTS.md` |
| Travel | `docs/TRAVEL.md` |
| Media | `docs/MEDIA.md` |
| Remaining queue | `python3 planning/implementation/plan.py list --live` |
| Garage | Issues #755–#770 and untracked `planning/garage/` |
| Cards | #195 and `planning/implementation/cards.md` |
| Sidequests | #194 and `planning/sidequests.md` |
| Design intent | `planning/product-revamp/design.md` |
| Connections | `planning/product-revamp/connections.md` |
| Ops gap | #277, #125, `docs/SRE-FOLLOWUPS.md` |

Issue access: `gh` authenticated as `Vivekpsps3`. Open issues: 45. Closed issues: 349. No open pull requests. Garage #755–#770 fetched in full; they have no comments.

This inventory is the product map. Redesign, visual critique, and opportunity ranking belong to later agents.
