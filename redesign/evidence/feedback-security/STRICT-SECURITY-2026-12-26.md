# Strict security, privacy, and data-integrity review

Date: 2026-12-26  
Worktree: `/home/vivek/Deployments/vivek-visual-redesign`  
Scope: uncommitted redesign changes (`git diff` and untracked files). Read-only except this file.  
Standard: any plausible leak or integrity hole is blocking. Confirmed vs suspected is marked on each finding.

Guidance read: `apps/finance/AGENTS.md`, `apps/web/AGENTS.md`, `apps/web/src/app/garage/AGENTS.md`, `apps/server/AGENTS.md`, `docs/SECURITY_MODEL.md`. Previous report: `STRICT-SECURITY-2026-12-25.md`.

---

## Prior findings re-verified

### B1. Closed — vault lock now clears the search query

`onVaultLock` cancels pending search, sets `query` to `''`, drops Finance rows, and does not re-issue `GET /api/search`. Tests now assert `component.query() === ''` and the combobox input value is empty (`search-dialog.component.ts:416-425`; `search-dialog.component.spec.ts:326`, `:483`, `:502`). `ui-input` binds `[value]="value()"`, so the cleared signal reaches the DOM.

### B2. Closed — Garage list returns non-v2 ciphertext

`list_records` no longer filters `schema_version` (`encrypted_storage.py:268-281`). `test_garage_list_returns_non_v2_ciphertext_instead_of_hiding_it` asserts scoped and unscoped list both return a schema-1 Garage row. The Garage store still treats `schema_version !== 2` as unreadable (`garage-store.service.ts:287-288`). Empty still requires `books.length === 0 && unreadable === 0`.

### B3. Closed — KDF 404 skip is limited to the enrolled-wrap contract

Skip now requires status 404 **and** detail `Credential wraps are not enrolled` (`vault.service.ts:322-323`). Spec covers both the enrolled-not skip and an unexpected 404 that increments `kdfUpgradeFailures` (`vault.service.spec.ts:179-194`). Unlock still uses the stored iteration count (`vault.service.ts:410-413`).

### B4. Closed — `/garage`, `/town`, and `/pixels` use the private document policy

`classify()` maps those paths to `finance` (`security_headers.py:137-142`). `test_path_classification` asserts `/garage`, `/town`, `/town/clinic`, `/pixels`, and `/pixels/day`. Route-parity `_assert_shell` requires the private image allowlist for `finance`/`travel`/`media`. `/garage` remains in `expects_shell`.

---

## Blocking findings

### B5. Confirmed — cross-tab lock and idle auto-lock do not run on Garage or Health unless `FinanceLockService` was already constructed

Same-tab Lock still calls `lockFinance` from the private shell (`private-layout.component.ts:486-487`). Garage and Health clear plaintext from `bindLockSnapshots`, which `lockFinance` runs after `wipeDek()`.

Cross-tab lock is different. `FinanceLockService` is the root listener that turns a remote lock notice into `lockNow()` → `lockFinance()` (`finance-lock.service.ts:57-58`, `:89-96`). It is constructed only when something injects it: Finance layout, vault unlock, Settings, Imports, recovery. The private shell, Garage page, Garage store, and Health room do not inject it. App config has no initializer for it (`app.config.ts`). `VaultService.hydrate()` restores the IndexedDB key and does not start lock watching (`vault.service.ts:84-86`, `:140-156`).

Hub *does* call `lockFinance` on a remote notice (`hub.component.ts:287`, `:588-597`), but Hub unmounts on `/garage` and `/town/clinic`. Search binds lock notices only to clear the Find dialog (`search-dialog.component.ts:108-109`). Garage and Health bind snapshots, not notices (`garage-page.component.ts:181`; `garage-store.service.ts:135`; `health-room.component.ts:515`). Snapshots run only inside `lockFinance`.

Idle auto-lock lives on the same service (`finance-lock.service.ts:61-63`, `:150-164`). If the service was never constructed, the idle timer never starts.

Reproduction that matches current routing:

1. Unlock, or reload with a saved browser key, then open `/hub`.
2. Client-navigate to `/garage` or `/town/clinic` without visiting `/finance`, `/settings`, or `/finance/vault/unlock` in this document lifetime.
3. Lock the vault in another tab, or wait past the idle timeout.

Impact: vehicle names, revealed VIN/plate, drafts, Health measurements, and the in-memory DEK stay in the Garage/Health tab. `finance-vault-present` is already gone in the locking tab, but this tab does not observe that as a reason to drop Garage/Health views. Garage page specs never fire a lock after a vehicle is shown. Health lock specs call `lockFinance` directly, which hides this path.

Required: start the Finance lock lifecycle for every private document, including Garage and Health, so remote lock and idle auto-lock call `lockFinance` even when Hub and Finance layout are unmounted.

---

## Areas reviewed with no blocking leak found

### Garage URLs, titles, ids

- Route title is `Garage` (`garage.routes.ts:7`). Specs assert vehicle names stay out of `document.title`.
- URLs accept only opaque `gar_` ids and `tab=overview` (`garage-url.ts:20-42`). Malformed `?v=BlueHatch` shows “Entry unavailable”.
- Return/unlock allowlist keeps only `v` as a Garage id and `tab=overview` (`return-context.ts:100`, `:224-226`).
- VIN/plate stay masked until reveal (`garage-page.component.html:109-120`, `:340-357`).
- Same-tab lock: `wipeDek()` clears presence, then `dropPrivate()` increments generation, clears books/drafts/VIN reveals, sets locked, and `store.invalidate()` (`lock-finance.ts:42-46`; `dek-holder.ts:12-18`; `garage-page.component.ts:607-623`). Store test covers lock during a held save.

### Search recents and Finance name search

- Recents persist `{app, kind, id}` only (`search-recents.ts:1-11`). Finance names resolve locally (`finance-search.ts:149-154`).
- After a same-tab lock, the typed query is gone, so Find does not re-send it.
- Unified search still sends the typed query to `GET /api/search` for Travel/Media. Site request logs omit path and query (`main.py:226-236`). Nginx access log uses `$uri` (`ops/nginx/site.conf:5`). Pre-existing.

### CSP / theme-before-paint

- Private routes listed in `docs/SECURITY_MODEL.md:328` now classify as `finance` and receive the shared private image allowlist.
- Web shell and site index still apply theme before paint. Theme boot scripts rely on shell nonce injection.

### Health lock clearing on the `lockFinance` path

- Health room binds lock snapshots and `dropPrivate()` clears entries, drafts, clinic weight, dialogs, and workout state (`health-room.component.ts:515`, `:1467-1494`). Spec `clears a landing weight draft when the vault locks` covers that path. The remaining hole is B5: those snapshots never run on cross-tab/idle lock when `FinanceLockService` is absent.

### Vault, Finance foreign collections, recovery

- Finance persistence still treats `garage_books` as foreign and does not decrypt it (`encrypted-store.persistence.ts:42-48`; spec `:99-135`).
- Writes still reject Garage schema ≠ 2. Recovery still fails closed on unsupported versions (`encrypted_storage.py:668-671`).
- Unlock still requires stored salt, iterations, and wrap.

### Logs / localStorage of decrypted books

- Garage production code does not write book plaintext to `localStorage`, `document.title`, or `console`.
- Health units in `localStorage` are owner-prefixed lb/kg and mi/km only (`health-entry.ts:334-367`).
- Search recents remain ids. Hub pins store allowlisted destination ids.
- Garage backend marker test still asserts synthetic plaintext stays out of rows, logs, and responses.

### Test fixtures vs production

- Garage backend tests use `example.com` / `example.invalid`.
- Redesign capture scripts default to loopback, not the production host.

---

## Residual / non-blocking notes

- `openVaultRecords` still does not restrict collection names. Garage and Health callers pass their own collection. Pre-existing Health surface, reused by Garage.
- Search recents key `suite-search-recent` is not owner-prefixed. Titles are not stored. Pre-existing.
- Town habit/history/stamp dialogs use `[cutOnLock]="false"`. Those surfaces are Town game state, not vault plaintext.
- `SEARCH_FINANCE` binds lock listeners after a dynamic import (`search-dialog.component.ts:106-118`). Private layout already imports Finance `public-api`, and opening Find takes longer than that import. Not treated as a plausible leftover-query path.
- Garage VIN/plate use `type=password` with `autocomplete=off`. A password-manager capture would be an unlocked-endpoint issue, which the security model lists as a non-goal.

---

## Verdict

**Not clear to ship.** B1–B4 from 2026-12-25 are closed in current code and tests. One blocking item remains: confirmed cross-tab and idle lock do not clear Garage or Health when `FinanceLockService` was never constructed in that document (B5).

Garage URL opacity, same-tab lock clearing of books/drafts, non-v2 list visibility, search-query clearing, KDF 404 scoping, and private CSP classification otherwise match the stated policy, aside from B5.
