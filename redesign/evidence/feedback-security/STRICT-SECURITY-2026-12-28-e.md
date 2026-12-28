# Strict security, privacy, and data-integrity review

Date: 2026-12-28  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
HEAD: `303564d4d072f989b2221e316af03af4a895eb29` plus uncommitted redesign work.  
Scope: live redesign UI and disposable Town fixture. Read-only except this file.  
Standard: confirmed defects only. Incomplete evidence is a fail. A finding needs a current code path or a live reproduction.

Guidance read: `redesign/MASTERPLAN.md` (Trust, lock, Garage opaque IDs, search scope), `apps/server/AGENTS.md`, `apps/finance/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/web/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous report: `STRICT-SECURITY-2026-12-27-d.md`.

Live checks used the disposable Town fixture on `http://127.0.0.1:8000` (`tests/e2e/server.py --suite town`, pid 3759288) and the redesign UI on `http://127.0.0.1:4210` (`ng serve web --port 4210 --host 127.0.0.1`, pid 3759262). Session cookies were `finance_session=synthetic-session` and `finance_csrf=synthetic-csrf`. Vault passphrase was the disposable fixture value. Application source was not edited. Servers were not restarted. The fixture was not reset. Production data was not accessed. `/home/vivek/Deployments/vivek-monorepo` was not touched. No production deploy and no owner checkout.

The Town fixture pins `require_principal` to user 1 for Travel/Media/Town/search routes (`tests/e2e/server.py:467-478`). Unauthenticated `/api/search` and `/api/town` 200s on this fixture are fixture behaviour. Production `create_app` leaves `Dependencies.principal` unset (`apps/server/main.py:59-62`, `:357-359`; `production_app` at `:364-367`). Production search still requires a session (`apps/server/tests/test_search.py:110-121`). Vault, `/api/auth/me`, and `/api/auth/passwordless/credentials` use `get_current_user` and returned 401 without the fixture session cookie.

The fixture HTML middleware also sets `finance_session=synthetic-session` (HttpOnly) and `finance_csrf=synthetic-csrf` on `text/html` responses (`tests/e2e/server.py:498-506`). That auto-cookie is fixture behaviour for local browser tests. Production `set_session_cookie` writes a server-issued token, not this synthetic value (`apps/server/identity/session.py:80-90`).

During this review the live Garage collection changed from one book to two (`gar_94Vje5YRI7dwCxzOVPRC5g`, `gar_R10gcPI5f20GnQ3n7gUweg`). This review did not create or edit those books. Checks below use the later two-book state.

---

## Verdict

**Pass.**

---

## Confirmed defects

None.

---

## Requested surfaces

### Unauthenticated `/api/auth/me`, vault, garage, search, town

| Request | No cookie | Result |
| --- | --- | --- |
| `GET :8000/api/auth/me` | 401 | `{"detail":"Login required"}` |
| `GET :4210/api/auth/me` | 401 | same, proxied |
| `GET :8000/api/vault/status` | 401 | `Login required` |
| `GET :8000/api/vault/records?collection=garage_books` | 401 | `Login required` |
| `GET :8000/api/vault/records?collection=accounts` | 401 | `Login required` |
| `GET :8000/api/vault/recovery-snapshot` | 401 | `Login required` |
| `GET :4210/api/vault/status` | 401 | `Login required` |
| `GET :4210/api/vault/records?collection=garage_books` | 401 | `Login required` |
| `GET :8000/api/auth/passwordless/credentials` | 401 | `Login required` |
| `GET :8000/api/search?q=Savings` | 200 | empty results; fixture-pinned principal |
| `GET :8000/api/search?q=gar_` | 200 | empty results; fixture-pinned principal |
| `GET :4210/api/search?q=Savings` | 200 | empty results; same fixture proxy |
| `GET :8000/api/town` | 200 | synthetic Town `Terraria-on-Sea`; fixture-pinned principal |
| `GET :4210/api/town` | 200 | same fixture proxy |

Unauthenticated Garage ciphertext stayed 401 after the two books existed. API responses carried `Cache-Control: no-store, private` and the API CSP `default-src 'none'`.

### Session cookies `finance_session=synthetic-session`

- Cookie `finance_session=synthetic-session` returned `GET /api/auth/me` 200 for user `synthetic` (id 1). A wrong cookie returned 401 `Session expired`.
- Live Playwright on `:4210` held `finance_session` as HttpOnly and `finance_csrf` as readable. Unlock and lock left the session cookie in place. Unlock copy distinguished session from vault lock: “This session is still open” and “It does not start a new session.”
- Authenticated vault status: `exists: true`, `kdf_iterations` 600000, empty recovery wrap.
- Authenticated Garage list returned schema-2 rows with `gar_` client ids. Ciphertext was not JSON plaintext and did not contain `Synthetic wagon`, VIN, plate, or `12,450`.

### CSP on `/hub` `/town` `/pixels` `/garage` `/finance`

`:8000` first loads of `/hub`, `/town`, `/pixels`, `/garage`, and `/finance/` (after `/finance` 308 to `/finance/`) returned the same private policy, ignoring nonce value:

`default-src 'self'; script-src 'nonce-…' 'strict-dynamic' 'self'; script-src-attr 'none'; style-src 'self' 'nonce-…'; style-src-attr 'unsafe-inline'; img-src 'self' data:` plus the shared artwork hosts and `https://tile.openstreetmap.org`; `connect-src 'self'`; `require-trusted-types-for 'script'; trusted-types angular angular#bundler`; `Cache-Control: no-store`.

`classify()` maps those paths to the private `finance` document policy (`apps/server/security_headers.py:127-143`). Live HTML injected the matching nonce on the theme script, module scripts, and `ngCspNonce`.

`:4210` is `ng serve` and does not apply that middleware. `/hub`, `/town`, and `/finance` 301 to the trailing-slash document. Followed `:4210` documents returned 200 with no `Content-Security-Policy`. API traffic proxied through `:4210` still carried the API CSP. Document CSP authority is the composed `:8000` server.

### Garage URLs carry only opaque `gar_` ids; VIN/plate/secrets stay out of navigation and 404s

- Client ids are `gar_` plus 22 base64url characters (`garage-ids.ts:1-17`). Server rejects any other Garage `client_id` (`encrypted_storage.py:190-191`). Writes reject Garage schema ≠ 2 and any Garage indexes (`encrypted_storage.py:298-306`).
- URL parse accepts only an opaque `gar_` id and `overview` / `schedule` / `history` (`garage-url.ts:20-42`). Route title is `Garage` (`garage.routes.ts:7`).
- Live unlocked register hrefs were `/garage`, `/garage?v=gar_R10gcPI5f20GnQ3n7gUweg`, `/garage?v=gar_94Vje5YRI7dwCxzOVPRC5g`, and the implemented `tab=schedule` / `tab=history` forms. No href carried a vehicle name, VIN, or plate. Document title stayed `Garage`.
- Live `/garage?v=BlueHatch` and `/garage?vin=SYNTHVIN000000001` showed “Entry unavailable” and did not render vehicle names, VIN, or plate.
- Hatch `gar_R10gcPI5f20GnQ3n7gUweg` stored plate and VIN. Overview showed `Hidden` until Reveal. Reveal showed `SYN-E-PLATE` and `SYNTHETICVIN000E1` while the URL stayed `/garage?v=gar_R10gcPI5f20GnQ3n7gUweg` and the title stayed `Garage`. Wagon had no stored plate or VIN, so those rows were omitted.
- Add-vehicle draft fields `#garage-plate` and `#garage-vin` were `type="password"` with `autocomplete="off"` until reveal. Cancel closed the form without a save.
- Session search for `wagon`, `Synthetic wagon`, `hatch`, `Strict G03 hatch`, `gar_94`, `SYNTHETICVIN000E1`, `SYN-E-PLATE`, `12,450`, `VIN`, and `Tire rotation` returned no Garage rows. Unlocked Find for `Synthetic wagon` and `gar_` showed “No matches in loaded data.”

### `GET /garage/not-a-document` is 404 with no Garage secrets

Live `:8000` `GET /garage/not-a-document` returned HTTP 404, title `Page not found · Vivek Panchagnula`, heading `This page is not here`, and recovery links Back, Home, and Workspace. Body scan found no `Garage`, `VIN`, `plate`, `gar_`, `garage_books`, `Synthetic wagon`, `Strict G03 hatch`, `SYNTHETICVIN000E1`, `SYN-E-PLATE`, or the live `gar_` ids. The two case-insensitive `hidden` hits were CSS `overflow: hidden` and SVG `aria-hidden`.

`:4210` `ng serve` still served the SPA shell (HTTP 200) for that path. Document 404 authority is the composed `:8000` server.

Unknown public path `/this-page-does-not-exist-xyz` returned the same designed 404 with public `img-src 'self' data:`. `/api/does-not-exist` returned JSON `{"detail":"Not found"}`.

### Vault lock clears private snapshots

- Private layout Lock calls `lockNow()`. `lockFinance` wipes the DEK, then drops lock snapshots (`lock-finance.ts:42-46`). Garage binds those snapshots (`garage-page.component.ts:254`; `garage-store.service.ts:137`). `dropPrivate()` clears books, drafts, and VIN/plate reveal flags (`garage-page.component.ts:1207-1229`).
- Live: Garage opened locked. Unlock restored `finance-vault-present`. Hatch was opened, VIN and plate were revealed, then same-tab Lock ran.
- After lock the page was `/finance/vault/unlock?next=%2Fgarage%3Fv%3Dgar_R10gcPI5f20GnQ3n7gUweg`. Body text contained no hatch name, wagon name, `SYNTHETICVIN000E1`, or `SYN-E-PLATE`. `finance-vault-present` was gone. IndexedDB `finance-vault` `dek` was absent. Remaining localStorage keys were theme, `finance-last-activity`, and `finance-vault-lock`. Those values did not contain vehicle names, VIN, or plate.
- Revisit of `/garage?v=gar_R10gcPI5f20GnQ3n7gUweg` showed “Vault locked” / “Unlock to open Garage.” No vehicle name, mileage, VIN, or plate.
- `/town/clinic` after lock showed “Finance is locked. Unlock to open Clinic.” Hub showed “Finance is locked. Unlock to see net worth.” Session cookie remained.

### Password-only wraps: `GET /api/auth/passwordless/credentials`

- Unauthenticated GET returned 401 `Login required`.
- Authenticated password-only fixture vault returned 404 `{"detail":"Credential wraps are not enrolled"}`.
- Live unlock issued that GET, received the same 404, and completed. Skip requires HTTP 404 **and** detail `Credential wraps are not enrolled` (`vault.service.ts:322-323`). Server contract: `identity/routes.py:713-720`.

### No production deploy, no owner checkout

Review stayed in `/home/vivek/Deployments/vivek-visual-redesign`. Live targets were loopback `:4210` and `:8000`. No deploy command was run. Owner checkout `/home/vivek/Deployments/vivek-monorepo` was not opened for write.

---

## Notes that are not defects

- Fixture-pinned unauthenticated Town/search 200s, and fixture HTML auto-set of `finance_session=synthetic-session`, belong to `tests/e2e/server.py`. Production composition does not pin `require_principal` and does not mint that cookie.
- `:4210` missing document CSP is `ng serve` behaviour. `:8000` served the private nonce policy on the requested documents.
- Concurrent Garage fixture writes changed book count and revisions during the review. They did not put VIN, plate, or names into URLs, search, 404s, or post-lock storage.
