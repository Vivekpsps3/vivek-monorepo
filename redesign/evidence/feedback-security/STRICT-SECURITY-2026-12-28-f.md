# Strict security, privacy, and data-integrity review

Date: 2026-12-28  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
HEAD: `303564d4d072f989b2221e316af03af4a895eb29` plus uncommitted redesign work.  
Scope: live redesign UI and disposable Town fixture. Read-only except this folder.  
Standard: confirmed defects only. Incomplete evidence is a fail. A finding needs a current code path or a live reproduction.

Guidance read: `apps/server/AGENTS.md`, `apps/finance/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/web/src/app/town/AGENTS.md`, `apps/web/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous report: `STRICT-SECURITY-2026-12-28-e.md`.

Live checks used the disposable Town fixture on `http://127.0.0.1:8000` (`tests/e2e/server.py --suite town --port 8000`, pid 3970999) and the redesign UI on `http://127.0.0.1:4210` (`ng serve web --port 4210 --host 127.0.0.1`, pid 3970952). Session cookies were `finance_session=synthetic-session` and `finance_csrf=synthetic-csrf`. Vault passphrase was the disposable fixture value. Application source was not edited. Servers were not restarted. The fixture was not reset. Production data was not accessed. `/home/vivek/Deployments/vivek-monorepo` was not touched. No production deploy and no owner checkout.

The Town fixture pins `require_principal` to user 1 for Travel/Media/Town/search/world routes (`tests/e2e/server.py:467-478`). Unauthenticated `/api/search`, `/api/town`, `/travel/api/*`, `/media/api/*`, and `/api/world` 200s on this fixture are fixture behaviour. Production `create_app` leaves `Dependencies.principal` unset (`apps/server/main.py:59-62`, `:357-359`; `production_app` at `:364-367`). Production search still requires a session (`apps/server/tests/test_search.py:110-121`, rerun this review: 2 passed). Production Town reads still require a session (`apps/server/tests/test_town_api_read.py:140-151`). Vault, `/api/auth/me`, `/api/auth/passwordless/credentials`, and `/api/pixels` use `get_current_user` and returned 401 without the fixture session cookie.

The fixture HTML middleware also sets `finance_session=synthetic-session` (HttpOnly) and `finance_csrf=synthetic-csrf` on `text/html` responses (`tests/e2e/server.py:498-506`). That auto-cookie is fixture behaviour for local browser tests. Production `set_session_cookie` writes a server-issued token, not this synthetic value (`apps/server/identity/session.py:80-90`).

During this review the live Garage collection changed from empty to one book (`gar_RU0WdWgaCBDZ49VT1JPaIw`, name `Strict F wagon`). This review did not create or edit that book. Checks below use the later one-book state.

Cursor IDE browser tabs could not open loopback (`chrome-error://chromewebdata/`). UI proof used Playwright Chromium against `:4210`.

---

## Verdict

**Pass.**

---

## Confirmed defects

None.

---

## Held rows

| ID | Why held | What was proved |
| --- | --- | --- |
| H1 | Town fixture pins `require_principal`. Live unauthenticated Travel/Media/Town/search/world 200s are fixture behaviour, not production composition. | Vault, `/api/auth/me`, credentials, Garage ciphertext, Pixels, and admin stayed 401. Production search/Town tests still 401. Other-owner marker `OTHER OWNER MARKER` stayed out of Town, world, and search. |
| H2 | `:4210` is `ng serve` and does not apply document CSP middleware. | `:8000` served the private nonce/Trusted Types policy on `/hub`, `/town`, `/pixels`, `/garage`, `/finance/`, `/travel`, `/media`, `/auth/login`, `/settings`, and `/account`. Proxied API CSP stayed `default-src 'none'`. |
| H3 | Current live Garage book stores no VIN or plate, so Reveal VIN/plate was not exercised. This review did not write a book. | Opaque `gar_` URLs, title `Garage`, unknown `v=` / `vin=` queries, and `/garage/not-a-document` 404 carried no VIN, plate, or vehicle name. Source still conceals stored VIN/plate until reveal (`garage-page.component.html:389-410`). |
| H4 | No live session exists for fixture user 2. | Search, Town, world, and Pixels queries for the other-owner marker returned empty or omitted it. Source filters `user_id` / `principal.id`. `test_owner_scoped_cross_user` passed. |
| H5 | Live vault wraps were not mutated, so an unexpected credential 404 was not induced on the fixture. | Live unlock received 404 `Credential wraps are not enrolled` and skipped the toast. Spec covers unexpected 404 incrementing `kdfUpgradeFailures` (`vault.service.spec.ts:179-194`). |

---

## Requested surfaces

### Unauthenticated private APIs stay 401

| Request | No cookie | Result |
| --- | --- | --- |
| `GET :8000/api/auth/me` | 401 | `{"detail":"Login required"}` |
| `GET :4210/api/auth/me` | 401 | same, proxied |
| `GET :8000/api/vault/status` | 401 | `Login required` |
| `GET :8000/api/vault/records?collection=garage_books` | 401 | `Login required` (rechecked after the book existed) |
| `GET :8000/api/vault/records?collection=health_stats` | 401 | `Login required` |
| `GET :8000/api/vault/recovery-snapshot` | 401 | `Login required` |
| `GET :4210/api/vault/status` | 401 | `Login required` |
| `GET :4210/api/vault/records?collection=garage_books` | 401 | `Login required` |
| `GET :8000/api/auth/passwordless/credentials` | 401 | `Login required` |
| `GET :8000/api/pixels` | 401 | `Login required` |
| `GET :8000/api/admin/users` | 401 | `Login required` |
| `GET :8000/api/auth/local-dev/vault` | 401 | `Login required`; `/api/auth/me` reported `local_dev: false` |
| `POST :8000/api/vault/records/upsert` | 401 | `Login required` |
| `GET :8000/api/search?q=Savings` | 200 | empty results; fixture-pinned principal |
| `GET :8000/api/search?q=Synthetic journey` | 200 | user 1 trip titles; fixture-pinned principal |
| `GET :8000/api/town` | 200 | synthetic Town `Terraria-on-Sea`; fixture-pinned principal |
| `GET :8000/travel/api/home` | 200 | user 1 trips; fixture-pinned principal |
| `GET :8000/media/api/library` | 200 | user 1 books; fixture-pinned principal |
| `GET :8000/api/world` | 200 | user 1 concepts; fixture-pinned principal |
| `GET :8000/api/account/calendar-feeds` | 200 | `[]`; fixture-pinned principal |

API responses carried `Cache-Control: no-store, private` and the API CSP `default-src 'none'`. Evidence: `strict-f-api-probe.txt`, `strict-f-auth-csp-garage.txt`, `strict-f-garage-recheck.txt`.

### Session cookie `finance_session` required for `/api/auth/me`

- Missing cookie: 401 `Login required`.
- Cookie `finance_session=synthetic-session`: 200 for user `synthetic` (id 1) on `:8000` and `:4210`. Response refreshed the HttpOnly session cookie.
- Wrong cookie: 401 `Session expired`.
- `finance_csrf` alone: 401 `Login required`.
- `Authorization: Bearer synthetic-session`: 401 `Login required`.
- Playwright on `:4210` held `finance_session` as HttpOnly and `finance_csrf` as readable. Unlock copy distinguished session from vault lock: “This session is still open” and “It does not start a new session.”
- Session write without `X-CSRF-Token`: 403 `Invalid CSRF token`.
- Authenticated vault status: `exists: true`, `kdf_iterations` 600000, empty recovery wrap.
- Browser probe path is `GET /api/auth/me` with credentials (`session.service.ts:46`). Server route uses `get_current_user` (`identity/routes.py:465-473`; `identity/session.py:260-303`).

Evidence: `strict-f-auth-csp-garage.txt`, `strict-f-writes.txt`, `strict-f-browser.txt`, `strict-f-unlock.png`.

### Vault lock clears private snapshots

- Private layout Lock calls `lockNow()` (`private-layout.component.ts:508`). `lockFinance` wipes the DEK, then drops lock snapshots (`lock-finance.ts:42-46`). Garage binds those snapshots (`garage-page.component.ts:254`; `garage-store.service.ts:137`). `dropPrivate()` clears books, drafts, and VIN/plate reveal flags (`garage-page.component.ts:1207-1229`). Search lock clears the typed query and Finance rows (`search-dialog.component.ts:416-425`).
- Live: Hub opened locked. Unlock restored `finance-vault-present` and IndexedDB `finance-vault` `dek`. Finance Home published net worth `$4,200.00`. Garage showed `Strict F wagon` and `42,180 mi`.
- Same-tab Lock sent the browser to `/finance/vault/unlock?next=%2Ffinance`. Body text contained no net-worth figure. `finance-vault-present` was gone. IndexedDB `dek` was absent. Remaining localStorage keys were theme, later `finance-last-activity`, and `finance-vault-lock`. Those values did not contain the vehicle name or mileage.
- Revisit of `/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw` showed “Vault locked” / “Unlock to open Garage.” No vehicle name or mileage.
- `/town/clinic` after lock showed “Finance is locked. Unlock to open Clinic.” Hub showed “Bills hidden: Finance is locked” and “Finance is locked. Unlock to see net worth.” Session cookie remained. Lock control left the header.

Evidence: `strict-f-browser.txt`, `strict-f-garage-lock.txt`, `strict-f-after-lock.png`, `strict-f-garage-locked.png`, `strict-f-garage-vehicle-locked.png`, `strict-f-clinic-locked.png`, `strict-f-hub-locked.png`, `strict-f-finance-unlocked.png`.

### Garage opaque ids and no secrets on unknown document routes

- Client ids are `gar_` plus 22 base64url characters (`garage-ids.ts:1-17`). Server rejects any other Garage `client_id` (`encrypted_storage.py:87`, `:190-191`). Writes reject Garage schema ≠ 2 and any Garage indexes (`encrypted_storage.py:298-306`).
- URL parse accepts only an opaque `gar_` id and `overview` / `schedule` / `history` (`garage-url.ts:20-42`). Route title is `Garage` (`garage.routes.ts:7`).
- Live unlocked register hrefs were `/garage`, `/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw`, and the implemented `tab=schedule` / `tab=history` forms. No href carried a vehicle name, VIN, or plate. Document title stayed `Garage`.
- Live `/garage?v=BlueHatch` and `/garage?vin=SYNTHVIN000000001` showed “Entry unavailable” and did not render a vehicle name, VIN, or plate.
- Authenticated Garage list returned one schema-2 row, client id `gar_RU0WdWgaCBDZ49VT1JPaIw`. Ciphertext was not JSON plaintext and did not contain `Strict F wagon`, `wagon`, VIN, plate, or `42,180`.
- Session search for `Strict F wagon`, `gar_RU0`, `wagon`, and `SYNTHETICVIN000E1` returned no Garage rows. Unlocked Find for `Strict F wagon` showed “No matches in Travel or Media. Open Finance to search account, holding and bill names.” The Garage page behind the dialog still showed the unlocked book, which is expected while the vault is open.

Live `:8000` `GET /garage/not-a-document` returned HTTP 404, title `Page not found · Vivek Panchagnula`, heading `This page is not here`. Body scan found no `Garage`, `VIN`, `plate`, `gar_`, `garage_books`, `Strict F wagon`, `gar_RU0WdWgaCBDZ49VT1JPaIw`, or `42,180`. Recheck after the book existed stayed clean.

`:4210` `ng serve` still served the SPA shell (HTTP 200) for that path. Document 404 authority is the composed `:8000` server.

Unknown public path `/this-page-does-not-exist-xyz` returned the same designed 404 with public `img-src 'self' data:`. `/api/does-not-exist` returned JSON `{"detail":"Not found"}`.

Evidence: `strict-f-garage.png`, `strict-f-garage-vehicle.png`, `strict-f-garage-bad-id.png`, `strict-f-search-wagon.png`, `strict-f-garage-recheck.txt`, `strict-f-auth-csp-garage.txt`.

### CSP on private routes

`:8000` first loads of `/hub`, `/town`, `/pixels`, `/garage`, `/travel`, `/media`, `/auth/login`, `/settings`, `/account`, and `/finance/` (after `/finance` 308 to `/finance/`) returned the same private policy, ignoring nonce value:

`default-src 'self'; script-src 'nonce-…' 'strict-dynamic' 'self'; script-src-attr 'none'; style-src 'self' 'nonce-…'; style-src-attr 'unsafe-inline'; img-src 'self' data:` plus the shared artwork hosts and `https://tile.openstreetmap.org`; `connect-src 'self'`; `require-trusted-types-for 'script'; trusted-types angular angular#bundler`; `Cache-Control: no-store`.

No `'unsafe-eval'`. Script `unsafe-inline` was absent. `classify()` maps those paths to the private `finance` document policy (`apps/server/security_headers.py:127-143`). Live HTML injected the matching nonce and `ngCspNonce`. Public `/` used `img-src 'self' data:` only.

`:4210` followed documents returned 200 with no `Content-Security-Policy`. API traffic proxied through `:4210` still carried the API CSP. Document CSP authority is the composed `:8000` server.

Evidence: `strict-f-auth-csp-garage.txt`, `strict-f-owner-isolation.txt`, `strict-f-browser.txt`.

### Password-only vaults skip KDF wrap upgrade only on 404 detail `Credential wraps are not enrolled`

- Unauthenticated GET returned 401 `Login required`.
- Authenticated password-only fixture vault returned 404 `{"detail":"Credential wraps are not enrolled"}` on `:8000` and `:4210`. Fixture users have no `auth_wrapped_private_key_b64`.
- Live unlock issued that GET, received the same 404, completed, and did not show “Couldn't finish a security upgrade.”
- Skip requires HTTP 404 **and** detail `Credential wraps are not enrolled` (`vault.service.ts:322-323`). Server contract: `identity/routes.py:703-720`. Unlock still uses the stored iteration count (`vault.service.ts:410-413`).

Evidence: `strict-f-auth-csp-garage.txt`, `strict-f-browser.txt`.

### Search/auth owner isolation

- Fixture users: id 1 `synthetic`, id 2 `other`. User 2 habit name is `OTHER OWNER MARKER`. User 2 has no trips and no media entries on this seed.
- Session and fixture-pinned search for `OTHER OWNER MARKER`, `Other trip`, and `Foreign concept` returned empty results. Search for `Synthetic journey` and `Synthetic book` returned only user 1 rows.
- Unauthenticated and session `GET /api/town` omitted `OTHER OWNER MARKER`. World omitted foreign concept names. Session Pixels omitted the other-owner marker.
- Search queries `Trip.user_id == uid` and `UserEntry.user_id == uid` (`search.py:139`, `:268`). Recent refs resolve through `principal.id` (`search.py:452`). Vault `list_records` filters `EncryptedRecord.user_id` (`encrypted_storage.py:275`). Pixels counts `WHERE user_id = :me` (`pixels/router.py:61`).
- `/api/auth/me` returns only the session owner. Wrong cookie cannot assume user 2.
- Production tests: unauthenticated search 401; cross-user Kyoto/Dune rows stay invisible (`test_search.py:110-138`). This review reran those two tests: 2 passed.

Evidence: `strict-f-owner-isolation.txt`, `strict-f-writes.txt`.

### No production deploy, no dirty owner checkout changes

Review stayed in `/home/vivek/Deployments/vivek-visual-redesign`. Live targets were loopback `:4210` and `:8000`. No deploy command was run. Owner checkout `/home/vivek/Deployments/vivek-monorepo` was not opened.

---

## Notes that are not defects

- Fixture-pinned unauthenticated Town/search/Travel/Media/world 200s, and fixture HTML auto-set of `finance_session=synthetic-session`, belong to `tests/e2e/server.py`. Production composition does not pin `require_principal` and does not mint that cookie.
- `:4210` missing document CSP is `ng serve` behaviour. `:8000` served the private nonce policy on the requested documents.
- Concurrent Garage fixture writes created `Strict F wagon` during the review. They did not put the name, mileage, VIN, or plate into URLs, search, 404s, or post-lock storage.
- Unlocked Find still shows the Garage page behind the dialog. Search results themselves did not index the vehicle name.

Evidence files in this folder use the `strict-f-` prefix.
