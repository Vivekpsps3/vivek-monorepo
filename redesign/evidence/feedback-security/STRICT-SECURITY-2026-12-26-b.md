# Strict security, privacy, and data-integrity review

Date: 2026-12-26  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
Scope: uncommitted redesign changes. Read-only except this file.  
Standard: confirmed defects only. A finding needs a current code path or a live reproduction.

Guidance read: `apps/finance/AGENTS.md`, `apps/web/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/web/src/app/town/AGENTS.md`, `apps/web/src/app/pixels/AGENTS.md`, `apps/server/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous reports: `STRICT-SECURITY-2026-12-25.md`, `STRICT-SECURITY-2026-12-26.md`.

Live checks used `http://127.0.0.1:4210` with synthetic cookies against the Town fixture API. `:8000` was not restarted. Application source was not edited.

---

## Confirmed defects

None.

---

## Requested surfaces

### Garage vault policy

- `garage_books` is a recovery-owned, v2-only collection with opaque `gar_` ids and no indexes (`encrypted_storage.py:79-87`, `:187-191`, `:298-306`).
- List returns owner ciphertext, including a non-v2 row if one exists (`encrypted_storage.py:268-281`; `test_vault_garage_collections.py:559-590`). The client marks `schema_version !== 2` unreadable (`garage-store.service.ts:287-291`).
- Finance persistence treats `garage_books` as foreign and does not decrypt it (`encrypted-store.persistence.ts:42-48`; spec `:99-135`).
- Live list returned two schema-2 books with opaque ids and no indexes. Ciphertext was not JSON plaintext.
- Empty still requires a successful read. Locked, absent, expired, unavailable, and incomplete stay distinct on the Garage page.

### Opaque `gar_` ids

- Client ids are `gar_` plus 22 base64url characters (`garage-ids.ts:1-17`). Server rejects any other Garage `client_id` (`encrypted_storage.py:190-191`).
- Book parse requires `book.id === clientId` and a Garage id (`garage-book.ts:174-179`).
- Live vehicle URLs were `/garage?v=gar_…`. Titles stayed `Garage`.

### Lock / logout

- Private layout constructs `FinanceLockService` for every private document (`private-layout.component.ts:159`). That starts remote-lock delivery and idle watching (`finance-lock.service.ts:57-63`).
- Same-tab Lock calls `lockFinance` (`private-layout.component.ts:498-499`). Garage and Health drop plaintext from lock snapshots (`garage-page.component.ts:253`; `garage-store.service.ts:137`; `health-room.component.ts:516`).
- Live: after opening `/garage` and unlocking, Lock hid vehicle names and showed the locked gate. A second tab Lock on Hub also cleared `/garage` and `/town/clinic`.
- Sign-out cleared the session, left `/auth/login`, and a revisit of `/garage?v=gar_…` did not show vehicle names.
- Search lock cleared the typed query (`search-dialog.component.ts:416-425`). Live Find query `Savings` became empty after Lock.

B5 from the morning report is closed: Garage and Clinic no longer depend on a prior Finance visit to receive remote lock.

### CSP on `/garage` `/town` `/pixels`

- `classify()` maps those paths to the private `finance` document policy (`security_headers.py:137-143`). Private `img-src` includes the shared artwork/tile allowlist (`security_headers.py:216-218`).
- `expects_shell` includes `/garage`, `/town`, and `/pixels` (`security_headers.py:173-191`).
- Earlier in this review, the composed Town fixture server returned that private nonce/Trusted Types policy for `/garage`, `/town`, and `/pixels`. `:4210` is `ng serve` and does not apply that middleware; API responses proxied through `:4210` still carried the API CSP.

### KDF wrap skip

- Skip requires HTTP 404 **and** detail `Credential wraps are not enrolled` (`vault.service.ts:322-323`). Any other 404 increments `kdfUpgradeFailures` (`vault.service.spec.ts:179-194`).
- Server contract: `identity/routes.py:713-720`.
- Unlock still requires stored salt, iterations, and wrap (`vault.service.ts:411-414`). Live vault status used `kdf_iterations` 600000.
- Live password-only fixture: `GET /api/auth/passwordless/credentials` returned 404 `{"detail":"Credential wraps are not enrolled"}`. Unlock completed and the security-upgrade toast did not appear.

### Private fields in titles and URLs

- Garage route title is `Garage` (`garage.routes.ts:7`). Live titles stayed `Garage` with a vehicle open.
- URL parse accepts only an opaque `gar_` id and `overview` / `schedule` / `history` (`garage-url.ts:20-42`). Return/unlock allowlist matches (`return-context.ts:100`).
- Live `/garage?v=BlueHatch` showed “Entry unavailable” and did not render vehicle names.
- Town titles stayed `Town` / `Town · Clinic`. Pixels titles stayed `Pixels` / `Day in Pixels`. Pixels URLs carried civil year/day only.

### `FinanceLockService` idle / remote lock

- Root service listens for validated remote notices and starts idle watching from `vault.unlocked$` (`finance-lock.service.ts:57-63`, `:150-164`).
- Private shell injection means Garage and Health documents construct that service even when Finance layout never mounts (`private-layout.component.ts:159`).
- Live remote lock from Hub cleared Garage and Clinic in the other tab.

### Password-only vaults

- The live Town fixture vault exists, unlocks with the stored passphrase wrap, and has no enrolled credential wraps.
- Background KDF upgrade skipped on the enrolled-wrap 404 and did not toast.
- Password-only unlock still ran PBKDF2 against the stored vault wrap. Lookup without enrolled wraps remains a decoy (`identity/routes.py:271-282`); session unlock is the live path used here.

---

## Verdict

No confirmed security, privacy, or data-integrity defect in the requested surfaces. Prior B1–B5 items from 2026-12-25 and 2026-12-26 are closed in current code and in the live `:4210` checks above.
