# Security model

This app uses server-blind user data storage for finance data until the owner
enables Finance API access. Before enable, the browser owns finance plaintext
and the backend owns only ciphertext, auth, sync metadata, and account
administration. After enable, the server holds a derived ledger key, not the
master DEK, and `/api/finance/*` can return decrypted ledger JSON to keys with
`finance:read`. Health, Immich, notes, and frame bindings stay closed.
`/api/vault/*` stays ciphertext. Locking the vault does not disable the API.

## Goal

Protect user finance data from database readers, backups, admin tooling, and
normal apps/finance/backend/server operators. Admins should be able to manage accounts,
disable access, reset contents, and delete data, but they should not be able to
decrypt user finance records or reset vault access.

## Non-goals

- Protect against a fully malicious server that serves modified JavaScript to
  capture vault passphrases.
- Protect against a compromised browser, extension, or endpoint after the user
  unlocks their vault.
- Make admins able to recover user finance data after vault secrets are lost.

If malicious frontend delivery is in scope, the app needs a trusted client
distribution model such as a signed static bundle, native wrapper, or local app.
A normal web deployment can still make the database and backend server-blind, but
the operator controls the code delivered to browsers.

## Required architecture

1. Browser generates a random per-user data encryption key and signing keypair.
2. Browser wraps the data key and signing private key with a vault passphrase-derived key only (no recovery-key path).
3. The backend stores the signing public key, encrypted wraps, and a hash of each short-lived, single-use login challenge.
4. Vault passphrases, signing private keys, and unwrapped data keys never reach the backend.
5. Browser signs an account-bound challenge locally; only the public-key verification result creates a session.
6. The session is an HttpOnly cookie (plus a readable CSRF cookie), not the vault passphrase. `SESSION_DAYS` is the lifetime, and each authenticated request slides that lifetime forward. The unwrapped data key persists in this browser as a non-extractable `CryptoKey` in IndexedDB (see Browser vault key storage below) so a reload stays unlocked. Lock vault and sign out delete that stored key. The passphrase is never written to a cookie, token, or the server.
7. Browser encrypts finance records before upload and decrypts them after download.
8. Backend stores ciphertext, non-sensitive sync metadata, and optional blind indexes only; it never computes over private plaintext.

## Browser vault key storage

The data encryption key is generated in the browser from 32 random bytes and
imported as a non-extractable AES-GCM `CryptoKey` (`extractable: false`,
usages encrypt and decrypt only) in
`apps/finance/frontend/src/app/crypto/vault-crypto.ts`. The same raw bytes are
wrapped with the passphrase-derived key for server storage; the `CryptoKey`
itself is never exported.

For reload persistence the key is stored as a `CryptoKey` object in IndexedDB:
database `finance-vault` (version 1), object store `keys`, record id `dek`
(constants in `apps/finance/frontend/src/app/crypto/dek-store.ts`). The record
also carries the owning user id, the blind-index keys below, and the
blind-index progress fields. A `localStorage` presence flag,
`finance-vault-present`, holds only the owning user id; a restore succeeds
only when the flag and the record owner both match the signed-in user.
`localStorage` no longer holds the key itself.

Legacy migration: browsers that still hold the pre-FK1 design — the raw key,
base64-encoded, in `localStorage` under `finance-dek` — import that item on
the first restore, persist it to IndexedDB with `blind_index_version` 1, and
then delete the `localStorage` item. An unusable legacy value (not 32 bytes)
clears both stores and leaves the vault locked.

Blind indexes use an HMAC subkey derived from the data key with HKDF-SHA256
(empty salt, info `finance-blind-index-v1`): a 256-bit, non-extractable,
sign-only HMAC key. The pre-upgrade index, computed with an HMAC key imported
directly from the raw data-key bytes, is kept as the legacy index. Both
subkeys are attached to the data key object with a `WeakMap`, so callers keep
using `hmacBlindIndex(dek)` and `adoptBootstrapVault(dek)` unchanged. New
writes use the HKDF index immediately. Lookups always union the HKDF index
and the legacy index, including after the migration below completes.

A background batch migrates stored blind indexes: `blind_index_version` stays
at the integer 1 until the batch finishes, then becomes 2. Visited records are
tracked as `${collection}/${client_id}` tokens, persisted in `progress:<userId>`
records in the same IndexedDB store, and a second unlock joins an in-flight
batch rather than rewinding it. New and bootstrapped vaults start at version 2.

Re-wrap (passphrase or KDF-iteration change) decrypts the stored passphrase
wrap to the raw bytes and re-wraps them under the new passphrase-derived key.
It does not export the in-memory key, which is non-extractable in any case.

Lock and sign out delete the IndexedDB `dek` record, the
`finance-vault-present` flag, and any legacy `finance-dek` item. They leave
the blind-index progress records in place; deleting the whole
`finance-vault` database is test-only cleanup.

## Plaintext allowed on the backend

- User account identity and role data in `users`.
- Sessions, CSRF token hashes, and account audit events.
- Global provider registries such as banks and brokerages.
- Public market quote cache, subject to the holdings privacy decision below.
- Encrypted record metadata: owner user ID, collection name, client record ID, schema version, key version, timestamps, and sync revision.

## API keys

Identity stores HMAC-SHA256 hashes of `vk_<kind>_<env>_<keyid>_<secret>` keys.
The pepper is `SITE_API_KEY_PEPPER`, or a file beside the database when that
variable is unset in development. Lists show metadata and last4 only. Mint and
rotate require a vault challenge with purpose `api_key_mint` or `api_key_rotate`.
Login proofs cannot mint. Admin routes, vault ciphertext, key management,
calendar feed management, FlightAware secret writes, and Town game writes stay
session-only. Logs redact `Authorization`, `Bearer`, and `vk_` prefixes.

## Plaintext not allowed on the backend

- Transaction amounts, dates, categories, descriptions, account masks, import filenames if sensitive, and dedupe source material, except on `/api/finance/*` after the owner enables Finance API access.
- Asset and liability names, amounts, dates, and notes.
- Job income, fixed expense, subscription, and payment-account details.
- Holdings symbols, shares, purchase prices, brokerage account masks, and nicknames unless the holdings quote decision explicitly accepts symbol leakage.
- Planning profiles, assumptions, generated input snapshots, and run artifacts.
- Tax document vault data. Tax document storage has been removed and should not be reintroduced without a new product/security decision.

## Login material

Passwordless login has to give the browser its own wrapped signing key before a session exists. That response is unauthenticated. It does not include the vault data-key wrap or the unused recovery wraps; those stay on the authenticated vault status route for the signed-in account.

Unknown usernames get a deterministic decoy of the same shape and wrap length, derived from `AUTH_DECOY_SECRET` or a secret file stored next to the database. Repeating a lookup must not show whether the account exists. The passwordless routes take a username only; an email is not an alias for that username, so the two identifiers do not return the same wrap. Signup is closed by default (`AUTH_SIGNUP_MODE`). Invitation enrollment is unchanged. `open` mode still reports a taken username; `invite` and `allowlist` use one failure response for a bad code, a name that is not allowed, and a name that is already taken.

The wrapping KDF is PBKDF2-HMAC-SHA256. New wraps use at least 600,000 iterations and at most 5,000,000. A stored 310,000-iteration wrap still unlocks. The browser re-wraps it on the next successful unlock, including the unlock screen for a session that is already signed in. WebCrypto does not provide Argon2id; `kdf_algorithm` on the vault is the field a later algorithm would use.

Lookup, challenge, verify, signup, and bootstrap are rate limited per IP inside the one server process. Lookup has no per-account limit. Challenge and verify share a per-(account, IP) budget, and failed verifies have a separate higher per-account cap. Once that cap is reached, only further failures are rejected. A valid signature is never counted or blocked. A signed-in wrap update is not counted against those budgets. The client address is the peer uvicorn accepted after `FORWARDED_ALLOW_IPS`; the application does not read `X-Forwarded-For`. Passwordless sign-in uses the enrolled username. An email is not accepted.

Challenge issue, verify, and username change bind the signed message to one configured origin and to the purpose (`login` or `username_change`). Allowed origins are `CORS_ORIGINS`. When that variable is unset, they are the documented development clients `http://127.0.0.1:4200` and `http://localhost:4200`, plus the same-site local server `http://127.0.0.1:8000` and `http://localhost:8000`. A present `Origin` must match one of those values. When the header is absent, the request URL's scheme and host are used only if that origin is in the same set. This check does not read `Forwarded`, `X-Forwarded-Host`, or `X-Forwarded-Proto`. A missing, malformed, or other origin receives the same 401 as a bad proof and does not create a session or rename the account. Spending a challenge is still one atomic `consumed_at` update, so a second caller changes no user or session.

## Recovery rules

- There is no password reset. Admins cannot reset a vault passphrase, generate a signing key, or alter encrypted vault material.
- There is no alternate account recovery-key path. Losing the vault passphrase still prevents sign-in/unlock; admins can only delete encrypted data and let the user start over. A portable backup and its separate password are independent recovery material, with owner-authenticated restore described below.

## Portable encrypted recovery export

Finance Settings downloads `.vvr` recovery files independently of CSV exports.
The authenticated `/api/vault/recovery-snapshot` returns only the current owner's
ciphertext and collection/schema/count descriptors derived from `COLLECTION_POLICY`.
One ordered database cursor covers every allowed collection, including empty
collections, Health and Garage. Unknown rows or unsupported versions fail the entire
snapshot. A later private collection joins recovery through that same owner
contract; no separate recovery membership list exists. Pre-Garage backups that
omit `garage_books` still restore: merge keeps current books, and replace names
those removals in the preview.

The browser verifies the current passphrase against fresh vault wraps and the
held DEK without replacing or persisting either key. A separate 12–1,024-character
backup password derives a non-extractable AES-256-GCM key using the existing
PBKDF2-HMAC-SHA256 primitive, 600,000 iterations and a fresh 16-byte salt. The
packed ciphertext uses a fresh 12-byte IV and a 128-bit authentication tag.

Version 1 is a UTF-8 JSON envelope with exactly `header` and `ciphertext_b64`.
The header has `format: "vivek-vault-recovery"`, `version: 1`, ISO `created_at`,
`kdf: "PBKDF2-SHA256"`, `iterations: 600000`, `salt_b64` and
`cipher: "AES-256-GCM"`. Additional authenticated data is the UTF-8 JSON array
of those seven values in that order. The base64 packed bytes are IV, ciphertext,
then tag. The encrypted JSON body has exactly `collections` and `records`:

```json
{
  "collections": [{"collection":"health_stats","schema_versions":[2],"count":1}],
  "records": [{"collection":"health_stats","client_id":"synthetic_health_1","schema_version":2,"key_version":1,"value":{"id":1,"marker":"synthetic-only"}}]
}
```

This is an illustrative synthetic body; real bundles include every descriptor.
The codec validates unique collection/record identities, exact fields, supported
record schemas, key versions and matching counts. Existing schema-1 Finance
ciphertext remains readable without AAD; schema 2 retains its existing
collection/client-id/schema/key-version AAD. The portable envelope does not change
that record protocol. Bundle versions and KDF work outside version 1's fixed
contract are rejected before deriving a key.

Limits are 64 collections, 10,000 records, 512,000 serialized bytes per record,
16 MiB serialized body and 24 MiB file. The server caps aggregate ciphertext at
24 MiB before producing a response. Enumeration, decryption and encryption share
one 120-second action deadline. Cancel, lock, sign-out, owner change or route
removal aborts publication, unsubscribes pending record reads, drops application
plaintext references and clears owned byte buffers. WebCrypto already in progress
cannot be cancelled; its late result is ineligible. JavaScript strings and browser
internal crypto copies cannot be promised secure erasure. No plaintext temporary
file, network upload, browser storage or log is used.

Keep both the downloaded file and backup password. Neither contains account
credentials, the source DEK, cookies, tokens, signing keys or server secrets.
Settings restore uses this same decoder before any write. It previews incoming,
existing, conflicting, restored and removed counts for each current collection.
Merge skips existing IDs. Replace offers a destination backup, requires explicit
acknowledgment and typed `REPLACE`, and includes deletions in the preview. Imported
owner metadata is rejected; destination ownership comes solely from the current
authenticated session. Source schema-1 values remain supported and are encrypted
under the current destination DEK with current schema-2 AAD/key version. Existing
transaction blind-index policy is shared with normal persistence.

Temporary `vault_restore_stages` / `vault_restore_batches` hold only bounded
destination ciphertext, index metadata and manifest checkpoints, outside active
record queries/counts. Uploads contain at most 100 records and approximately
1 MiB; server limits are 200 records / 2 MiB ciphertext per batch, 10,000 records /
24 MiB ciphertext per stage, 128 batches, two jobs per owner and a 24-hour lifetime.
Select the same file and mode after interruption or refresh to resume completed
checkpoints; password/plaintext are never persisted for resume. The encrypted file
hash identifies the source, and stages bind the destination wrap/key version and
active ciphertext/revision fingerprint. Changed credentials or active records
require a fresh preview. Pending stages can be explicitly discarded; expiry and
account reset/delete clear only their owning temporary data.

Activation is one owner-scoped SQLite write transaction: acquire the write lock,
check the preview fingerprint and complete counts, apply through existing
revision/index/upsert/delete primitives, then commit the complete result once.
Any conflict, interrupted batch, validation/write/commit failure leaves the old
active vault intact. Replaying the same committed activation returns its receipt
without rewriting records. Ordinary writes with a non-null expected revision
refuse a missing row, so an old update cannot recreate data removed by replace;
explicit new creates retain the null-revision contract. Ordinary and reindex
updates compare revisions in the SQL write itself, so a read held across activation
cannot overwrite the restored revision. A completed receipt is visible when the same file is
previewed again. Plaintext previews and held operations obey the same owner,
lock/logout, cancel and route-disposal eligibility. Fresh status reads are silent,
cancellable and never publish into the shared vault-status cache. Recovery previews
and form drafts clear through the immediate lock-snapshot hook. The existing lock
service subscribes to validated remote notices even in a Settings-only tab.

The explicit activation request is the commit boundary: a remote server that has
accepted it cannot be rolled back by a later local abort. Its outcome is wholly
old or wholly restored, and a late result cannot publish into a different owner or
locked/disposed view. On eligible success the existing lock mechanism clears all
participating tabs and cached projections; unlock reloads restored data through
the normal owners. CSV receipts, staged Fidelity workflows and edited-row-safe
Undo retain their existing semantics. These synthetic portable-recovery tests do
not establish an operational server-backup drill. Admins still cannot reset vault
credentials.

## Holdings price privacy

Manual and imported prices do not disclose symbols. After an authenticated user
unlocks the vault, the browser starts a bounded, nonblocking refresh for the
deduplicated symbols in current holdings and configured employer jobs, including
inactive or former jobs with stock history. An explicit retry, one-off quote
lookup, or Stock Lab research request also sends ticker symbols to the public
market endpoint and yfinance. The shell discloses this before or while refresh
is active and reports partial failures; a failed quote leaves the last saved
price in place.

The browser saves successful quotes inside encrypted holdings and dated employer
valuations, using the provider's trading date. Shares, values, employee purchase
contributions, cost bases, employer titles, account details, and saved scenario
inputs remain encrypted; the backend market cache stores only public
symbol-level data.

Longer-term choices if stricter holdings privacy is required:

1. Encrypt symbols and use manual/current imported prices.
2. Disclose symbols to the backend for quote lookup with a clear UI disclosure.
3. Fetch quotes directly from the browser, accepting third-party/API-key tradeoffs.
4. Serve broad public quote datasets so the browser can look up symbols locally.

Do not claim ticker symbols are server-blind when a Portfolio refresh, employer
stock price refresh, or Stock Lab request has sent them to the backend.

## Local intelligence privacy gate (SEC-001)

Client-side financial signals, detectors, and local snapshots must obey:

| Rule | Requirement |
|------|-------------|
| Network | Detectors and signal modules send **no** requests. No amounts, merchants, shares, account masks, or private evidence leave the browser. |
| Mutation | Signals never write assets, liabilities, holdings, transactions, or recurring cashflow. Actions are reversible user navigation only. |
| Evidence | Evidence strings stay in-memory or encrypted vault collections if persisted later; never server plaintext logs. |
| Ticker exception | Session price refresh, explicit retry or one-off lookup, and Stock Lab research may disclose symbols, under the holdings privacy section above. |
| Versioning | Each detector has a stable `detectorId` + version; fixtures prove deterministic outputs. |

Feature contracts for new analytics must list transmitted fields (default: **none**)
and ship unit tests that run pure detectors over synthetic fixtures.

No client-side signal/detector code currently ships; these rules bind any future implementation.

## Migration ordering

Existing schema-v1 ciphertext is decrypted locally only after account
authentication and rewritten as schema-v2 records with authenticated-record
AAD. This browser-side format upgrade remains supported.

The former server-side plaintext Finance schema and its browser-to-server
row-copy migration have been retired. Historical Finance revision
`e0f6a2b3c4d5` checks for populated legacy tables and password-only accounts before
removing empty legacy tables and migration bookkeeping. That historical chain
preserves users, vault wraps, encrypted records, blind indexes and market caches;
it is not the unified site's startup path. Unified startup validates the current
or explicitly compatible schema revision without upgrading or checking account
enrollment. See [LIFECYCLE.md](./LIFECYCLE.md) and [MIGRATIONS.md](./MIGRATIONS.md).

Password-only account migration is retired by explicit owner support decision:
`/auth/login/migrate` and `/auth/passwordless/enroll` return 404. Password-only
accounts can no longer enroll through old credentials. The release does not delete
accounts, stored password hashes or encrypted data, and existing migration-only
sessions cannot access normal authenticated routes. Already-enrolled users,
invitation/bootstrap enrollment, signing-key wraps and supported ciphertext
formats remain supported. No alternate password login or reset is introduced.

## Admin tooling

Raw SQL and metrics that expose finance details are incompatible with
server-blind storage. Admin tooling should be limited to counts, table health,
schema/migration state, account management, session revocation, and destructive
data reset.

## Verification expectations

- API responses before vault unlock contain no finance plaintext.
- Logs contain no finance plaintext.
- Admin UI contains no finance plaintext.
- SQLite database bytes contain no known finance plaintext after migration, cleanup, WAL checkpoint, and `VACUUM`.
- Wrong-user record access is rejected server-side even though payloads are encrypted.
- Tampered ciphertext or associated data fails to decrypt in the browser.

## Content Security Policy and origin isolation

The site is one origin behind the edge proxy in
[ops/nginx/site.conf](../ops/nginx/site.conf). Finance, Travel, Media, the
portfolio, and `/api` share that origin. The unwrapped finance data key is a
non-extractable `CryptoKey` stored in IndexedDB (database `finance-vault`,
record `dek`; see Browser vault key storage above), so no script can read its
raw bytes or export it. The vault passphrase is typed into the finance
document and is not stored. Any script that runs on this origin can still
retrieve and use that stored key handle and can hook the passphrase field. A
path such as `/travel` is not a security boundary.

The application (not the edge proxy) sends an **enforced**
`Content-Security-Policy`. A second policy on the proxy would be enforced as
well, so the vhost no longer sends `Content-Security-Policy-Report-Only`.
SPA shell routes set `x-csp-shell: 1`. The middleware strips that header and,
only then, writes a new nonce onto parser-inserted `<script>`, `<style>`, and
modulepreload tags. Angular roots receive `ngCspNonce` so component styles can
carry it. Any other HTML response is left untouched, so a reflected `<script>`
cannot pick up the nonce. Shell responses are `Cache-Control: no-store` so a
shared cache cannot reuse a nonce. Production Angular builds disable
critical-CSS inlining because that injects an `onload` handler, which a script
policy without `'unsafe-inline'` refuses.

| Document | Policy |
| --- | --- |
| All private routes (`/auth`, `/hub`, `/finance`, `/travel`, `/media`, `/garage`, `/town`, `/pixels`) | One strict nonce/Trusted Types policy with Angular's required named policies, `connect-src 'self'`, `frame-ancestors 'none'` and an explicit image-host allowlist for tiles/artwork. SPA navigation keeps the same policy. No blanket `https:` or HTML/script bypass. |
| Public prerenders | Nonce/strict-dynamic scripts, no private API loading and no remote artwork/tile capability. Public/private transitions use document navigation where policy changes. |
| API/health/metrics | `default-src 'none'`, no scripts, framing, images or outbound browser connections. |

The private image allowlist includes OSM tiles, TMDB, TVMaze, Cover Art Archive/Archive, Open Library, iTunes artwork, RAWG, Commons uploads, Last.fm artwork and Steam capsules. This is one common document policy, including on Finance: a narrower Finance-only image policy cannot survive a client-side route transition to Travel/Media. Paths never isolated vault storage. Strict scripting and Trusted Types apply across every private feature.

Every document policy also sets `script-src` to a per-response nonce plus
`'strict-dynamic'` (with `'self'` only as a fallback for old browsers),
`script-src-attr 'none'`, `object-src 'none'`, `base-uri 'self'`,
`form-action 'self'`, and `connect-src 'self'`. There is no
`'unsafe-eval'`. `'unsafe-inline'` is used only for `style-src-attr`, because
style attributes cannot take a nonce and Leaflet, Media covers, and a few
finance templates set them. Companion headers on every response:
`Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`,
`Cross-Origin-Opener-Policy: same-origin`,
`Cross-Origin-Resource-Policy: same-origin`, `Origin-Agent-Cluster: ?1`,
`X-Frame-Options: DENY`, and a `Permissions-Policy` that disables camera,
microphone, geolocation, payment, and the other unused powerful features.
HSTS stays on the HTTPS vhost.

`/embed` is a compact net-worth route (`docs/FRONTEND.md`). It is not an
iframe, and the repository has no `<iframe>` that loads it. Every document
sends `frame-src 'none'`, so a page on this origin cannot frame `/embed`. A
cross-origin ops page was already blocked by the previous
`X-Frame-Options: SAMEORIGIN`. `frame-ancestors 'none'` applies to finance as
well. `after-auth.ts` still sends a framed window to `/embed`, and that branch
cannot run while ancestors are denied.

Browsers POST violations to `/csp-report` (`report-uri` and `report-to` /
`Reporting-Endpoints`). The handler returns 204, counts a directive label, and
logs one JSON object per report (directive, app, blocked URL without its query,
and client address). The address is `request.client.host`. Uvicorn fills that
from the forwarded client only when the peer is `FORWARDED_ALLOW_IPS`; the
handler does not read `X-Forwarded-For`. It reads the body with a running
16 KiB cap, including chunked requests that omit `Content-Length`. The edge
`location = /csp-report` sets `client_max_body_size 16k`. Each request logs at
most 5 reports. Each budget key logs at most 30 lines per minute, IPv6 keys
are the /64 prefix, IPv4-mapped addresses (`::ffff:a.b.c.d`) use the embedded
IPv4 address, and the whole process logs at most 300 lines per minute.
A full key table drops expired entries and otherwise refuses new keys.
`site_csp_reports_total` counts every parsed report and is the authoritative
record. The log lines are samples: ten keys at the per-key cap fill the
process budget and can mute further logs for up to 60 seconds, while the
counter still increments. The handler does not store or log `script-sample`,
which could contain page text.

Trusted Types are enforced throughout the private Angular app. The vendored Leaflet adaptation creates text/element nodes instead of assigning HTML strings. Features use Angular templates and never create permissive Trusted Types policies or call `bypassSecurityTrust*`; the shared-boundary gate checks this. Negative browser probes verify that raw HTML assignment and injected scripts are refused, while normal map popups and artwork load under the same policy. Public ECDH content renders as escaped text and uses browser WebCrypto locally.

The global Referrer-Policy stays `same-origin`; only Leaflet tile image requests explicitly use `origin`, so OSM receives the origin without a private path/query. Deterministic browser tests intercept tiles and artwork instead of contacting public services. CSP reports still count attempted violations.

### Separating the finance origin

CSP does not stop script that is already allowed from retrieving and using
the stored IndexedDB key handle, or from hooking the passphrase field. The key
is non-extractable, so such script cannot copy its raw bytes, but use is
enough to decrypt records it can reach. Separating the key from other
features requires a different origin (scheme, host, and port). Doing it now,
before DNS exists, would break production, so this image
does not switch hosts.

`finance.vivekpanchagnula.com` and the apex are schemeful same-site. A CNAME
does not change cookie scope: `finance.` is a subdomain either way, and the
browser does not consult DNS to decide which cookies to send. What matters is
not setting a parent `Domain`, and using `__Host-` names so a parent-domain
cookie cannot be set at all.

All private features authenticate through the root identity session.
`apps/server/identity/session.py` validates the legacy-named `finance_session`
cookie; `apps/server/auth.py` exposes the domain principal dependency, and the
shared browser HTTP client sends the `finance_csrf` value as `X-CSRF-Token`
on writes. If Travel and Media
stay on the apex while the cookie becomes host-only on `finance.`, their login
stops. The cutover has to give them an apex session of their own before the
finance cookies move. That session must not be the vault session. Moving
Travel and Media onto `finance.` would keep login working and would also put
them back in the vault's origin.

1. DNS. Add `finance.vivekpanchagnula.com` as a record on the same host as the
   apex. Do not set a parent `Domain` on any cookie.
2. Certificate. Expand the live certificate so the existing files in
   `/etc/letsencrypt/live/vivekpanchagnula.com/` cover the new name, for
   example `certbot certonly --nginx --expand -d vivekpanchagnula.com -d www.vivekpanchagnula.com -d finance.vivekpanchagnula.com`.
3. Edge proxy. The zones `personal_site` and `personal_connections` stay in the
   `http` context of [ops/nginx/site.conf](../ops/nginx/site.conf). Add a server
   that uses those zones, the same body size, timeouts, and access log as the
   apex, and proxies to `127.0.0.1:8085`. Set `Host` to the finance name. Keep
   HSTS. Do not add a `Content-Security-Policy`. `location = /csp-report` uses
   `client_max_body_size 16k`. This file is not applied by the deploy workflow;
   after editing the host copy, run `nginx -t && nginx -s reload` on nginx-edge.
   After the finance host serves the app, redirect apex `/finance`, `/hub`,
   `/auth`, and `/api` to the finance host and send `Clear-Site-Data: "storage"`
   on those redirects so the apex vault key storage (the IndexedDB
   `finance-vault` database, its presence flag, and any legacy `finance-dek`
   item) is deleted. That header
   clears every apex site store, including Travel and Media preferences, the
   first time a browser hits a retired finance URL. Do not publish the DNS name
   before this cutover.

```nginx
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name finance.vivekpanchagnula.com;
    ssl_certificate /etc/letsencrypt/live/vivekpanchagnula.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/vivekpanchagnula.com/privkey.pem;
    access_log /dev/stdout personal_site;
    error_log /dev/stderr warn;
    client_max_body_size 10m;
    client_body_timeout 15s;
    client_header_timeout 15s;
    send_timeout 60s;
    limit_conn personal_connections 40;
    limit_req zone=personal_site burst=100 nodelay;
    limit_req_status 429;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy same-origin always;
    location = /csp-report {
        client_max_body_size 16k;
        proxy_hide_header x-csp-shell;
        proxy_pass http://127.0.0.1:8085;
        proxy_http_version 1.1;
        proxy_set_header Host finance.vivekpanchagnula.com;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Request-ID $request_id;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
    location / {
        proxy_hide_header x-csp-shell;
        proxy_pass http://127.0.0.1:8085;
        proxy_http_version 1.1;
        proxy_set_header Host finance.vivekpanchagnula.com;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Request-ID $request_id;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }
}
```

4. Application follow-up, only after that host answers. This is intentionally
   not in the current image:
   - Serve the finance shell, `/hub`, `/auth`, and `/api` only when `Host` is
     `finance.vivekpanchagnula.com`.
   - Before that gate flips, issue Travel and Media an apex session that is
     not `finance_session`. The current suite session is shared
     by the server identity dependency and root web platform. A future host split
     must migrate both together; the retired domain static clients are removed.
   - Rename the finance cookies to `__Host-finance_session` and
     `__Host-finance_csrf` with `Secure`, `Path=/`, and no `Domain`. The
     `__Host-` prefix makes the browser reject a `Domain` attribute, so an
     apex script cannot plant `Domain=vivekpanchagnula.com` over the session
     or shadow `finance_csrf`. `__Host-` requires HTTPS. Local HTTP dev keeps
     the current names until the split.
   - On the apex shells that remain, clear the stored vault key once at
     startup — delete the IndexedDB `dek` record and the
     `finance-vault-present` flag and remove any legacy
     `localStorage` `finance-dek` item (`clearFinanceSessionStorage` in
     `dek-store.ts` does all three) — so a browser that never hits the
     redirect still drops the old key. Do that only at cutover. Doing it while
     finance still shares the apex origin would delete the live vault key.
     `Clear-Site-Data: "storage"` on the apex redirects covers browsers that
     never load those shells again.
   - Preserve the root build `<base href="/">` and review all public/private route ownership at host cutover.
   - Point hub links at `https://finance.vivekpanchagnula.com/hub`.
   - Set `CORS_ORIGINS` to `https://finance.vivekpanchagnula.com` only.
   - Re-run the browser CSP check against both hosts.

`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Resource-Policy: same-origin` keep other sites from embedding
or scripting these responses. They do not split `/travel` from `/finance`.

## Atomic credential rotation

Authenticated clients read `/api/auth/passwordless/credentials` for a coherent pair
of signing-key and DEK wraps plus `wrap_revision`. A POST to the same route requires
CSRF, `expected_wrap_revision`, both replacement wraps and a fresh signed
`credential_rotation` challenge bound to the configured origin and current owner.
Login and username-change proofs cannot authorize this operation. New wraps obey
the current KDF floor; historical wraps remain readable at their stored iterations.
The browser must rewrap the same signing private key and raw DEK locally, with fresh
salts, rather than exporting a non-extractable key or rewriting encrypted records.
The server cannot inspect the encrypted key contents to enforce key continuity.

One transaction consumes the proof, compares/advances the shared wrap revision,
writes both wraps, and revokes the owner's other server sessions. The requesting
session keeps its existing cookie and CSRF token. An exception, stale revision or
commit failure rolls back the complete operation, including challenge consumption
and revocations. A retry after rollback still needs an unexpired proof; a committed
proof cannot be replayed. Record ciphertext, blind indexes, key versions, signing
public key and legacy recovery columns are unchanged.

Finance Settings provides current/new/confirm passphrase controls under its existing
Finance route; Account's data/security link opens that route. Both passphrase changes
and nonblocking same-passphrase KDF upgrades use this atomic operation. Each wrap
keeps at least its stored work factor and the current floor. The independent signing
and DEK PUT endpoints are retired with 410 and reload guidance, so a delayed old-tab
upgrade cannot revert a successful rotation. Historical low-iteration reads/unlock,
legacy recovery columns and applied migrations remain supported.

On passphrase-change success the requesting session deliberately keeps its cookie
and CSRF, while the existing Finance lock lifecycle clears its local key, persisted
key, cached projections and form drafts, and locks participating same-origin tabs.
Unlock with the new passphrase to continue. Automatic KDF upgrades retain the
requesting unlocked state and use the endpoint's same other-session revocation
policy. No new key, ciphertext rewrite, record-store or lock listener is introduced.

Every operation has a 120-second deadline, cancellable HTTP reads/writes and
owner/session/lock guards after async work. Lock, logout, owner/session revision
change, disposal and manual supersession clear owned passphrase/key references;
late WebCrypto results cannot publish. Strings/internal browser crypto copies cannot
be promised secure erasure. Same-session conflicts/network failures retain the form
draft for deliberate retry with fresh metadata and proof. A lost response after the
server accepted a POST cannot undo the committed change: try the new passphrase
before retrying. Revoking a session cannot erase keys/plaintext already held in a
remote browser; offline/other-origin clients are bounded by their next request.
