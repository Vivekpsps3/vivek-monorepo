# Strict security, privacy, and data-integrity review

Date: 2026-12-27  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
Scope: uncommitted redesign changes.  
Standard: confirmed defects only. A finding needs a current code path or a live reproduction.

Guidance read: `apps/server/AGENTS.md`, `apps/finance/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/web/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous report: `STRICT-SECURITY-2026-12-26-c.md`.

Live checks used the disposable Town fixture on `http://127.0.0.1:8000` and the redesign UI on `http://127.0.0.1:4210`. Application source was not edited. Production data was not accessed. `/home/vivek/Deployments/vivek-monorepo` was not touched.

The Town fixture pins `require_principal` for Travel/Media/Town routes. Unauthenticated `/api/search` 200s on this fixture are fixture behaviour. Production search still requires a session (`apps/server/tests/test_search.py`). Vault routes use `get_current_user` and returned 401 without the fixture session cookie.

---

## Confirmed defects

None.

---

## Requested surfaces

### Lock / session

Private layout injects `FinanceLockService`. Same-tab Lock calls `lockNow()`. `lockFinance` wipes the DEK, then drops snapshots. Garage binds those snapshots. `finance_session` stays HttpOnly. Sign-out clears vault storage through `clearFinanceSessionStorage`.

Live: unauthenticated `GET /api/auth/me` returned 401 `Login required`. The fixture session cookie returned 200 for user `synthetic`. Unauthenticated `GET /api/vault/status` returned 401.

### CSP on `/garage` `/town` `/pixels`

`classify()` maps those paths to the private policy. Live `:8000` first loads of `/garage`, `/town`, `/pixels`, and `/hub` returned the private CSP with the shared image allowlist, including `https://tile.openstreetmap.org`. `:4210` is `ng serve` and does not apply that middleware; API traffic is proxied to `:8000`.

### Search private scope

`GET /api/search` is Travel and Media only, owner-scoped. Finance names come from already-loaded browser views. Recents persist `{app, kind, id}` only. Lock clears the typed query and drops Finance rows.

Live fixture: unauthenticated search returned 200 with empty results because this fixture pins the principal. Session search returned 200. That unauthenticated 200 is fixture behaviour, not a production leak.

### Garage opaque `gar_` IDs

Client ids are `gar_` plus 22 base64url characters. The server rejects any other Garage `client_id`. URL parse accepts only an opaque `gar_` id and `overview` / `schedule` / `history`. Route title is `Garage`. Live session list of `garage_books` returned `[]` on the freshly created vault.

### VIN / plate concealment

Saved VIN and plate stay `Hidden` until reveal. Draft fields use `type="password"` until reveal. Lock, URL apply, and reload reset the reveal flags. List meta omits VIN and plate.

### Vault lock clearing plaintext

`VaultService.lock()` wipes the DEK and calls `clearDekLocal()`. Garage `invalidate()` clears in-memory books and drafts. Destroy also drops private state.

### KDF wrap skip

Skip requires HTTP 404 **and** detail `Credential wraps are not enrolled`. Any other 404 increments `kdfUpgradeFailures`.

Live: unauthenticated `GET /api/auth/passwordless/credentials` returned 401. The password-only fixture vault returned 404 `Credential wraps are not enrolled`. Vault status showed `kdf_iterations` 600000.

### `/auth/me` live cookie

`GET /api/auth/me` uses `get_current_user`. Missing cookie returns 401. The browser probes `/api/auth/me` with credentials.

### Unknown 404

Unknown document routes return designed HTML 404. Live `GET /garage/not-a-document` returned 404 with no Garage, VIN, or `gar_` text.

### Redesign plaintext

Garage production code does not write book plaintext to `localStorage`, `document.title`, or `console`. Upserts send ciphertext only. Finance persistence treats `garage_books` as foreign and does not decrypt it. Writes reject Garage schema ≠ 2 and any Garage indexes.
