# Strict security, privacy, and data-integrity review

Date: 2026-12-26  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
Scope: uncommitted redesign changes. Read-only except this file.  
Standard: confirmed defects only. A finding needs a current code path or a live reproduction.

Guidance read: `apps/server/AGENTS.md`, `apps/finance/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/web/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous reports: `STRICT-SECURITY-2026-12-25.md`, `STRICT-SECURITY-2026-12-26.md`, `STRICT-SECURITY-2026-12-26-b.md`.

Live checks used the disposable Town fixture on `http://127.0.0.1:8000` and the redesign UI on `http://127.0.0.1:4210`. `:8000` and `:4210` were not restarted. Application source was not edited. Production data was not accessed. `/home/vivek/Deployments/vivek-monorepo` was not touched.

The Town fixture pins `require_principal` to user 1 for Travel/Media/Town routes (`tests/e2e/server.py`). Vault routes still use `get_current_user` and returned 401 without the fixture session cookie. Production `create_app` leaves `Dependencies.principal` unset (`apps/server/main.py:59-62`, `:357-359`; `production_app` at `:364-367`). Unauthenticated `/api/search` 200s on this fixture are fixture behaviour. Production search still requires a session (`apps/server/tests/test_search.py:110-121`).

---

## Confirmed defects

None.

---

## Requested surfaces

### Lock / session

- Private layout constructs `FinanceLockService` for every private document (`private-layout.component.ts:159`). That starts remote-lock delivery and idle watching from `vault.unlocked$` (`finance-lock.service.ts:57-63`). `unlocked$` is a `BehaviorSubject`, so a restore that finishes after construction still starts the idle timer.
- Same-tab Lock calls `lockNow()` (`private-layout.component.ts:500-501`). `lockFinance` wipes the DEK, then drops lock snapshots (`lock-finance.ts:42-46`). Garage and Health bind those snapshots (`garage-page.component.ts:253`; `garage-store.service.ts:137`; `health-room.component.ts:516`).
- Session cookies stay HttpOnly for `finance_session` and readable for CSRF (`identity/session.py:80-101`). Sign-out clears local vault storage through `clearFinanceSessionStorage` (`session.service.ts:70-75`; `public-session.ts`). `VaultService` also locks on `cleared$` (`vault.service.ts:85`).
- Live `:4210`: Garage opened locked, unlocked with the disposable passphrase, then same-tab Lock removed the vehicle name and `finance-vault-present`. A Hub Lock in another tab cleared `/garage?v=gar_…` to the locked gate and cleared `/town/clinic` to “Vault locked”. Sign-out landed on `/auth/login`; revisiting the opaque Garage URL stayed on login and showed no vehicle name.

B5 from the morning report remains closed: Garage and Clinic receive remote lock without a prior Finance visit.

### Vault

- Unlock still requires stored salt, iterations, and wrap (`vault.service.ts:411-414`). Live vault status used `kdf_iterations` 600000 and an empty recovery wrap.
- Finance persistence treats `garage_books` as foreign and does not decrypt it (`encrypted-store.persistence.ts:42-48`; spec `:99-135`).
- List returns owner ciphertext for the requested collection (`encrypted_storage.py:268-281`; vault router `:85-106`). Live Garage list returned two schema-2 books. Ciphertext was not JSON plaintext. Response fields were collection, client id, ciphertext, versions, revision, and timestamp.
- Writes still reject Garage schema ≠ 2 and any Garage indexes (`encrypted_storage.py:298-306`). Recovery uses the same v2-only Garage versions (`encrypted_storage.py:668-671`).
- Unauthenticated `GET /api/vault/records?collection=garage_books` returned 401 `Login required`.

### Garage opaque IDs

- Client ids are `gar_` plus 22 base64url characters (`garage-ids.ts:1-17`). Server rejects any other Garage `client_id` (`encrypted_storage.py:190-191`).
- Book parse requires `book.id === clientId` and a Garage id (`garage-book.ts:174-179`).
- URL parse accepts only an opaque `gar_` id and `overview` / `schedule` / `history` (`garage-url.ts:20-42`). Return/unlock allowlist matches (`return-context.ts:100`).
- Route title is `Garage` (`garage.routes.ts:7`). Live titles stayed `Garage` with a vehicle open. Live hrefs were `/garage?v=gar_…` and the implemented tabs. `/garage?v=BlueHatch` showed “Entry unavailable” and did not render vehicle names.
- VIN and plate stay masked until reveal (`garage-page.component.html:389-409`).

### CSP on private routes

- `classify()` maps `/garage`, `/town`, and `/pixels` to the private `finance` document policy (`security_headers.py:137-143`). Private `img-src` includes the shared artwork/tile allowlist (`security_headers.py:216-218`).
- `expects_shell` includes those paths (`security_headers.py:173-191`).
- Live `:8000` `/garage`, `/town`, `/pixels`, `/hub`, `/finance`, `/travel`, `/media`, `/settings`, and `/auth/login` returned the same nonce/Trusted Types policy with the private image allowlist, `connect-src 'self'`, and `Cache-Control: no-store`.
- `:4210` is `ng serve` and does not apply that middleware. API responses proxied through `:4210` still carried the API CSP (`default-src 'none'`).

### Search private scope

- `GET /api/search` is Travel and Media only, owner-scoped by `principal.id`, and requires `require_principal` (`search.py:437-468`). Finance names come from already-loaded browser views (`finance-search.ts:150-154`). Recents persist `{app, kind, id}` only (`search-recents.ts:1-11`).
- Live fixture search for `Savings` and `gar_` returned no Garage or Finance rows. Search for `Synthetic` returned Travel trips only.
- Lock clears the typed query and drops Finance rows (`search-dialog.component.ts:416-425`). Live Find query `Savings` became empty after a Hub Lock in another tab, and the dialog showed the locked Finance row.

### Unknown 404

- Unknown document routes return designed HTML 404 with nonce injection (`frontend.py:43-48`, `:84-87`; `not_found.py`). API and missing-asset paths stay JSON 404 (`frontend.py:84-85`).
- Live `:8000` `/this-page-does-not-exist-xyz` returned HTTP 404, title `Page not found · Vivek Panchagnula`, public `img-src 'self' data:`, and no Garage, Finance, vault, VIN, or `gar_` text. Recovery links were Home, Work, About, Workspace, and Demo.
- `/api/does-not-exist` returned JSON `{"detail":"Not found"}`. `/garage/not-a-document` and `/finance/not-a-section` returned the designed HTML 404.
- `:4210` `ng serve` still serves the SPA shell for unknown paths. Document 404 authority is the composed `:8000` server.

### KDF wrap skip

- Skip requires HTTP 404 **and** detail `Credential wraps are not enrolled` (`vault.service.ts:322-323`). Any other 404 increments `kdfUpgradeFailures` (`vault.service.spec.ts:179-194`).
- Server contract: `identity/routes.py:713-720`.
- Live password-only fixture: unlock issued `GET /api/auth/passwordless/credentials` and received 404 `{"detail":"Credential wraps are not enrolled"}`. Unlock completed. The security-upgrade toast did not appear.

### Redesign plaintext leaks

- Garage production code does not write book plaintext to `localStorage`, `document.title`, or `console`. Live lock left theme, last-activity, and lock-signal keys only.
- Hub lists Garage as a destination label and `/garage` path. It does not import Garage internals.
- Search recents remain ids. Live lock cleared vault presence. Sign-out revisit of the opaque Garage URL showed the login form only.
- Garage backend marker coverage still asserts synthetic plaintext stays out of rows, logs, and responses (`test_vault_garage_collections.py`).

---

## Verdict

No confirmed security, privacy, or data-integrity defect in the requested surfaces. Prior B1–B5 items remain closed in current code and in the live `:4210` / `:8000` checks above.
