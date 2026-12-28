# Technical architecture audit

Agent 4 — Technical Architecture. Read-only investigation of `/home/vivek/Deployments/vivek-monorepo` on branch `feat/site-api`. No production files were changed.

This document describes the architecture as implemented in the working tree. In-flight Site API work is called out separately where it changes constraints. Claims that were not executed in this pass (live CI, production host, Playwright budget runs) are marked unverified.

## Working tree vs last commit

The checkout is on `feat/site-api`, ahead of `main` (`303564d4`). The working tree has modified and untracked files for owner API keys, Finance API enablement, a derived ledger key, Settings `/settings/keys`, and related docs/tests. Untracked `planning/garage/` is a proposal, not shipped code.

**Last committed `main` (HEAD):** passwordless session cookies, CSRF, server-blind `/api/vault/*`, no owner Bearer keys, no `/api/finance/*` plaintext ledger. HEAD `docs/ARCHITECTURE.md` still mentions optional legacy `API_KEY` / `FINANCE_API_KEY` middleware. HEAD `apps/server/api_key.py` existed and is deleted in the working tree.

**Working tree:** identity-owned Bearer keys, mixed cookie+Bearer rejected, vault/admin/key-management stay session-only, Finance stays server-blind until the owner enables API access. After enable, the server holds a derived ledger key (not the master DEK) and `/api/finance/*` can return decrypted ledger JSON. `/api/vault/*` stays ciphertext. Locking the vault does not disable the API.

A redesign that assumes “the server never decrypts finance” is true for HEAD and for the default working-tree state. It is no longer an absolute invariant once Finance API access is enabled on this branch.

Docs on disk already describe the in-flight API. Treat those paragraphs as working-tree intent, not as merged production behavior.

## System map

One origin, one Angular 21 application, one FastAPI factory, one SQLite file.

```text
Browser
  -> nginx-edge TLS (ops/nginx/site.conf)
  -> 127.0.0.1:8085
  -> uvicorn apps.server.main:production_app --factory
  -> one request session -> /data/site.db
  -> one root web build in dist/web/browser
```

| Surface | Owner | Data plane |
| --- | --- | --- |
| Public portfolio `/`, `/home`, `/work`, `/about`, `/secrets` | `apps/site` | Prerendered public content. No private APIs. |
| Sign-in, Hub, Settings, Town, Pixels, search, admin | `apps/web` | Session + owner-scoped SQL, plus optional unlocked Finance projections |
| Finance `/finance/*` | `apps/finance` | Browser DEK, AES-GCM vault records |
| Travel `/travel/*` | `apps/travel` | Owner-scoped plaintext SQL |
| Media `/media/*` | `apps/media` | Shared catalog + owner journal SQL |
| Identity, DB, CSP, composition | `apps/server` | Users, sessions, Town/World/Pixels projections |
| Shared UI, crypto, dates, money | `packages/` | App-neutral |

Composition rules that a redesign must keep:

- Domain code stays in its app folder.
- Web imports other apps only through `public-api` (and Finance `public-session` only from `apps/web/src/app/platform/session.service.ts`).
- Packages cannot import apps.
- `scripts/check-shared-boundaries.py` fails new cross-owner edges.
- Document paths live in `apps/web/routes.json`. Unknown pages, assets, and APIs stay 404. There is no wildcard shell fallback.

## Frontend architecture

### Angular composition

`apps/web` is the only shipped application (`angular.json` project `web`). Finance and public-site Karma projects exist for tests; they are not separate production bundles.

Root routes (`apps/web/src/app/routes.ts`):

1. Public site children at `''`.
2. Lazy login/signup.
3. `PrivateLayoutComponent` behind `authGuard`, with Hub, Town, Pixels, Settings, Finance, Travel, Media as lazy children.
4. Remaining public site routes.

Finance, Travel, and Media export `Routes` from their `public-api`. Town rooms are lazy `loadComponent` entries under `/town`. Pixels has its own route module. Settings sections come from `settings.registry.ts`; adding a section also requires the `routes.json` alternation.

The private layout owns the app switcher, account menu, global shortcuts (`Ctrl/Meta+K` search), Finance trip-spend start/stop, and dated memory galleries for Home rooms and Terminal. Hub stays alive across `/hub` and `/hub/agenda`. Shell code must not become a second Finance, Travel, or Media store.

Change detection is Zone.js with event coalescing (`provideZoneChangeDetection`). New components are expected to use OnPush. HTTP uses `withFetch` and three interceptors: request policy (12s default timeout; 20s flight lookup; 30s calendar refresh), auth/CSRF, and toast errors.

Public pages prerender (`outputMode: "static"`). Production disables critical-CSS inlining because that injects an `onload` handler forbidden by the script policy. `<base href="/">` is required.

### Lazy loading and bundle shape

A local production build present at `dist/web/browser` (timestamp 25 Dec 2026 18:28; may include working-tree frontend) measured:

| Artifact | Size |
| --- | --- |
| Whole browser output | ~4.5–5.2 MiB uncompressed, 324 files |
| Initial scripts listed by `index.html` | 558,184 bytes raw / 175,658 bytes gzip |
| Largest JS chunk | 267,802 bytes raw / 75,090 gzip |
| Global CSS | 58,542 bytes |
| Town SVG assets in the tree | 63 files under `apps/web/public/town/`, ~356 KiB of SVG in dist |

Angular production budgets: initial warning 650 kB / error 1 MB; any component style warning 40 kB / error 50 kB. Chart.js is loaded with dynamic `import('chart.js/auto')` from Finance chart surfaces. Leaflet is a vendored 145 KiB ES module, dynamically imported by Travel’s map.

Three.js is not a dependency. `package.json` runtime deps are Angular 21, RxJS, Chart.js, tslib, and zone.js.

### Rendering stacks (no WebGL today)

| Surface | Technique | Notes |
| --- | --- | --- |
| Town exterior and rooms | DOM + SVG `<use>`, CSS camera transform, y-down room frame | `library-room.scene.ts` owns paint and pick bounds. Camera scales 1 / 1.5 / 2 / 2.5. Keyboard/list equivalents required. |
| Harbor Rhythm / Memory Shelves | DOM buttons, timers, `requestAnimationFrame` for focus | Not canvas. Sound stays off until enabled. |
| Pixels Year / Life / Day | HTML grid and tables | Year is 12×31 slots. Equivalent tables and keyboard access are required. |
| World | Redirect only | `/town/world` does not mount a renderer. Study UI remains at `/town/library/study`. Engine leftovers (`biomeFor`, `normalizeWeek`) still feed Town keepsakes. |
| Finance charts | Chart.js on `<canvas>` 2d | Shared palette in `packages/ui/src/chart-theme.ts`. Hover tooltips off. Numeric readout required. |
| Travel map | Vendored Leaflet DOM/SVG | Trusted Types compatible. OSM tiles. Textual place list if tiles fail. |
| Media theater / shelves / cabinet | DOM presentation | Saved reads stay database-only. |

Town scene work already has a performance contract in `apps/web/e2e/town-budget.spec.ts`: pan script p95 ≤ 16.7 ms, pan task ≤ 50 ms, lazy gzip delta ≤ 150 KiB vs baseline, art delta ≤ 300 KiB. Those numbers are source-level gates; this audit did not re-run the Playwright budget.

## Backend architecture

`create_app(Settings, Dependencies)` in `apps/server/main.py` is the only factory. Importing the module does not open a database. Engines and sessionmakers belong to the app instance.

Registered surfaces (working tree):

- Identity `/api/auth/*`, account, birthday, admin
- API keys `/api/account/api-keys` (in-flight)
- Finance enable `/api/account/finance-api` (in-flight)
- Finance ledger `/api/finance/*` (in-flight; 403 until enable)
- Vault `/api/vault/*` (session-only ciphertext)
- Market `/api/market/*`
- Immich and notes connectors
- Calendar feeds and saved calendar projection
- Search `/api/search`
- Travel `/travel/api/*`, Media `/media/api/*`
- Town, Pixels, World
- Frontend document handler
- Unknown `/api/*` → 404

Middleware order, outer to inner: security headers, rate limit, CORS, observe.

SQLite: one engine, `foreign_keys=ON`, `busy_timeout=5000`, WAL required at startup. Startup checks schema revision and frontend files; it does not migrate. Offline Alembic under `apps/server/alembic` is the only production schema writer.

Production process: one uvicorn worker (`Dockerfile` CMD `--workers 1`; Compose also sets `--limit-concurrency 100`). In-process rate-limit buckets assume that single worker. Container: non-root 10001, read-only root, 1536 MiB RAM, 2 CPUs, 128 PIDs, tmpfs `/tmp` 64 MiB.

Provider I/O must release the database unit of work first. Ordinary Media saved reads and Travel reads perform no provider IO.

## Shared UI and theming

### Packages

| Package | Role |
| --- | --- |
| `@vivek/ui` | Angular controls, dialogs, toasts, confirm, theme, chart colors, auth guards, return context, Pixels score engine |
| `@vivek/browser` | Dates, money, CSV download, bounded work, PBKDF2/AES-GCM helpers |
| `@vivek/auth` | Session types, challenge signing, username helpers |
| `packages/time` | Server “today” helper |

Generic selectors: `ui-button`, `ui-card`, `ui-input`, `ui-select`, `ui-field`, `ui-page-header`, `ui-section-nav`, `ui-icon`, `ui-empty-state`, `ui-badge`, `ui-skeleton`, `ui-data-table`, `ui-dialog`, `ui-confirm-dialog`, `ui-menu`, `ui-segmented`, `ui-state`.

Shared controls own their component CSS. `packages/ui/kit.css` is public navigation and small utilities, not a second card/button system. `packages/ui/controls.css` covers native control utilities.

### Tokens

Source of truth: `packages/ui/tokens.css`. Coastal day / lamplit navy night. Semantic `--bg`, `--card-bg`, `--text`, `--accent` (`#126963` day), chart `--chart-1`…`--chart-6`, pixel scale, 8–20 px radii, 44 px controls, motion 120/180/240 ms.

Appearance: first visit follows OS; Settings → Appearance offers System / Light / Dark; stored in `suite-theme`. `[data-theme="dark"]` switches the palette. Forced colors, reduced motion, reduced transparency, and increased contrast have token fallbacks. Global CSS also forces `prefers-reduced-motion` animations to ~0 and transitions to `none`.

`docs/DESIGN_GUIDE.md` still lists an older paper palette (`#F6F3EE`, `#0F6E6A`). Implemented tokens and `docs/FRONTEND.md` use the coastal set. A visual redesign should treat `tokens.css` as the live contract and update the design guide in the same change.

Fonts: system sans plus a serif stack for `--font-display`. No webfont download. `--font-display` is reserved for large Hub readouts.

Content width token `--content-max: 1160px`; design guide asks for ~72 rem. Phone tables become labeled cards. Dialogs become bottom sheets.

## Auth, encryption, and data ownership

### Identity and session

Login is passwordless. The browser unwraps a signing key with the vault passphrase and signs a single-use, origin-and-purpose-bound challenge. Success sets HttpOnly `finance_session` and readable `finance_csrf`. Mutating cookie requests send `X-CSRF-Token`. Session lifetime slides (`SESSION_DAYS`, default 7).

Signup is closed unless `AUTH_SIGNUP_MODE` is `open`, `invite`, or `allowlist`. First-run bootstrap creates the first admin. There is no password reset and no admin vault recovery.

Unauthenticated username lookup returns only the signing-key wrap (or a decoy). The vault DEK wrap is available after the session exists.

All private features share this origin and this session. A path such as `/travel` is not a security boundary. CSP reduces XSS execution; it does not isolate the IndexedDB DEK handle from other same-origin script.

### Vault (HEAD and default working tree)

1. Browser generates a random 32-byte DEK and a signing keypair.
2. Both are wrapped with PBKDF2-HMAC-SHA256 (new wraps ≥ 600,000 iterations, ≤ 5,000,000).
3. DEK is imported as a non-extractable AES-GCM `CryptoKey`.
4. Reload persistence: IndexedDB `finance-vault` / `keys` / `dek`, plus `localStorage` presence flag `finance-vault-present`. The raw key is not kept in `localStorage` except for a legacy migration path.
5. Records are schema-v2 AES-GCM with AAD `[collection, client_id, schema, key_version]`. Schema-v1 remains readable and is rewritten locally after unlock.
6. Blind indexes use an HKDF subkey (`finance-blind-index-v1`); lookups also union a legacy HMAC.
7. Server stores wraps, ciphertext, revisions, optional indexes. It never receives the passphrase or unwrapped DEK.
8. Lock and sign-out delete the IndexedDB key, presence flag, and any legacy `finance-dek`. `public-session` starts key removal without loading the vault chunk.
9. Auto-lock default 15 minutes; idle activity is shared across tabs. Remote lock notices clear participating tabs.

Finance collections (browser-owned): transactions, bank accounts, import batches, assets, liabilities, holdings, brokerage accounts, job incomes, fixed expenses, subscriptions, planning profiles, stock-lab scenarios, Immich connection, note connection, frame bindings.

Health collections (also vault, Town-owned): `health_stats`, `health_prs`, `health_workouts`, `town_reviews`. Finance must not decrypt Health names.

Net worth, cashflow, Monte Carlo, and imports run in the browser after unlock. There is no net-worth HTTP endpoint. Transactions never update net worth.

Ticker symbols may be sent to `/api/market` after unlock. Shares, values, and account details stay encrypted. Do not describe holdings as fully server-blind once a refresh has occurred.

### Travel, Media, Town, Pixels, World

These are owner-scoped SQL (or server projections). Travel and Media do not require an unlocked vault. Town Health does. Pixels activity counts omit Finance amounts and names. Search covers Travel and Media SQL only; Finance matches stay in the unlocked browser.

Hub loads Travel/Media/Town summaries independently and calls the Finance facade only when a vault is present. Locked, empty, stale, expired, and unavailable sources stay independent.

### In-flight API keys and Finance API

Working-tree behavior, not merged:

- Keys look like `vk_<kind>_<env>_<keyid>_<secret>`. Stored as HMAC-SHA256 with `SITE_API_KEY_PEPPER`.
- Default mint: account read, Town, Travel, Media, search; 90 days; max 20 keys.
- Mint/rotate need a vault challenge with purpose `api_key_mint` / `api_key_rotate`.
- Bearer writes skip CSRF and do not set a session cookie.
- Mixed cookie and Bearer → `400 mixed_credentials`. Bad Bearer does not fall back to cookie.
- Session-only: admin, vault ciphertext, key management, Finance enable, calendar feed management, Immich, notes, market, most auth, Town game writes, FlightAware secret writes.
- Finance API enable posts a derived ledger key (`HKDF` info `finance-ledger-v1`), not the master DEK. Server wraps that child key with `FINANCE_API_WRAP_SECRET` or a file beside the database.
- Enable re-encrypts ledger collections from the DEK to the ledger key in the browser.
- `/api/finance/*` then decrypts on the server for callers with `finance:read` / `finance:write`. Health, Immich, notes, and frames stay closed.
- `list_plain` loads an entire collection, decrypts every row, then pages in process. That is a new server CPU/memory path if this branch lands.

Until this work merges, production remains the HEAD session-only, server-blind vault.

## APIs and integration points

| Client need | Integration |
| --- | --- |
| Session | `/api/auth/*`, cookie + CSRF |
| Vault CRUD | `GET /api/vault/records`, upsert/delete batches (max 200 records, 512,000 decoded ciphertext bytes each) |
| Recovery | `/api/vault/recovery-snapshot` and staged restore |
| Market | `/api/market`, `/api/market/research/*` |
| Hub cards | Travel/Media/Town summary endpoints with bounded windows |
| Search | `GET /api/search` |
| Town | `/api/town` and room/habit/stamp/quest routes |
| Pixels | `GET /api/pixels`, `GET /api/pixels/day` (plain window max 400 days) |
| World concepts | `/api/world/concepts` |
| Photos/notes | Session-only connectors; keys/paths stay in the vault |
| Calendar feeds | Capability URL `/calendar/feed.ics?token=…` |
| Optional automation | Working-tree Bearer keys |

Cross-app Finance facts that may leave the vault UI:

- Hub net-worth snapshot after unlock
- Town Treasury weeks-kept (budget kept, not amounts of individual transactions)
- Travel trip-spend registry: id, cents, date, category for one linked posting
- Pixels Finance joins stay unavailable when locked

A redesign must not widen those projections.

Public site `/secrets` is a browser-only ECDH demo. It is not the Finance vault.

## Testing and quality constraints

Required gates are listed in root `AGENTS.md` and `docs/QUALITY.md`. A redesign that touches UI, routes, or shared CSS must keep:

- `make test-fast` (doc paths, blame SHAs, shared boundaries, script tests, e2e discovery)
- Python lint/typecheck and four coverage floors: Finance 81.03%, Travel 80.41%, Media 68.70%, Server 61.53%
- Three Karma suites with loaded-source floors (Finance 60/48.3/56/62, site 61/47/55/63, web 60/52/56/62)
- Playwright for Finance, Travel, Media, Town/Pixels/World
- ESLint/Ruff/mypy/suppression ratchets in `quality/`
- Route parity against `routes.json`
- CSP/Trusted Types browser probes
- Town budget journey if Town visuals change

`make test` does not run Playwright. Screen changes still need the matching Playwright command.

Karma coverage is loaded-source only, not whole-app proof. Python coverage is statements, not branches.

New routes need: Angular route, `routes.json`, examples, switcher/pin allowlist if applicable, and document-handler classification. Settings sections need a registry entry.

Visual work that changes Town paint/hit testing must keep the shared y-down frame. Pixels must keep equivalent tables. Charts must keep nearby numbers and no hover-only values.

## Performance and dependency constraints

### Runtime

- One process, one SQLite writer. Extra workers are an explicit capacity question (`docs/SRE-FOLLOWUPS.md`).
- Town `GET /api/town` has a perf test: 200 habits, three years of check-ins, p50 budget 600 ms, with a forced check-in index hint.
- Vault list is unpaginated: unlock downloads every owner record, then decrypts Finance-owned rows sequentially in `loadStore`. Large ledgers cost network, decrypt time, and memory. Recovery caps at 10,000 records / 24 MiB ciphertext.
- Finance UI pages Activity at 100 rows, but totals and charts use the full in-memory ledger.
- Media library pages in SQL (typical limit 24–50, max 100).
- Monte Carlo is client-side, 100–5,000 paths, horizon ≤ 60, fan chart samples ≤ 500 paths.
- Edge: 20 req/s per IP, 40 connections, 10 MiB body, 60 s send timeout.
- App HTTP client default timeout 12 s.

### Frontend cost

- Initial gzip ~176 KiB in the measured dist; budget error is 1 MB initial.
- Zone.js patches async work. A continuous `requestAnimationFrame` loop on the Angular zone will trigger change detection unless run outside the zone.
- Town already pauses ambience when hidden, offscreen, reduced-motion, or decoration-off.
- Chart.js `chart.js/auto` is a large lazy chunk; keep it off the initial path.
- Leaflet is lazy and vendored; do not replace it with a CDN build (CSP `script-src` is nonce + strict-dynamic, `connect-src 'self'`).

### What Three.js would hit

Verified constraints, not a recommendation to add it:

- No current Three.js/WebGL scene. Adding `three` is a new production dependency, lockfile change, and monthly pin review.
- Bundle: a typical Three.js build is hundreds of KiB gzip. It must be lazy, route-scoped, and kept out of the initial 650 kB/1 MB budget. Town’s lazy gzip delta budget is 150 KiB versus its recorded baseline.
- CSP: scripts must be same-origin hashed chunks. No CDN. `worker-src 'self'` is allowed on documents, so a same-origin worker is possible; API responses set `worker-src 'none'`. `unsafe-eval` is forbidden. Some Three.js loaders or shader paths that eval would fail.
- Trusted Types: loaders that assign HTML or use disallowed sinks will fail the Finance/package sink scan and browser probes.
- `img-src` on private documents is an allowlist (self, data, OSM, TMDB, and other artwork hosts). Remote WebGL textures from arbitrary CDNs will not load.
- `connect-src 'self'` blocks fetching models or HDRIs from other origins.
- Memory: site container is capped at 1536 MiB for the whole Python+static process, not the browser. Browser GPU memory is unconstrained by Compose but Town already budgets frame time.
- Accessibility: Town and Pixels require keyboard/list or table equivalents. A canvas-only scene would fail existing product rules.
- Reduced motion: global CSS and Town scene appearance already stop decorative motion.

Canvas 2d is already used by Chart.js. A 2d visualization can land with less CSP and dependency cost than WebGL.

## Safe insertion points for visual ambition

These are places a redesign can change presentation without moving data ownership or security boundaries.

### Lowest risk: tokens, layout, shared controls

- `packages/ui/tokens.css`, `kit.css`, `controls.css`, and shared component CSS.
- Shell chrome in `private-layout` and public `site-layout`.
- Theme already supports light/dark/system, reduced motion, reduced transparency, forced colors.
- Keep 44 px targets, visible focus, opaque overlay labels during motion, and shared frame-shadow tokens.

A token-level restyle can change the whole suite if consumers keep using semantic variables. Do not fork a second palette in an app stylesheet.

### Public site

Prerendered, no private APIs, stricter image policy (`'self' data:`). Strong candidate for richer public visual design, illustration, and motion, provided public/private transitions still do a document navigation when CSP changes. Do not load Hub/Finance/Travel/Media data onto public pages.

### Town / rooms / Harbor Rhythm

Existing insertion point for ambitious scene work: SVG/DOM camera, districts, rooms, cosmetics, season/day/weather attributes. Safe upgrades: richer SVG, CSS lighting, camera, decorative layers that honor `data-motion`, `data-decoration`, and reduced motion. Keep hit testing on `library-room.scene.ts`. Keep list/keyboard access.

A WebGL Town would be a new renderer beside that frame, not a silent replacement. It would need the budget journey, equivalent controls, and CSP-safe assets.

### Pixels

Year/Life/Day are already visual. Safe: denser grids, color scales from `--pixel-*`, posters, photo grids. Keep tables, URL day selection, and independent source states.

### Finance presentation rooms

Accounts hall, Treasury gallery, and Planning study already hide amounts until a record is opened and clear on lock. Visual redesign can restyle these rooms if they keep reading published Finance views and do not create a second ledger. Charts should stay on Chart.js + shared theme unless a replacement still exposes numeric summaries and drilldown links.

Monte Carlo fan charts are speculative client viz. Richer path drawing is possible after unlock; it must not persist runs or send plaintext to the server.

### Travel Terminal and map

Terminal hall, postcards, and Leaflet map are the Travel visual surfaces. Map changes must keep the vendored Trusted Types adaptation, textual fallback, and OSM referrer policy. Terminal models are samples and must not write trip state.

### Media theater, shelves, cabinet, music bar

These are already spatial presentations over saved SQL. Cover art uses the CSP image allowlist. Saved reads must stay provider-free.

### Hub and search

Composition surfaces. Visual hierarchy can change. They must keep independent source states and must not decrypt Finance when locked.

### New lazy feature (Garage pattern)

`planning/garage/architecture.md` shows the accepted shape for a new private app: lazy web feature, `routes.json`, vault collection via `openVaultRecords`, lock clearing, no Town coupling. That is the insertion point for a new product area. It is not implemented.

### What should stay visually quiet

Sign-in, vault unlock, recovery, admin, and Settings security. Those flows carry passphrase and key material. Decorative capture around passphrase fields increases shoulder-surfing and screenshot risk.

## Abstractions to preserve

1. **One factory, one database, one session.** Do not add a second FastAPI app or a second SQLite file for a visual feature.
2. **Public APIs per app.** Shell composes; domains own stores and math.
3. **Vault lifecycle.** `VaultService`, encrypted store, persistence, lock service, `public-session` cleanup, generation checks after every await.
4. **Collection policy.** Server `COLLECTION_POLICY` is the recovery membership list. New encrypted collections join that contract.
5. **Finance data planes.** Balance sheet, ledger, recurring cashflow, and planning stay separate. Net worth stays client-computed from the balance sheet.
6. **Published Finance views.** `FinanceService` projections; Treasury/hall/study read them.
7. **Town server clock and XP rules.** Client scenes display; they do not invent stamps or habit credit.
8. **Pixels score engine** in `packages/ui/pixels/pixels-score.ts`.
9. **Scene frame** in `library-room.scene.ts` for paint and pick.
10. **Shared UI and tokens.** New buttons/dialogs/tables go through `@vivek/ui`.
11. **ReturnContext** for owner-bound vault and Town returns.
12. **Bounded work** (`openBoundedWork`, `mayPublish`) for async publication.
13. **Route manifest** as the document authority.
14. **CSP nonce rewrite** only on shells marked `x-csp-shell`.
15. **Provider boundary.** Saved GET handlers do not call TMDB, Nominatim, FlightAware, Immich, or yfinance.

## Decisions that constrain product quality

These are real constraints, not style preferences.

1. **Shared origin.** Finance, Travel, Media, Town, and the public site share one origin. Visual richness on any private page runs in the same JS world as the vault key handle.
2. **Strict CSP and Trusted Types.** No inline script, no `unsafe-eval`, no HTML sinks, no CDN libraries, limited image hosts, `connect-src 'self'`.
3. **Server-blind Finance by default.** The server cannot compute finance charts, search amounts, or render net worth. All money visualization is client-side after unlock.
4. **Unlock cost.** Full-vault download and sequential decrypt. A heavier Finance home cannot assume cheap incremental queries.
5. **No stored net-worth history.** History charts would need a new encrypted collection or a derived client series; they cannot be a SQL time series of plaintext balances.
6. **Chart rules.** No hover tooltips; values must exist beside the chart; cashflow is one series; category totals use the full ledger.
7. **Town/Pixels accessibility.** Scenes need equivalent lists/tables and keyboard access. Decorative canvas cannot be the only path.
8. **Route allowlist.** A new URL that is missing from `routes.json` 404s on refresh.
9. **Quality ratchets and coverage floors.** Large visual rewrites still need tests; deleting tests to “simplify” is forbidden by repo guidance.
10. **Single worker SQLite.** Server-side animation backends, fan-out rendering, or per-request decrypt of whole ledgers will contend with the rest of the site.
11. **Read-only container and 1.5 GiB cap.** No runtime download of models or shader caches onto the container filesystem except `/tmp` and `/data`.
12. **Design-guide drift.** Shipping a restyle against the stale paper palette in `DESIGN_GUIDE.md` would fight the live tokens.
13. **World renderer is gone.** Reintroducing a World map is a product decision; `/town/world` currently redirects.
14. **In-flight Finance API.** If merged, enabling API access makes ledger plaintext available to the server and to scoped keys. A redesign must not treat that as the default browser path, and must not send vault UI traffic through `/api/finance/*`.
15. **Documentation vs HEAD.** Working-tree docs describe API keys as active. Production architecture remains HEAD until merge and deploy.

## Risks for a redesign

| Risk | Why it matters |
| --- | --- |
| XSS surface grows with richer DOM/canvas code | Same-origin script can use the IndexedDB DEK handle and hook the passphrase field. |
| CSP regressions | A single `innerHTML`, CDN script, or un-nonced style can break private navigation for the whole suite. |
| Bundle budget breach | Three.js, extra fonts, or un-lazy Chart.js/Leaflet on the shell will hit the 1 MB initial error or Town lazy delta. |
| Main-thread jank | Zone.js + Angular CD + rAF scenes can miss the Town 16.7 ms pan budget and hurt low-end phones. |
| Privacy leaks in “pretty” Hub/Town | Showing merchants, tickers, or health values in a scene expands the current projection contracts. |
| Lock races | Animated rooms that keep decrypted amounts after lock violate the vault lifecycle. |
| Second stores | A visualization cache of transactions or trips will drift from the owning service. |
| Route/manifest misses | Deep links and refresh 404. |
| Test and a11y debt | Screenshot-only verification misses keyboard, reduced motion, and forced colors. |
| In-flight branch | Building a redesign on `feat/site-api` mixes unmerged auth/crypto changes with visual work. |
| Doc/token mismatch | Restyling from `DESIGN_GUIDE.md` colors will not match production CSS. |
| Finance API enable path | Re-encrypting the ledger on enable is a long client loop over every ledger row; UI must not start that as a side effect of a visual setting. |
| Public prerender | Client-only visual state on `/` can hydrate incorrectly or call private APIs. |
| Map/tile policy | New imagery hosts need CSP allowlist changes and tests. |

## Unverified in this pass

- Live CI, coverage runs, and Playwright budget results on this working tree.
- Production host headers, nginx vhost drift, and current deployed SHA.
- Exact gzip cost of adding Three.js (library not present; estimate only).
- Whether `dist/web/browser` was built from this exact working tree or an earlier dirty state. Sizes are from the files on disk at audit time.
- Runtime behavior of in-flight `/api/finance/*` beyond reading the new modules.
- HEAD `api_key.py` implementation details (file deleted in the working tree; not re-read here).

## Implications for later redesign work

Visual ambition can land cleanly if it stays inside existing owners: tokens and shared UI for the suite chrome; SVG/DOM scenes for Town; Chart.js for Finance numbers; Leaflet for Travel maps; DOM theaters for Media; prerendered public pages for the portfolio.

Three.js is feasible only as a lazy, same-origin, CSP-safe, accessible enhancement on a scene route, with new budget tests. It is a poor fit for the initial shell, public prerender, or Finance unlock path.

The hard blockers are security and ownership invariants: vault lock clearing, server-blind default, CSP/Trusted Types, route manifest, shared-boundary imports, and quality gates. The in-flight Site API branch is an additional blocker for any work that assumes a frozen auth or encryption model.
