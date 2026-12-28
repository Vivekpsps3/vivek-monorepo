# Technical and graphics architecture

Agent 5 — Technical and Graphics Architecture. Revised 25 Dec 2026 after owner direction. Read-only investigation of `/home/vivek/Deployments/vivek-monorepo`. Production files were not changed. Three.js was not added to the product.

This document is the graphics-facing architecture map for a later redesign. It records how the suite currently renders, themes, animates, stores private data, and budgets performance. It then names how a design system, motion, SVG/CSS, Three.js/WebGL, visualizations, layout, adaptive quality, transitions, shared assets, and mobile interaction can land without giving up security, privacy, reliability, or measured performance.

Owner stance for this revision: treat existing architectural constraints as engineering problems to solve. Preserve vault lock clearing, Trusted Types, CSP, encrypted data ownership, and existing refresh guarantees. Respect current quality gates during implementation. Propose budget revisions only where a limit is arbitrary and blocks valuable work, after measurement. Three.js is desired.

Claims that were not executed in this pass (live CI, production host, Playwright budget runs, GPU profiling, browser CSP on `/town`) are marked unverified.

---

## 0. How to read constraints

Two kinds of limit appear below. Mixing them is how a redesign gets smaller than it needs to be.

**Genuine limitations** are facts about the product, the browser, or the threat model. They stay true even if taste changes. Examples: one origin shares a JS world with the IndexedDB DEK handle; lock must drop decrypted paint immediately; documents have no `unsafe-eval`; unknown URLs 404; Finance math is client-side until the owner enables the in-flight Finance API; a canvas-only Town would fail existing keyboard and list rules.

**Reconsiderable preferences** are current implementation choices, recorded baselines, or incomplete wiring. They can change if the redesign measures the cost and keeps the genuine limitations. Examples: SVG/DOM as the only Town renderer; Town/Pixels classified as portfolio for `img-src`; 150 KiB Town lazy gzip delta recorded against a 2026 SVG baseline; no layout primitives; no Three.js dependency; JSON 404 body; Chart.js tooltip inconsistency.

CSP, lock, Trusted Types, and budgets are solvable engineering constraints. They are not a reason to keep the visual system small.

---

## 1. Working tree vs committed main

The checkout is **not a clean `main`**. Uncommitted work was inspected and left untouched.

| Fact | Value |
| --- | --- |
| Branch | `feat/site-api` |
| HEAD | `303564d4` — same commit as local `main` and `origin/main` (Merge PR #797) |
| Dirty tree | 52 modified files, 527 insertions, 140 deletions, plus untracked Site API / Finance API files |
| Untracked product work | API key identity, Finance enable/ledger routers, ledger crypto, Settings keys UI, Alembic `site_api_keys_v1`, tests |
| Untracked other | `planning/garage/` proposal docs; this `redesign/` folder |
| Production | Merge is not deployment. Live host, TLS, and served revision were not inspected |

**Implemented** means present on committed `main` `303564d4`. **Proposed** means dirty working-tree code, planning packets, or uncommitted worktrees.

A local production bundle exists at `dist/web/browser`. Bundle sizes below are from those files. Whether that dist matches this exact dirty tree is unverified.

### What `feat/site-api` currently changes

This is uncommitted work. Do not reset, stash, discard, or fold it into a visual redesign.

**Identity and request auth.** Working tree deletes `apps/server/api_key.py` (the old optional `X-API-Key` / `API_KEY` middleware) and adds owner Bearer keys in `apps/server/identity/api_keys.py`. `apps/server/auth.py` accepts either the session cookie or `Authorization: Bearer`. Mixed cookie and Bearer on one request is rejected. A bad Bearer never falls back to the cookie. Session-only paths include `/api/admin`, `/api/vault`, API key management, Finance API enable, Immich, notes vault, market, and selected Town writes. `/api/finance/*` needs `finance:read` or `finance:write`.

**Finance API.** Untracked `apps/finance/backend/routers/finance_enable.py` (`/api/account/finance-api`) and `finance_api.py` (`/api/finance/*`). Until enable, ledger routes return 403 `finance_api_disabled`. Enable posts a derived ledger key; the browser re-encrypts ledger collections from the master DEK to that child key (`finance-api-enable.ts`). After enable, the server holds the derived key and can return decrypted ledger JSON. Locking the vault does not disable the API. Health, Immich, notes, and frames stay closed. `/api/vault/*` stays ciphertext.

**Settings UI.** `settings.registry.ts` and `routes.json` add `/settings/keys`. Untracked `keys-section.component.*`. Dirty `docs/SECURITY_MODEL.md` already describes keys and Finance API enable as current. On committed `main` those sentences are absent.

**Ops and tests.** `.env.example` and `compose.yml` add `SITE_API_KEY_PEPPER` and `FINANCE_API_WRAP_SECRET`. Many Town/server tests have small auth-fixture edits. `scripts/check-shared-boundaries.py` and `scripts/coverage-gate.sh` also changed.

**HEAD still ships** passwordless session auth, server-blind Finance, and `/api/vault/*` as the Finance storage path. Visual work should not freeze auth or encryption assumptions on this dirty branch. Vault UI traffic should keep using `/api/vault/*`.

---

## 2. Isolated worktree for the eventual redesign

Do the redesign on a separate worktree and branch. Leave this checkout on `feat/site-api` with its uncommitted Site API work intact.

Recommended shape, when implementation is authorized:

```text
git worktree add -b feat/visual-redesign /path/to/vivek-visual-redesign 303564d4
```

Start from committed `303564d4` unless the owner first lands Site API. If Site API lands on `main` before redesign implementation, rebase or recreate the worktree from that new `main`. Do not develop the visual system on top of the dirty `feat/site-api` files. Do not use `git reset`, `checkout`, `stash`, or `clean` on this checkout to “make room.”

Many `/tmp/vivek-*`, `/tmp/ux-*`, and `/tmp/mino-*` worktrees already exist. Several are marked prunable. Treat those as unrelated local copies, not as the redesign home.

---

## 3. System map

One origin, one Angular 21 application, one FastAPI factory, one SQLite file.

```text
Browser
  -> nginx-edge TLS (ops/nginx/site.conf)
  -> 127.0.0.1:8085
  -> uvicorn apps.server.main:production_app --factory --workers 1
  -> one request session -> /data/site.db
  -> one root web build in dist/web/browser
```

| Surface | Owner | Rendering | Data plane |
| --- | --- | --- | --- |
| Public portfolio `/`, `/home`, `/work`, `/about`, `/secrets` | `apps/site` | Prerendered HTML, shared tokens | Public content. No private APIs |
| Sign-in, Hub, Settings, Town, Pixels, search, admin | `apps/web` | Angular CSR shell `index.csr.html` | Session + owner-scoped SQL, plus optional unlocked Finance projections |
| Finance `/finance/*` | `apps/finance` | Angular + Chart.js canvas 2d | Browser DEK, AES-GCM vault records |
| Travel `/travel/*` | `apps/travel` | Angular + vendored Leaflet DOM/SVG | Owner-scoped plaintext SQL |
| Media `/media/*` | `apps/media` | DOM theaters, shelves, cabinets | Shared catalog + owner journal SQL |
| Identity, DB, CSP, composition | `apps/server` | Document handler + headers | Users, sessions, Town/World/Pixels projections |
| Shared UI, crypto, dates, money | `packages/` | Tokens, controls, chart colors | App-neutral |

Composition rules that remain genuine:

- Domain code stays in its app folder.
- Web imports other apps only through `public-api` (Finance `public-session` only from `apps/web/src/app/platform/session.service.ts`).
- Packages cannot import apps.
- `scripts/check-shared-boundaries.py` fails new cross-owner edges.
- Document paths live in `apps/web/routes.json`. Unknown pages, assets, and APIs stay 404. There is no wildcard shell fallback.
- Public prerenders: `''`, `home`, `work`, `about`, `secrets`. Everything else private is client-rendered.

```text
Public portfolio  ->  /auth/login  ->  Hub
                                     |- Finance (vault unlock)
                                     |- Travel / Media (session; vault optional)
                                     |- Town + Health (Health needs vault)
                                     |- Pixels (Year / Day / Life / Photos)
                                     `- Settings / Admin
```

A new graphics route still needs a `routes.json` entry. That is a genuine document-authority rule. Adding the path is ordinary work.

---

## 4. Frontend architecture

### Angular composition

`apps/web` is the only shipped application (`angular.json` project `web`). Finance and public-site Karma projects exist for tests; they are not separate production bundles.

Root routes (`apps/web/src/app/routes.ts`) already lazy-load:

1. Public site children at `''`.
2. Login/signup via `loadComponent`.
3. `PrivateLayoutComponent` behind `authGuard`, with Hub, Town, Pixels, Settings, Finance, Travel, Media as lazy children.
4. Remaining public site routes.

Town rooms are lazy `loadComponent` entries under `/town`. Pixels has its own route module. Settings sections come from `settings.registry.ts`; adding a section also requires the `routes.json` alternation.

This lazy graph is the insertion point for Three.js. Chart.js already uses dynamic `import('chart.js/auto')` from Finance chart surfaces. Travel dynamically imports vendored `leaflet.mjs`. Town audio loads `scene-sound` only after Play (`scene-audio.ts`). Finance vault modules load through `lockFinance` / `public-api` dynamic import. A Three.js scene should follow the same pattern: route or gesture first, library second.

The private layout owns the app switcher, account menu, global shortcuts (`Ctrl/Meta+K` search), Finance trip-spend start/stop, and dated memory galleries for Home rooms and Terminal. Hub stays alive across `/hub` and `/hub/agenda`. Shell code must not become a second Finance, Travel, or Media store.

Change detection is Zone.js with event coalescing (`provideZoneChangeDetection({ eventCoalescing: true })`). New components are expected to use OnPush. HTTP uses `withFetch` and three interceptors: request policy (12s default timeout; 20s flight lookup; 30s calendar refresh), auth/CSRF, and toast errors.

`provideClientHydration()` is on. Public pages prerender (`outputMode: "static"`). Production disables critical-CSS inlining because that injects an `onload` handler forbidden by the script policy. `<base href="/">` is required.

`@angular/animations` is in the lockfile as a transitive Angular package. The app does not call `provideAnimations`. Motion today is CSS. There is no View Transitions API usage and no `withViewTransitions()`. Those are preferences. A redesign may add route motion if lock, focus, and CSP still hold.

### Shared packages

| Package | Role |
| --- | --- |
| `@vivek/ui` | Angular controls, dialogs, toasts, confirm, theme, chart colors, auth guards, return context, Pixels score engine |
| `@vivek/browser` | Dates, money, CSV download, bounded work, PBKDF2/AES-GCM helpers |
| `@vivek/auth` | Session types, challenge signing, username helpers |
| `packages/time` | Server “today” helper |

Generic selectors: `ui-button`, `ui-card`, `ui-input`, `ui-select`, `ui-field`, `ui-page-header`, `ui-section-nav`, `ui-icon`, `ui-empty-state`, `ui-badge`, `ui-skeleton`, `ui-data-table`, `ui-dialog`, `ui-confirm-dialog`, `ui-menu`, `ui-segmented`, `ui-state`.

Shared controls own their component CSS. `packages/ui/kit.css` is public navigation and small utilities. `packages/ui/controls.css` covers native control utilities. Global tokens live in `packages/ui/tokens.css`.

This is a **partial design system**: tokens, a control kit, and interaction contracts exist. Town, Media theaters, Finance rooms, and Travel Terminal each keep local presentation CSS. Several Town surfaces still invent local `.action` buttons instead of `ui-button`. Completing the system is a redesign opportunity, not a frozen preference.

### Runtime dependencies

Root `package.json` production dependencies: Angular 21.2, RxJS 7.8, Chart.js 4.5.1, tslib, zone.js 0.15.

Leaflet is **not** an npm dependency. Travel vendors `apps/travel/frontend/vendor/leaflet.mjs` (147,548 bytes raw / ~42 KiB gzip) plus CSS.

Three.js is absent from the app (`node_modules/three` missing; not in `package.json`). Adding it later is a new production dependency, lockfile change, and pin review. That is ordinary dependency work. Isolated measurement used `three@0.188.0` under `redesign/experiments/three-feasibility/` only.

---

## 5. Rendering stack

There is **no WebGL scene** in the product today. That is a current preference, not a platform limit. The browser, Angular lazy routes, and canvas already support WebGL. CSP and budgets constrain how it is introduced.

| Surface | Technique | Owner / notes |
| --- | --- | --- |
| Town exterior | DOM + SVG `<use>` of `/town/exterior/landmarks.svg` and `coast.svg`, CSS camera `transform`, y-down 1000×640 frame | `town-exterior.component.*`, `library-room.scene.ts`. Camera scales 1 / 1.5 / 2 / 2.5. Pointer pan with 8px tap slop. Keyboard/list equivalents required |
| Town lots / Hub tile | `<img src="/town/{id}.svg">` stage sprites | `town-sprites.ts`. 29 stage SVGs at `apps/web/public/town/*.svg` |
| Town rooms (Library, Hall, Home) | Positioned `<img>` SVG layers, CSS camera, `color-scheme` on images so SVG `prefers-color-scheme` palettes follow the suite theme | `library-room.assets.ts`, hall/home assets. Paint and pick share `library-room.scene.ts` |
| Home cosmetics | Day/night SVG pairs under `/town/cosmetics/` | Catalog in `cosmetic-catalog.ts`. 12 starters + 12 shop items |
| Harbor Rhythm / Memory Shelves | DOM buttons, timers, `requestAnimationFrame` for focus | Not canvas. Sound stays off until enabled. `scene-audio.ts` lazy-loads the tone module |
| Pixels Year / Life / Day | HTML grid and tables | Year is 12×31 slots. Equivalent tables and keyboard access required. Container queries on Year |
| Pixels Photos / Town memory frames | Same-origin `/api/photos/immich/thumbnail` → `data:` URLs | Vault + Immich. Atlas previews stay text and never request thumbnails |
| Health history | Inline SVG polyline sparkline + numeric list | `health-sparkline`. No Chart.js |
| Finance charts | Chart.js on `<canvas>` 2d via `import('chart.js/auto')` | Shared palette in `packages/ui/src/chart-theme.ts`. Nearby numbers required |
| Finance rooms | CSS material scenes (hall drawers, gallery plaques, study) | Read published Finance views. Amounts hide until a record opens. Lock clears digits |
| Travel map | Vendored Leaflet DOM/SVG | Trusted Types compatible. OSM tiles. Textual place list if tiles fail |
| Travel Terminal / memories | DOM hall and trip cards | Terminal models are samples and must not write trip state |
| Media theater / shelves / cabinet / music bar | DOM presentation + allowlisted artwork `<img>` | Saved reads stay database-only. Missing art falls back to title text |
| Public site | Prerendered editorial HTML, shared tokens, kit nav | `img-src 'self' data:` |
| World | Redirect only | `/town/world` does not mount a renderer. 23 leftover SVGs remain under `apps/web/public/world/` |

Town scene work already has a performance contract in `apps/web/e2e/town-budget.spec.ts`:

- Pan script p95 ≤ 16.7 ms
- Pan task ≤ 50 ms
- Lazy gzip delta ≤ 150 KiB vs recorded baseline (`BASELINE_LAZY_GZIP = 13_119`, `BASELINE_ROUTE_GZIP = 197_963`)
- Art delta ≤ 300 KiB vs `BASELINE_ART_BYTES = 60_740`

Those numbers are source-level gates. This audit did not re-run the Playwright budget. Current dist Town component chunk `chunk-TTVMHPLE.js` is 26,405 gzip, already 13,286 above the recorded lazy baseline.

Town already pauses ambience when hidden, offscreen, reduced-motion, or decoration-off (`data-ambience`, `data-hidden`, `data-motion`, `data-decoration` in `town-exterior.component.ts`). That is the existing adaptive-quality hook and the right place to hang a WebGL quality ladder.

SVG/DOM Town is a successful authored renderer. It can remain the accessible default while a Three.js camera or room enhancement loads beside it. Replacing the SVG scene is a product decision, not a requirement of adding Three.js.

---

## 6. Tokens, theming, and the current design system

### Live tokens

Source of truth: `packages/ui/tokens.css`.

Coastal day: ivory paper `#f7f1e5` / `#fff9ed`, navy ink `#182e40`, sea-glass teal `#126963`, coral, brass, wood.

Lamplit night: navy canvas `#101f2b`, ivory ink, teal `#91d0c3`.

Semantic tokens: `--bg`, `--card-bg`, `--surface-2`, `--text`, `--text-secondary`, `--text-tertiary`, `--accent`, `--accent-fill`, `--on-accent`, status colors, chart `--chart-1`…`--chart-6`, pixel scale `--pixel-0`…`--pixel-4`, `--pixel-lived`, `--pixel-future`, `--pixel-ring`, `--pixel-plan`.

Layout tokens: `--space-1`…`--space-16`, `--content-max: 1160px`, `--gutter`, `--header-h` 72px (64px at ≤640px), `--control-h: 44px`, radii 8–20px.

Type: system sans plus a serif stack for `--font-display` / `--font-serif`. No webfont download. `--font-display` is reserved for large Hub readouts. Money uses tabular nums. A webfont is possible if it is same-origin (`font-src 'self'`) and measured against the initial budget.

Motion tokens already exist: `--motion-fast: 120ms`, `--motion-base: 180ms`, `--motion-slow: 240ms`, `--ease-standard`, `--ease-emphasized`. `prefers-reduced-motion` zeros those durations. Global `apps/web/src/styles.css` also forces animation duration to 0.01ms and `transition: none`.

Forced colors, reduced transparency, and increased contrast have token fallbacks. `packages/ui/contrast.test.mjs` checks token contrast.

### Appearance

First visit follows the OS. Settings → Appearance offers System / Light / Dark. Choice is stored in `suite-theme`, with legacy app keys (`ft-theme`, `vw-theme`) read during migration. `[data-theme="dark"]` switches the palette.

`ThemeService` applies the theme when Angular constructs. The production shell is `apps/web/src/index.html`, which has **no blocking theme script**. Built `index.csr.html` and public prerenders also have no `data-theme` before JS. `apps/site/src/index.html` contains a blocking theme script, but `angular.json` uses the web index, and the built public HTML does not include that script. `docs/DESIGN_GUIDE.md` says the choice is applied before first paint. The live private shell does not do that. A redesign that adds richer first paint should treat this as a real flash-of-wrong-theme risk. Any blocking script must receive the CSP nonce. That is solvable: the document handler already rewrites nonces onto shells marked `x-csp-shell` (`apps/server/frontend.py`, `security_headers.py`).

### Documentation drift

`docs/DESIGN_GUIDE.md` still lists an older paper palette (`#F6F3EE`, `#0F6E6A`, dark `#141311`). Implemented tokens and `docs/FRONTEND.md` use the coastal set. Treat `tokens.css` as the live contract and update the design guide in the same change.

### Token gaps that already leak into Town CSS

Town stylesheets widely use `var(--text-muted)`. That custom property is **not defined** in `tokens.css` or any other CSS file in the repo. Browsers ignore the invalid value and inherit `--text`. Muted Town labels therefore do not actually mute.

Travel PTO charts hardcode `--series-2: #7c3aed` / `#a78bfa` instead of `--chart-*`.

Town exterior keeps a second, scene-local palette (`--sea`, `--masonry`, `--roof`, …) with day/night/season overrides. Scene paint should not be forced through UI chrome tokens. A Three.js scene can read the same art tokens at boot and on theme change.

### What the kit does not yet own

- No layout primitive beyond `.page`, `--content-max`, `--gutter`, and a few grids.
- No shared stack/cluster/sidebar primitives.
- Icon set is a closed 32-name union in `ui-icon`. Town/Media illustration is separate SVG art.
- No illustration component. Town art is URL + `<img>` / `<use>`.
- Dialogs become bottom sheets at ≤768px and track visual viewport. Preserve.
- Compact tables become labeled cards at ≤768px. Preserve.

These gaps are unfinished design-system work. They do not block a more ambitious visual language.

---

## 7. Motion today

Motion is fragmented CSS, not a system.

| Kind | Where | Duration / behavior |
| --- | --- | --- |
| Tokenized control transitions | `ui-button`, inputs, table rows | `--motion-fast` + `--ease-standard` |
| Overlay entrance | `ui-dialog` (`ui-dialog-in`), suite menus (`suite-menu-in`), toasts (`toast-enter`) | 180–240ms; reduced-motion disables |
| Page fade keyframes | `styles.css` `@keyframes page-fade` | Present; not a router transition system |
| Town stage swap | `town-lot` keeps previous sprite 240ms | Skipped when reduced motion |
| Town idle mark | CSS `scene-idle` 4.8s alternate | Only when `data-ambience="live"` |
| Chart.js animation | Finance charts | Disabled when `prefersReducedMotion()` |
| Leaflet zoom/fade | Travel map | Disabled when reduced motion |
| Skeleton shimmer | `ui-skeleton` | Town disables shimmer on its static skeletons |
| Minigames | Harbor Rhythm / Memory Shelves | `data-motion="reduce"` plus reduced-motion CSS |

Town has `SceneAppearanceService` (`apps/web/src/app/platform/scene-appearance.service.ts`): owner-keyed device preference for season, sound, volume, motion (`system` \| `reduce`), and decoration. Preferences live in `localStorage` under `town.scene.v1.{ownerId}`. That is the seed of an adaptive presentation system.

A unified motion system can land by expanding tokens, routing overlay/page/list motion through those tokens, honoring reduced motion and decoration-off, keeping overlay labels opaque, and running continuous `requestAnimationFrame` outside Angular’s zone. Gym rest timer already uses `NgZone.runOutsideAngular`.

`@angular/animations` is optional. CSS tokens already match the CSP and reduced-motion contract. A Three.js loop is a separate rAF, also outside the zone.

View Transitions that snapshot decrypted Finance DOM across lock are a genuine privacy failure. Route motion that does not snapshot private paint is available.

---

## 8. CSP, Trusted Types, and graphics

The application sends the one enforced `Content-Security-Policy`. nginx must not add a second enforced policy. These rules stay. They shape the implementation; they do not forbid WebGL, canvas, or authored shaders.

Document policies (`apps/server/security_headers.py`):

- `script-src 'nonce-…' 'strict-dynamic' 'self'`
- `script-src-attr 'none'`
- `style-src 'self' 'nonce-…'`
- `style-src-attr 'unsafe-inline'` (Leaflet, Media covers, some Finance templates, Town camera transforms)
- `connect-src 'self'`
- `font-src 'self'`
- `worker-src 'self'` on documents; API responses use `worker-src 'none'`
- `frame-src 'none'`, `frame-ancestors 'none'`, `object-src 'none'`
- `require-trusted-types-for 'script'`
- `trusted-types angular angular#bundler`
- No `unsafe-eval`, no CDN scripts, no `angular#unsafe-bypass`

Image policy:

- Private finance/travel/media documents: `'self' data:` plus OSM tiles and the Media artwork allowlist.
- Public/portfolio documents: `'self' data:` only.

Trusted Types: features use Angular templates. The vendored Leaflet adaptation creates text/element nodes. Finance frontend and `packages/*/src` are sink-scanned. Negative browser probes refuse raw HTML assignment.

`style-src-attr 'unsafe-inline'` is why Town camera transforms and CSS variables on elements work. A WebGL canvas sized with style attributes is allowed. HTML string assignment is not.

### Three.js vs this CSP

Isolated scan of minified `three@0.188.0` core: zero `eval`, zero `new Function`, zero `innerHTML`, zero `Worker`. Core WebGLRenderer does not need `unsafe-eval`. Shader compilation uses the GPU compiler, not `eval`. That is the important feasibility result.

Loaders are the remaining CSP work:

- `GLTFLoader` can call `URL.createObjectURL`. `img-src` currently omits `blob:`. Prefer same-origin glTF with embedded or same-origin textures, or add `blob:` to `img-src` after a reviewed policy change and tests.
- `DRACOLoader` builds a blob worker (`URL.createObjectURL` + `new Worker(blobUrl)`). `worker-src 'self'` does not list `blob:`. Either skip Draco, vendor a same-origin decoder worker, or revise `worker-src` after review.
- `connect-src 'self'` means models, HDRIs, fonts, and basis/draco wasm must be same-origin files in the web build.
- Basis transcoder wasm is large (~245 KiB gzip in the packed library). Treat compressed textures as a later measured add-on.

Angular production already emits hashed same-origin chunks. A dynamic `import('three')` becomes another hashed chunk under `'strict-dynamic'`. No CDN.

### Town and Pixels document classification

`classify()` treats `/finance`, `/hub`, `/settings`, `/auth`, `/travel`, and `/media` as private image policies. `/town` and `/pixels` fall through to `portfolio` (`apps/server/security_headers.py`).

Verified from source:

- `GET /town` is a private document (`routes.json` + `frontend.py`) and still receives nonce injection because the document handler sets `x-csp-shell`.
- The CSP **kind** for `/town` and `/pixels` is `portfolio`, so a refresh on those URLs gets `img-src 'self' data:`.
- `expects_shell()` also omits `/town` and `/pixels`. Header validation tests do not currently include those paths.
- SPA navigation from `/hub` keeps the finance document policy until a full reload.

Implications:

- Same-origin Town SVGs, same-origin WebGL textures, and `data:` Immich thumbnails work on a Town/Pixels refresh.
- Remote Media artwork or OSM tiles would fail if painted on a refreshed `/town` or `/pixels` document.
- This classification is a **reconsiderable preference**. Putting Town/Pixels on the private image policy is a small, testable header change if a scene needs the private allowlist. Keeping assets same-origin also works and needs no policy change.

Permissions-Policy disables camera, microphone, geolocation, accelerometer, gyroscope, fullscreen, and related features. A Town scene does not need those. A fullscreen or device-orientation experience would need an explicit policy change and owner review.

`img-src` does not include `blob:`. Canvas/`createImageBitmap` pipelines that surface blob URLs as `<img>` would fail. WebGL `texImage2D` from an `HTMLImageElement` loaded from `'self'` or `data:` does not need blob URLs.

---

## 9. Vault, lock, and encrypted storage

### Identity

Passwordless login: the browser unwraps a signing key with the vault passphrase and signs a single-use, origin-and-purpose-bound challenge. Success sets HttpOnly `finance_session` and readable `finance_csrf`. Mutating cookie requests send `X-CSRF-Token`. Signup is closed unless `AUTH_SIGNUP_MODE` is `open`, `invite`, or `allowlist`. There is no password reset and no admin vault recovery.

All private features share this origin and this session. A path such as `/travel` is not a security boundary. CSP reduces XSS execution; it does not isolate the IndexedDB DEK handle from other same-origin script. Richer client graphics increase XSS impact. That is a genuine limitation. The engineering response is to keep Trusted Types, avoid HTML sinks, keep Three.js same-origin, and keep lock clearing, not to refuse WebGL.

### Vault (HEAD and default working tree)

1. Browser generates a random 32-byte DEK and a signing keypair.
2. Both are wrapped with PBKDF2-HMAC-SHA256 (new wraps ≥ 600,000 iterations, ≤ 5,000,000).
3. DEK is imported as a non-extractable AES-GCM `CryptoKey`.
4. Reload persistence: IndexedDB `finance-vault` / `keys` / `dek`, plus `localStorage` presence flag `finance-vault-present`.
5. Records are schema-v2 AES-GCM with AAD. Schema-v1 remains readable and is rewritten locally after unlock.
6. Server stores wraps, ciphertext, revisions, optional blind indexes. It never receives the passphrase or unwrapped DEK.
7. Lock and sign-out delete the IndexedDB key, presence flag, and any legacy `finance-dek`. `public-session` starts key removal without loading the vault chunk.
8. Auto-lock default 15 minutes; idle activity is shared across tabs. Remote lock notices clear participating tabs.

Unlock downloads the owner’s vault records (`GET /api/vault/records` without a collection filter), then decrypts Finance-owned rows. Recovery caps at 10,000 records / 24 MiB ciphertext. Upsert batches are 200 records.

Finance collections include transactions, accounts, holdings, jobs, bills, subscriptions, planning profiles, stock-lab scenarios, Immich connection, note connection, and frame bindings. Health collections (`health_stats`, `health_prs`, `health_workouts`, `town_reviews`) also live in the vault. Town receives only Health stages and counts.

Lock must clear decrypted projections immediately. `bindLockSnapshots` (`apps/finance/frontend/src/app/crypto/lock-finance.ts`) and `session.cleared$` (`session.service.ts`) are the existing hooks. Health rooms, search, Treasury, and keys Settings already subscribe. Animated rooms or WebGL scenes that keep amounts, tickers, photo thumbnails, or note excerpts after lock violate the vault lifecycle. Treasury hall/gallery/study already hide amounts until a record is opened and clear on lock.

Do **not** add a service worker that caches decrypted finance plaintext (`docs/FRONTEND.md`).

### Cross-app Finance facts that may leave the vault UI

- Hub net-worth snapshot after unlock
- Town Treasury weeks-kept (budget kept, not transaction amounts)
- Travel trip-spend registry: id, cents, date, category for one linked posting
- Pixels Finance joins stay unavailable when locked

A redesign must not widen those projections. A prettier Hub that paints merchants, tickers, or vitals would break the suite.

### In-flight Site API (working tree only)

If merged: Bearer keys, optional Finance API enable stores a derived ledger key, `/api/finance/*` can return decrypted ledger JSON. Locking the vault would not disable the Finance API. Until merge, production remains HEAD session-only vault. Do not send vault UI traffic through `/api/finance/*`. Visual work should not depend on this branch.

---

## 10. Backend, APIs, and graphics-relevant data

`create_app(Settings, Dependencies)` is the only factory. Importing the module does not open a database.

HEAD registered surfaces include identity, vault ciphertext, market, Immich/notes connectors, calendar feeds, search, Travel, Media, Town, Pixels, World, and the frontend document handler. Working tree additionally mounts API keys, Finance enable, and Finance ledger routers.

SQLite: one engine, WAL, one uvicorn worker. Compose: non-root 10001, read-only root, 1536 MiB RAM, 2 CPUs, 128 PIDs, tmpfs `/tmp` 64 MiB. Extra workers are an explicit capacity question. Server-side animation backends or per-request decrypt of whole ledgers would contend with the rest of the site. Client-side Three.js does not add server render load. Asset bytes do add static transfer.

Graphics-relevant APIs:

| Client need | Integration |
| --- | --- |
| Town scene | `GET /api/town` plus habit/stamp/quest/layout routes. Server clock owns XP |
| Pixels | `GET /api/pixels`, `GET /api/pixels/day` (plain window max 400 days) |
| Photos | Session-only Immich connector; key stays in the vault; thumbnails proxied same-origin |
| Notes | Session-only; directory stays in the vault |
| Market | `/api/market` after unlock; ticker symbols disclosed |
| Travel map | Places resolve only after explicit search; tiles from OSM |
| Media art | Saved `artwork_url` on allowlisted hosts |

Town `GET /api/town` has a perf test: 200 habits, three years of check-ins, p50 budget 600 ms (`apps/server/tests/test_town_perf.py`).

Provider I/O must release the database unit of work first. Ordinary Media saved reads and Travel reads perform no provider IO.

Unknown page paths currently return JSON 404. Architecture forbids a wildcard shell. An HTML not-found document can still be explicit. That is a presentation preference.

Refresh guarantees to keep: known private paths serve `index.csr.html` with nonce injection; public paths serve prerenders; hashed assets are immutable; HTML is `no-store`; unknown paths 404.

---

## 11. Chart.js, Leaflet, and interactive visualization

### Chart.js

Loaded with dynamic `import('chart.js/auto')` from Finance chart surfaces: Home charts, Calendar category chart, investment insights, Monte Carlo fan chart. Charts destroy on `ngOnDestroy` (`charts.component.ts`). That disposal pattern is the model for a Three.js renderer.

`chart.js/auto` in `node_modules` is 408,255 bytes raw / ~81 KiB gzip before tree-shaking. Keep it off the initial path.

Shared helpers: `packages/ui/src/chart-theme.ts` reads CSS variables at paint time so theme changes flip colors. Finance-local `chart-options.ts` adds money formatting, narrow ticks, and reduced-motion checks.

Product rules (`docs/DESIGN_GUIDE.md`, `docs/FRONTEND.md`):

- Every chart needs a meaningful empty state.
- Every chart needs a nearby numeric summary.
- Cashflow is one series; category totals use the full ledger.
- Chart clicks drill into Activity.
- No stored net-worth history. History charts would need a new encrypted snapshot collection.

Observed inconsistency: the design guide says “Do not add hover tooltips,” and Calendar/Monte Carlo disable tooltips, but Home cashflow charts and investment insights still enable Chart.js tooltips. Touch drill uses a first tap to show the tooltip and a second tap to drill (`shouldDrill`). Nearby numbers remain mandatory.

Monte Carlo is client-side, 100–5,000 paths, fan chart samples ≤ 500 paths. Richer path drawing is possible after unlock; it must not persist runs or send plaintext to the server.

Canvas 2d is already an accepted visualization surface. Three.js is for authored 3D/2.5D scenes, lighting, and camera work, not a replacement for every chart.

### Leaflet

Travel’s map dynamically imports the vendored ES module. OSM tiles use `referrerPolicy: "origin"`. Dark theme restyles tiles with CSS filters. Failed tiles keep a textual place list and recovery.

Do not replace Leaflet with a CDN build. Do not assign HTML strings into popups.

### Other visualization

- Health sparklines: SVG + list.
- Pixels Year: CSS grid of day cells, not canvas. Tables remain equivalent.
- Travel PTO: local chart colors, not the shared chart tokens.
- Finance Home currently has an empty well where a chart or a deliberate empty state should live. Any chart there must stay client-side after unlock.

---

## 12. Town and Pixels graphics

### Town art inventory

`apps/web/public/town`: 92 files, 316,522 bytes (~309 KiB) of SVG.

- 29 stage sprites (`library-1.svg` … `lot-locked.svg`)
- Exterior `coast.svg` + `landmarks.svg` symbol sheet
- Library/Hall/Home room SVGs with internal palettes and `prefers-color-scheme`
- 24 cosmetic items × day/night

Rooms set `style.color-scheme` on `<img>` so SVG internal dark palettes follow the suite theme rather than only the OS.

Exterior paint uses `<svg><use href="/town/exterior/landmarks.svg#forge">`. Stage lists and Hub still use the older per-stage sprite files. Two sprite systems currently coexist. That is a reconsiderable preference.

Hit testing and painting share the y-down frame in `library-room.scene.ts`. Camera state can live in the URL (`scale`, `x`, `y`, `object`). Selection stays in query params. Dragging does not open a building. A Three.js camera can publish the same URL state so refresh and deep links keep working.

Mobile Town: viewport height 270px under 799px; Today is a drawer below 1024px; inspect becomes a sticky sheet; `touch-action: none` on the scene; toast sits above Town bottom actions.

Town secondary pages (Quests, Residents, Discoveries) are currently text articles with local `.action` buttons and little illustration. That is a craft gap.

World leftovers (`biomeFor`, `normalizeWeek`, public World SVGs) still feed Town keepsakes. The World canvas is gone.

### Pixels

Year, Life, and Day are already the suite’s densest visualization. Year uses CSS grid, container queries, and a table alternate. Color comes from `--pixel-*`. Photos reuse the day grid and fetch one Immich page at a time. Empty days stay unrecorded.

Pixels must keep equivalent tables, URL day selection, and independent source states. A WebGL year poster can be an enhancement beside the grid, not a replacement for the table.

### Adaptive quality already present

`SceneAppearanceService` + Town viewport attributes are the current quality ladder:

- System or explicit reduced motion
- Decoration on/off
- Hidden/offscreen pause
- Season / daypart / weather as authored presentation, not user location
- Sound opt-in, lazy audio module

A suite-wide adaptive rendering quality system should extend this pattern. Suggested ladder: full decoration → reduced motion → static illustration → list/table equivalent. WebGL adds: high / medium / low pixel ratio and shadow cost; no GPU or context lost → current SVG/DOM scene.

---

## 13. Bundle and performance budgets

Measured from `dist/web/browser` on 25 Dec 2026:

| Artifact | Size |
| --- | --- |
| Whole browser output | 324 files, 4,470,635 bytes (~4.3 MiB uncompressed) |
| Initial scripts listed by `index.html` | 558,184 bytes raw / 175,658 bytes gzip |
| Initial JS + global CSS | 616,726 raw (Angular initial budget uses uncompressed initial files) |
| Largest JS chunk | 267,802 bytes raw / 75,090 gzip |
| Global CSS | 58,542 bytes raw / 12,307 gzip |
| Town SVG in dist | 92 files, 316,522 bytes |
| Town component chunk `chunk-TTVMHPLE.js` | 89,546 raw / 26,405 gzip |
| Chart.js auto (pre-bundle) | ~81 KiB gzip |
| Leaflet vendor | ~42 KiB gzip |

Angular production budgets (`angular.json`): initial warning 650 kB / error 1 MB; any component style warning 40 kB / error 50 kB. Current initial JS+CSS is 616,726, about 33 kB under the warning and 383 kB under the error.

Isolated Three.js measurement (`three@0.188.0`, esbuild minify, Python gzip), not added to the app:

| Bundle | Raw | gzip |
| --- | ---: | ---: |
| Full `three.module.js` entry | 760,474 | 192,572 |
| Tree-shaken minimal WebGL scene | 547,691 | 135,773 |
| Minimal scene + OrbitControls | 570,589 | 140,865 |

Town Playwright gzip uses `zlib.gzipSync`. Remeasure with that method during implementation. Details: `redesign/experiments/three-feasibility/`.

### Budget policy

Respect existing gates during implementation. Do not silently weaken them. Where a limit is arbitrary and blocks valuable work, document the constraint, measure the impact, and propose a justified revision for review.

| Gate | Current | Assessment | Proposal |
| --- | --- | --- | --- |
| Angular initial 650 kB warn / 1 MB error | 616,726 raw | Genuine shell budget. Three.js full min is 760 kB raw and must stay lazy | Keep. Do not raise to absorb Three.js |
| Component style 40/50 kB | Unmeasured per scene this pass | Reasonable CSS cap | Keep unless a measured scene stylesheet needs a reviewed exception |
| Town pan p95 16.7 ms / task 50 ms | Source gate; Playwright not re-run | User-facing frame budget, not arbitrary | Keep. WebGL must meet it or drop quality / fall back |
| Town art delta 300 KiB vs 60,740 | SVG-era art budget | Fits current SVG Town | Keep for SVG. Add a separate measured budget for glTF/textures if 3D assets ship |
| Town lazy gzip delta 150 KiB vs 13,119 | SVG-era baseline from `5bc07c2a` | Arbitrary relative to a Three.js Town. Full Three gzip 192,572 exceeds 150 KiB. Tree-shaken scene 135,773 is near the remaining headroom if loaded on the default `/town` journey | Keep the existing SVG Town journey unchanged. If WebGL loads on default `/town`, measure `routeGzip` / `townGzip` and propose a reviewed WebGL baseline. Prefer a separate optional WebGL budget so the SVG gate stays honest |
| `GET /api/town` p50 600 ms | Server gate | Unrelated to client renderer | Keep |
| Coverage floors | Python and Karma floors in `docs/QUALITY.md` | Quality ratchet | Keep. Do not lower |

Zone.js patches async work. A continuous rAF loop on the Angular zone will trigger change detection unless run outside the zone.

Container memory is capped at 1536 MiB for the Python + static process, not the browser. Town already budgets frame time.

Edge: 20 req/s per IP, 40 connections, 10 MiB body. App HTTP default timeout 12s. Immich thumbnail timeout 15s.

Hashed JS/CSS get `Cache-Control: public, max-age=31536000, immutable`. HTML shells are `no-store` because of CSP nonces.

---

## 14. Three.js implementation strategy

Three.js is desired. Introduce it as a same-origin, lazy, disposable scene layer with an SVG/DOM fallback. Do not put it on the initial shell, public prerender, Finance unlock, or Hub first paint.

### Lazy loading and code splitting

1. Keep Angular route splitting as it is (`loadComponent` / `loadChildren` in `routes.ts`).
2. Inside the scene component, paint the existing SVG/DOM (or a static poster) first.
3. Dynamic `import('three')` only after the route is active and the quality ladder allows WebGL. Follow Chart.js and `scene-audio.ts`.
4. Load OrbitControls, GLTFLoader, or postprocessing as further dynamic imports, not as part of the first Three chunk.
5. Never import Three from `main.ts`, `private-layout`, Hub, or Finance unlock.
6. Confirm with the production build that Three is absent from `index.html` initial scripts. Current initial scripts are 558,184 raw / 175,658 gzip.

### CSP-compatible implementation

- Depend on the npm package and let Angular emit a hashed chunk. No CDN, no import maps to other origins.
- Create the canvas in an Angular template. Do not assign HTML strings.
- Use `WebGLRenderer` with core materials first. Isolated scan found no `eval` in minified core.
- Serve models, textures, wasm, and workers as same-origin files under the web build.
- Avoid Draco until a same-origin worker exists. Avoid blob texture URLs unless `img-src` gains `blob:` after review.
- Put Town/Pixels on the private `img-src` policy if a scene needs allowlisted remote images; otherwise keep textures same-origin/`data:`.
- Keep `unsafe-eval` off. If a future addon needs eval, reject that addon.

### Asset optimization

- Prefer authored low-poly geometry and compressed same-origin textures over photogrammetry dumps.
- Reuse Town art tokens for clear color, fog, and light so day/night matches SVG Town.
- Cap texture size by quality tier. Do not load Immich originals into a Town exterior.
- glTF should be same-origin and measured against a new art budget, not silently against the SVG 300 KiB delta.
- Skip Basis/Draco in the first slice unless measurement shows a net win after decoder cost (Draco wasm ~63 KiB gzip; Basis wasm ~245 KiB gzip in the packed library).

### Adaptive rendering

Extend `SceneAppearanceService` and Town viewport attributes:

| Condition | Behavior |
| --- | --- |
| No WebGL / context creation fails | Stay on SVG/DOM |
| `prefers-reduced-motion` or Town `motion: reduce` | Static frame or SVG; no continuous camera idle |
| Decoration off | SVG/DOM or unlit low tier |
| Hidden tab or offscreen (`visibilitychange`, IntersectionObserver already in `town-exterior.component.ts`) | Stop rAF |
| Phone / low `devicePixelRatio` budget | Cap pixel ratio at 1 or 1.5; disable shadows |
| Context lost | Dispose, show SVG/DOM, offer retry |
| Lock or owner change | Dispose private textures and labels immediately |

Pixel ratio, shadow maps, and postprocessing are quality knobs. Frame time still has to meet the Town pan budget when the scene is the Town camera.

### Resource disposal

On route leave, `DestroyRef` destroy, lock, sign-out, owner change, and context loss:

- Cancel the rAF handle.
- `geometry.dispose()`, `material.dispose()`, `texture.dispose()`.
- `renderer.dispose()` and `renderer.forceContextLoss()`.
- Drop canvas listeners and controls.
- Clear any decrypted labels, amounts, or photo textures. Bind this to `bindLockSnapshots` / `session.cleared$` when the scene can show vault-backed facts. Town exterior today shows stages and counts, not Health values; keep that contract.

Chart.js already destroys chart instances on leave. Three.js needs the same discipline, plus GPU resources.

### Fallback SVG/DOM

The current Town exterior, rooms, list, and keyboard path remain the accessible equivalent. Public Work stays readable if a heavy scene fails. A WebGL-only Town would fail existing product rules; that accessibility rule is genuine.

Hit testing can stay on `library-room.scene.ts` even if paint moves to WebGL, or a WebGL picker can write the same selection query params. Refresh and deep links must keep working.

### Bundle measurement approach

1. Production build.
2. Confirm initial scripts exclude Three.
3. Reuse `payloads()` in `apps/web/e2e/town-budget.spec.ts`: `routeGzip`, `townGzip`, art bytes, gzip via `gzipSync`.
4. Keep the current SVG `/town` journey and its 150 KiB delta.
5. Add a WebGL journey that records the Three chunk gzip, frame p95, and fallback when WebGL is disabled.
6. If the SVG journey stays unloaded of Three, its gate does not need to move. If Three loads on default `/town`, measure first, then propose a reviewed budget.

### Where Three.js can do the most

These are architectural insertion points, not a product mandate:

1. Town exterior camera: lighting, depth, weather, and a living harbor, with SVG/DOM still available.
2. Town rooms: Library, Hall, Home as authored 3D rooms beside current SVG layers.
3. Public `/secrets` or a single Work moment, HTML content always available.
4. Optional Pixels year poster or Finance room atmosphere that never paints amounts until unlock and clears on lock.

Hub, Finance unlock, and the initial shell stay quiet and cheap.

---

## 15. Responsive layout and mobile interaction

Documented viewport matrix (`docs/FRONTEND.md`): 390×844, 844×390, 768×1024, 1024×768, 1280×800+.

Existing mobile patterns worth preserving:

- 44px targets at every size.
- `env(safe-area-inset-*)` on shell, page padding, toasts, dialogs.
- Dialogs become bottom sheets and follow `visualViewport`.
- Compact `ui-data-table` clips headers and shows visual-only value labels.
- Section nav wraps; lists longer than five links use at most five per row on phones.
- App switcher collapses to a named disclosure at ≤840px.
- Town Today drawer, inspect sheet, district grid.
- Pixels Year rotates from months-down to days-down at 640px.
- Chart taps: mouse drills immediately; touch needs a second tap.
- Town scene uses pointer events and tap slop so pan does not count as select.
- Inputs bump to 16px on small screens to avoid iOS zoom.

Gaps that a redesign can close: shared layout primitives, Media Now card geometry, Media section wrap, Town Today drawer, Settings only in the account menu, no suite-wide gesture vocabulary beyond Town pan/zoom and dialog sheets.

A WebGL Town on a 270px-tall phone viewport needs the same pan-vs-select contract and a cheap quality tier.

---

## 16. Insertion points

These are places a redesign can change presentation without moving data ownership or security boundaries.

### A. Comprehensive design system

**Insert at:** `packages/ui/tokens.css`, `kit.css`, `controls.css`, shared component CSS, `ui-icon`, `private-layout`, public `site-layout`.

Treat `tokens.css` as the live palette. Add missing semantic tokens. Keep component styles in the component. Migrate generic Town/Media/Travel `.action` buttons to `ui-button`. Expand `ui-icon` only for repeated chrome icons. Keep Town illustration as art assets. Preserve 44px targets, visible focus, opaque overlay labels.

Scene-local Town paint variables can remain, documented as art tokens, including for Three.js.

### B. Unified motion system

**Insert at:** motion tokens; overlay CSS; Town `SceneAppearanceService`; global reduced-motion rule.

Name duration/easing/distance tokens. Keep reduced motion, Town motion preference, and decoration-off as first-class inputs. Prefer CSS for chrome. If route transitions are added, they must not hide focus, skip links, or lock-cleared content. Public/private policy changes still need document navigation.

### C. Advanced CSS and SVG graphics

**Insert at:** Town exterior/rooms, Finance hall/gallery/study, Media theaters, Pixels grids, public editorial pages.

Richer SVG, CSS lighting, masks, season/day/weather attributes, and decorative layers remain valuable even with Three.js. SVG is the fallback renderer and the public illustration language. Keep hit testing on `library-room.scene.ts` unless a replacement writes the same URL state. Keep list/keyboard access. Keep SVG same-origin.

### D. Three.js and WebGL

**Insert as:** a lazy, route-scoped scene layer with SVG/DOM fallback, following section 14.

Hard requirements: same-origin hashed chunk; no `unsafe-eval`; no HTML sinks; textures same-origin or `data:` unless CSP is revised; workers as same-origin files; `runOutsideAngular` render loop; dispose on route leave, lock, and hidden tab; context-loss fallback; keyboard/list equivalent; new budget tests; Town pan budget.

### E. Interactive visualizations

**Insert at:** Finance Chart.js surfaces, Health sparklines, Pixels grids, Travel PTO charts, Monte Carlo fan chart.

Keep numbers beside the graphic. Keep drilldown links. Keep Chart.js lazy. Align tooltip policy. Map Travel PTO colors onto `--chart-*`. Do not invent a net-worth time series from today’s holdings.

### F. Responsive layout primitives

**Insert at:** `packages/ui` as a small set of layout utilities or components, then migrate real copies.

Repeated max-widths already drift (`1160px`, `72rem`, `1200px`, `68rem`). Do not add a second global card system.

### G. Adaptive rendering quality

**Insert at:** `SceneAppearanceService` and Town viewport data attributes; extend the same preference model if other scenes need it.

Honor `prefers-reduced-motion`, `prefers-reduced-transparency`, `forced-colors`, and decoration-off. Pause offscreen work. Provide static art and list equivalents. Add WebGL tiers on the same ladder.

### H. Animated transitions

**Insert at:** dialogs, menus, Town stage swaps, Finance room open/close, Pixels day selection, optional WebGL camera moves.

Lock and owner change must cancel in-flight animation and clear private paint. Overlay labels stay opaque. Reduced motion jumps to the end state.

### I. Shared graphical assets

**Insert at:** `apps/web/public/town/` as the Town art root; a future same-origin `models/` or `town/gl/` root if 3D assets ship; `ui-icon` for chrome.

Keep day/night pairs. Prefer symbol sheets for repeated isometric parts. Record attribution. Stay inside the relevant art budget. Do not load Immich originals into Town exteriors. Media artwork stays on the CSP allowlist and must keep a designed fallback.

### J. Mobile-specific interaction

**Insert at:** `ui-dialog` sheets, `ui-data-table` cards, Town pointer/sheet model, Pixels grids, shell switcher, chart `shouldDrill`.

Preserve tap slop, 44px targets, safe areas, and second-tap chart drill. Reuse Town’s pan-vs-select contract for any WebGL camera.

---

## 17. Genuine limitations vs reconsiderable preferences

### Genuine limitations — keep

1. One factory, one database, one session, one Angular build, one origin.
2. Shared origin: private script can reach the IndexedDB DEK handle. XSS impact stays high.
3. Vault lifecycle, lock clearing, generation checks, `public-session` cleanup.
4. Server-blind Finance by default on HEAD. Encrypted ownership of vault collections.
5. Collection policy as recovery membership.
6. Finance data planes. Net worth stays client-computed from the balance sheet.
7. Published Finance views stay narrow. Town Health stays stages and counts.
8. Town server clock and XP rules. Scenes display; they do not invent stamps.
9. CSP nonce + strict-dynamic, Trusted Types, no `unsafe-eval`, `connect-src 'self'`.
10. Route manifest as document authority. Refresh of known paths must keep working.
11. Town/Pixels keyboard, list, and table equivalents.
12. Chart nearby numbers. No hover-only values.
13. Quality ratchets and coverage floors stay on unless a reviewed revision lands.
14. Quiet security surfaces: sign-in, unlock, recovery, admin, Settings security.
15. No service worker cache of decrypted Finance plaintext.
16. Single-worker SQLite and 1.5 GiB container. No server-side render farm.

### Reconsiderable preferences — open for the redesign

1. SVG/DOM as the only Town renderer.
2. Partial design system; missing layout, illustration, and motion ownership.
3. DESIGN_GUIDE vs live tokens.
4. `--text-muted` undefined.
5. Theme before first paint documented, not implemented on the production shell.
6. Chart tooltip policy disagreement.
7. Town/Pixels CSP kind classified as portfolio.
8. `expects_shell` omits Town/Pixels.
9. Two Town sprite systems.
10. World leftovers.
11. JSON 404 body.
12. Motion fragmentation.
13. No layout primitives; drifting max-widths.
14. Travel PTO off-token colors.
15. Town lazy 150 KiB delta recorded against an SVG baseline.
16. No Three.js dependency.
17. No stored net-worth history (changing this is a new encrypted collection, not a chart tweak).
18. In-flight Finance API, if the owner selects it.
19. World renderer reintroduction.
20. Public prerender vs client theme.

Unlock still downloads the full vault. A heavier Finance home cannot assume cheap incremental queries. That cost is genuine until the vault protocol changes.

---

## 18. Redesign risks

| Risk | Why it matters | Engineering response |
| --- | --- | --- |
| XSS surface grows with richer DOM/canvas/WebGL | Same-origin script can use the IndexedDB DEK handle | Trusted Types, no HTML sinks, same-origin Three, lock clearing |
| CSP regressions | A single `innerHTML`, CDN script, blob worker, or un-nonced style can break private navigation | Template canvas, hashed chunks, same-origin workers, CSP tests |
| Town/Pixels refresh policy | Remote art can work after SPA navigation from Hub and fail after reload | Same-origin textures, or classify Town/Pixels as private |
| Bundle budget breach | Three.js on the shell hits the 1 MB initial error | Lazy import; keep initial gate |
| Town 150 KiB delta | Full Three gzip exceeds it; tree-shaken scene is close | Keep SVG journey; separate WebGL budget or reviewed revision after measure |
| Main-thread jank | Zone.js + rAF can miss 16.7 ms | `runOutsideAngular`, quality tiers, pause hidden |
| Privacy leaks in pretty Hub/Town | Merchants, tickers, or health values expand projection contracts | Keep published views narrow |
| Lock races | Scenes that keep decrypted amounts after lock | `bindLockSnapshots` / `cleared$` + GPU dispose |
| Second stores | A visualization cache of transactions or trips will drift | Read owning services |
| Route/manifest misses | Deep links and refresh 404 | Update `routes.json` with every new path |
| Test and a11y debt | Screenshot-only verification misses keyboard, reduced motion, forced colors | Keep list/table equivalents and Playwright journeys |
| In-flight branch | Building on `feat/site-api` mixes unmerged auth/crypto with visual work | Isolated worktree from `303564d4` or later landed `main` |
| Doc/token mismatch | Restyling from `DESIGN_GUIDE.md` colors will not match production CSS | Treat `tokens.css` as live |
| Public prerender | Client-only visual state on `/` can hydrate incorrectly or call private APIs | Public scenes stay public and optional |
| Permissions-Policy | Fullscreen and sensors stay disabled | Do not need them for Town |
| Dirty dist provenance | Local `dist/web/browser` may not match HEAD or the dirty tree | Rebuild on the redesign worktree before measuring |

---

## 19. Recommended introduction order

This is architecture sequencing, not a product roadmap. It does not cap visual ambition.

1. **Open an isolated worktree** from committed `main`, leaving `feat/site-api` dirty work untouched.
2. **Reconcile tokens and docs.** Coastal tokens, `--text-muted`, DESIGN_GUIDE, theme-before-paint on the nonce-capable shell.
3. **Finish the design system in `@vivek/ui`.** Controls, layout primitives, icon/illustration boundary, mobile sheet/table contracts.
4. **Unify motion on existing tokens.** Overlays, Town swaps, reduced motion, lock cancellation.
5. **Raise SVG/CSS craft** so the fallback renderer is already excellent: Town rooms and secondary pages, Media fallbacks, Finance rooms, Pixels posters.
6. **Align visualizations.** Chart tooltip contract, token colors, nearby numbers, Finance Home well.
7. **Extend adaptive quality** from Town scene preferences to any new animated surface.
8. **Land Three.js** as a lazy, CSP-safe, disposable scene with SVG/DOM fallback, after a production-build measurement and a budget decision. Town/Pixels CSP classification can be fixed in the same slice if needed.

Visual ambition can land inside existing owners: tokens and shared UI for suite chrome; SVG/DOM as the accessible Town; Three.js as the authored 3D layer; Chart.js for Finance numbers; Leaflet for Travel maps; DOM theaters for Media; prerendered public pages for the portfolio.

---

## Unverified in this pass

- Live CI, coverage runs, and Playwright Town budget results.
- Production host headers, nginx vhost drift, and current deployed SHA.
- Angular production tree-shaking of Three.js (measurement used esbuild minify of `three@0.188.0`, not `ng build`).
- Whether `dist/web/browser` was built from this exact working tree. Sizes match the earlier 25 Dec 2026 measurement (initial gzip 175,658).
- Runtime confirmation of `/town` CSP headers in a browser (classification is from source).
- GPU/context-loss behavior (no WebGL surface exists in the product).
- Screen reader pass.
- Live Immich, TMDB, OSM.
- Current `/town` `routeGzip` from Playwright (only the dist Town chunk gzip was measured).

## Implications

The suite already has a coastal token system, a partial component kit, SVG Town scenes, Chart.js, Leaflet, lazy routes, and a Town quality ladder. Three.js can join that stack as a lazy, same-origin, CSP-compatible scene layer. Isolated measurement shows a tree-shaken WebGL scene around 133 KiB gzip and a full library around 188 KiB gzip. Core Three.js does not need `unsafe-eval`.

Genuine limitations are security and ownership invariants: vault lock clearing, server-blind default on HEAD, CSP/Trusted Types, route manifest, shared-boundary imports, accessibility equivalents, and quality gates. SVG-only Town, the 150 KiB Town lazy delta, and Town/Pixels portfolio `img-src` are reconsiderable preferences.

The in-flight Site API branch is unrelated uncommitted work. Preserve it. Do the redesign on an isolated worktree.
