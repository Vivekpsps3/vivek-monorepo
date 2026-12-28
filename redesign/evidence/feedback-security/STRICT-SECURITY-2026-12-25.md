# Strict security, privacy, and data-integrity review

Date: 2026-12-25  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
Scope: uncommitted redesign changes (`git diff` and untracked files). Read-only except this file.  
Standard: any plausible leak or integrity hole is blocking. Confirmed vs suspected is marked on each finding.

Guidance read: `apps/finance/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/server/AGENTS.md`, `docs/SECURITY_MODEL.md`, plus vault/lock/search/Garage store code.

---

## Blocking findings

### B1. Confirmed — vault lock leaves the search query and can re-send it

Search now opts out of the lock overlay cut, so the dialog stays mounted after Finance lock. Lock drops Finance *result names*, but it does not clear the typed query. If that query is a Finance account, holding, or bill name, the plaintext stays in the open input after lock.

Evidence:

- `apps/web/src/app/search/search-dialog.component.html:1` sets `[cutOnLock]="false"`.
- `packages/ui/src/ui-dialog/ui-dialog.component.ts:73-76` documents that search stays open on lock.
- `apps/web/src/app/search/search-dialog.component.ts:416-428` (`onVaultLock`) filters Finance rows and, when `q.length >= 2`, may call `loadServerResults(q, …)` again. It never calls `resetDialog()` and never clears `query`.
- `apps/web/src/app/search/search-dialog.component.html:11` binds `[value]="query()"`.
- Logout/owner change *does* clear the query (`search-dialog.component.ts:433-437`). Vault lock does not.
- Lock tests type `ky` / look for result title `Savings` in `textContent` (`search-dialog.component.spec.ts:484-498`). Input values are not in `textContent`, so those tests do not prove the query is gone.

Impact: a bystander or later user of the same unlocked browser session can read a Finance name that the user typed into Find after the vault is locked. Re-issuing `GET /api/search?q=…` after lock also sends that same string to the server again (`search-dialog.component.ts:346`, `:428`).

Required: on vault lock, clear the query (or close/reset search) in the same turn that Finance names are dropped. Do not re-send a post-lock query that may be Finance plaintext.

### B2. Confirmed — Garage list hides non-v2 books, so empty/incomplete can be wrong

Garage policy: confirm empty only after a successful read; keep locked/absent/expired/unavailable/incomplete distinct; preserve unreadable ciphertext.

The server list path now drops Garage rows whose `schema_version` is not 2. The client never sees those rows, so it cannot count them as unreadable or refuse to call the Garage empty.

Evidence:

- `apps/finance/backend/services/encrypted_storage.py:276-285` filters `schema_version == 2` for `garage_books` on collection list and on unscoped list.
- Health v2-only collections are *not* hidden this way; Health clients still receive unexpected rows and can mark them unreadable.
- `apps/web/src/app/garage/garage-store.service.ts:285-289` would treat `schema_version !== 2` as unreadable *if the row were listed*.
- `apps/web/src/app/garage/garage-page.component.ts:621-624` confirms empty only when `books.length === 0 && unreadable === 0`.
- Writes correctly reject Garage schema ≠ 2 (`encrypted_storage.py:305-306`). A non-v2 row can still exist from restore bugs, direct DB writes, or a future format. Recovery already fails closed on unsupported versions (`encrypted_storage.py:675-678`).

Impact: a vault that still holds a non-v2 Garage book can present as empty (or as fewer books than exist). That violates preserve-unreadable and empty-after-successful-read. Cap counting still sees the hidden rows (`garage_book_count` has no schema filter, `encrypted_storage.py:145-152`), so the UI can offer Add vehicle and then fail on save.

Required: return non-v2 Garage ciphertext to the owner client (as Health does) and treat it as unreadable/incomplete. Do not hide it from list.

### B3. Suspected — background KDF upgrade treats every HTTP 404 as “password-only, skip”

Password-only vaults have no enrolled credential wraps. `GET /api/auth/passwordless/credentials` returns 404 with detail `Credential wraps are not enrolled` (`apps/server/identity/routes.py:713-720`). Skipping that case is intentional (`redesign/DECISIONS.md` D18).

The client skip is broader than that contract:

```321:322:apps/finance/frontend/src/app/crypto/vault.service.ts
      // Password-only vaults have no enrolled wraps to upgrade.
      if (error instanceof HttpErrorResponse && error.status === 404) return;
```

Any 404 on that GET — missing route, proxy miss, unexpected server 404 — returns without incrementing `kdfUpgradeFailures` and without a toast. An enrolled vault whose wraps are still below the 600,000 floor would then stay on the old KDF with no retry signal.

The new test only covers the enrolled-not 404 (`vault.service.spec.ts:179-185`). Unlock itself still uses the stored iteration count (`vault.service.ts:413`); this is an upgrade-skip hole, not a skipped unlock KDF.

Required: skip only the documented “wraps are not enrolled” 404 (status *and* detail, or a dedicated status). Any other 404 must count as a failed upgrade.

### B4. Suspected — `/garage` first document load is classified as public `portfolio` CSP

`docs/SECURITY_MODEL.md:328` requires one strict private document policy for private routes, including the Travel/Media image allowlist, because SPA navigation keeps the first document’s policy.

`classify()` maps `/hub`, `/finance`, `/travel`, `/media`, `/settings`, `/auth` to private kinds. `/garage` falls through to `portfolio` (`apps/server/security_headers.py:110-139`). `/town` and `/pixels` already did this; Garage is a new private vault surface on that path.

Evidence:

- `apps/server/security_headers.py:197-201`: portfolio `img-src` is `'self' data:`; finance/travel/media get the private image allowlist.
- `apps/server/tests/test_route_parity.py:179-182` asserts OSM tiles only for finance/travel/media, so a first load of `/garage` is *tested* as portfolio.
- `expects_shell` was updated for `/garage` (`security_headers.py:167-168`), so nonce injection still happens. Script policy stays nonce/Trusted Types. The gap is classification, not missing nonce.

Impact: opening `/garage` as the first document installs the public image policy for the rest of the SPA session. Client navigation to Travel/Media then runs under the wrong policy. Garage itself does not need remote images; the integrity issue is private-route policy not matching the security model, and a session that started on Garage not matching a session that started on Hub.

Required: classify `/garage` (and, for the same model, `/town` and `/pixels`) as a private kind that receives the shared private policy.

---

## Areas reviewed with no blocking leak found

### Garage URLs, titles, ids, lock clearing

- Route title is `Garage` (`apps/web/src/app/garage/garage.routes.ts:7`). Specs assert vehicle names stay out of `document.title`.
- URLs accept only opaque `gar_` ids and `tab=overview` (`garage-url.ts:20-42`, `garage-ids.ts:1-6`). Malformed `?v=BlueHatch` shows “Entry unavailable” and does not render the book (`garage-page.component.spec.ts:286-295`).
- Return/unlock allowlist keeps only `v` as a Garage id and `tab=overview` (`packages/ui/src/return-context.ts:100`, `:224-226`).
- VIN/plate stay masked until reveal (`garage-page.component.html:340-357`).
- Lock/owner-change/disposal: page `dropPrivate()` increments generation, clears books/drafts/VIN reveals, and `store.invalidate()` (`garage-page.component.ts:187-202`, `:581-597`; `garage-store.service.ts:133-144`, `:194-200`). Store test covers lock during a held save (`garage-store.service.spec.ts:195-208`).
- Saves use expected revision, stable mutation ids, and refetch-before-retry (`garage-store.service.ts:399-417`, `:461-486`). Server requires `expected_revision` on update and 409s stale revisions (`encrypted_storage.py:399-409`).
- Opaque ids: server `GARAGE_CLIENT_ID_RE` (`encrypted_storage.py:87`, `:190-191`). No Garage indexes (`encrypted_storage.py:313-314`).
- Cap 12 enforced after flush, with a vault-row lock for Garage writes (`encrypted_storage.py:374-380`, `:442-443`). Race test expects one winner (`test_vault_garage_collections.py:204-246`). HTTPException on cap should roll back the function-scoped session; overflow test lists 12 books after 409 (`test_vault_garage_collections.py:183-192`).
- Finance persistence treats `garage_books` as foreign and does not decrypt it (`encrypted-store.persistence.ts:42-48`, `:140-143`; spec `:99-135`).

### Health lock clearing

- Health room still binds lock snapshots and `dropPrivate()` clears entries, drafts, and dialogs (`health-room.component.ts:501`, `:1300-1306`, `:1366-1392`).
- Health dialogs keep default `cutOnLock` and also `[cut]="phase() !== 'ready'"` (`health-room.component.html:553-568`). Redesign added a `cut` input; it did not opt Health dialogs out of lock cuts.

### Finance lock path

- `lockFinance` still wipes the DEK first, then snapshots, then vault lock (`lock-finance.ts:42-57`). Overlay privacy cut was added around that path (`lock-finance.ts:44-45`, `:68-69`). Failure toast copy does not include internals (`lock-finance.ts:65-67`).
- Search Finance names are bound through `bindLockSnapshots` (`search-dialog.component.ts:108-109`). Result *titles* drop on lock; the query does not (B1).

### Search recents and Finance name search

- Recents persist `{app, kind, id}` only (`search-recents.ts:1-11`). Finance names are resolved locally from already-loaded streams (`finance-search.ts:149-154`). Amounts stay out.
- Unified search still sends the typed query to `GET /api/search` for Travel/Media (`search-dialog.component.ts:346`). That is pre-existing. B1 makes it worse on lock because the query can be re-sent after lock. Discover is a Media catalog route, not a Finance query scope.

### Password-only unlock KDF

- Unlock still requires stored salt, iterations, and wrap (`vault.service.ts:410-413`). The 404 skip is only on background `upgradeKdfIfNeeded` (B3). No evidence that unlock itself skips PBKDF2.

### Toast / error copy

- Garage user-facing errors stay generic (`garage-page.component.ts:342`, `:503`; store errors in `garage-store.service.ts:47-75`). Search does not surface Finance exception text (`search-dialog.component.spec.ts:258`).
- Server still returns `Unknown collection: {collection}` and `Revision conflict for {collection}/{client_id}` (`encrypted_storage.py:183`, `:407-408`, `:580`). Garage client ids are opaque. Pre-existing for Finance ids.

### CSP / theme-before-paint

- Private web shell `apps/web/src/index.html:15-27` now applies `suite-theme` / `ft-theme` before paint. Site index does the same with `vw-theme` fallback (`apps/site/src/index.html:17-29`). Fonts are same-origin; CSP `font-src 'self'` (`security_headers.py:211`).
- Theme boot scripts are inline and rely on shell nonce injection (`security_headers.py:242-249`). `/garage` is in `expects_shell`. Runtime private documents set `x-csp-shell` (`frontend.py:82-94`).
- New HTML 404 is marked `data-document="not-found"` and served with the shell header so nonces apply (`frontend.py:43-48`; `security_headers.py:336-342`).

### Test fixtures vs production

- New Garage backend tests use `example.com` / `example.invalid` and synthetic ciphertext (`test_vault_garage_collections.py:18`, `:84-85`).
- Redesign capture scripts default to `http://127.0.0.1:8873` or `:8871`, not the production host.
- No new fixture was found pointing tests at `https://vivekpanchagnula.com`.

### Logs / analytics / localStorage of decrypted books

- Garage production code does not write book plaintext to `localStorage`, `document.title`, or `console`. Specs still poke legacy `finance-dek` as a presence stub; that is test setup, not a production write of Garage plaintext.
- Search recents remain ids. Hub pins store allowlisted destination ids (`private-layout.component.ts:439-447`).

---

## Residual / non-blocking notes

- `openVaultRecords` still does not restrict collection names (`vault-record-capability.ts:164-193`). Garage and Health callers pass their own collection. A buggy caller could list Finance ciphertext; decrypt still needs the DEK and matching AAD. Pre-existing Health surface, reused by Garage.
- Search recents key `suite-search-recent` is not owner-prefixed (`search-recents.ts:11`). Titles are not stored. Pre-existing.
- Town habit/history/stamp dialogs use `[cutOnLock]="false"`. Those surfaces are Town game state, not vault plaintext. Out of Garage/Finance lock scope unless a later change puts Health values in those dialogs.
- `list_records` unscoped filter hides only Garage non-v2 rows (`encrypted_storage.py:281-285`). Finance reindex lists all collections but decrypts only `transactions` (`vault.service.ts:555-561`).

---

## Verdict

**Not clear to ship.** Four blocking items: confirmed search-query retention on lock (B1), confirmed Garage list hiding of non-v2 books (B2), suspected over-broad KDF 404 skip (B3), suspected `/garage` CSP classification (B4).

Garage URL opacity, lock clearing of books/drafts, revision/mutation handling, Finance foreign-collection sealing, and theme-before-paint on the web shell otherwise match the stated policy, aside from the findings above.
