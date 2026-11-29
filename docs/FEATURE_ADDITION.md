# Feature addition

Add fields, provider fixtures, and private records through their existing owners.

## 1. Start with the feature's owner and data plane

Write a short feature contract before adding shared infrastructure:

- What can the user do, and what observation proves success?
- Which domain owns the authoritative fact and calculation?
- Is the fact public, owner-scoped SQL, encrypted browser data, or derived ephemeral data?
- What happens on load/failure/retry, session expiry, lock, account switch and route leave?
- Is there an existing source record or command to link/reuse?
- Which schema/record version, compatibility and deletion/recovery rules apply?
- Which routes, navigation placement and optional Hub/search/agenda adapters are needed?
- Which layer proves validation/math, ownership, async behavior and the actual journey?

A new field in an existing domain should normally stay there. A new app is justified
by a distinct user object/workflow, not by the desire for another route or package.
The shell composes features; it should not become their business-logic owner.

## 2. Choose the applicable recipe

| Feature class | Normal implementation owner | Shared capability to reuse | Essential evidence |
| --- | --- | --- | --- |
| Add a field/filter to an existing view | Existing model/codec/query/editor/projection | Generic field, formatter, URL/filter conventions | save/reload, unknown/legacy shape, filtering/back-forward, errors |
| Add an owned page/editor | Feature routes/view model/commands | page/field/dialog/focus/draft primitives | direct load/reload, keyboard, save/retry/conflict, route leave |
| Add SQL-backed records | Domain model/migration/query/command | principal/database/error/request lifecycle | owner isolation, constraints, transaction rollback, seeded preservation, delete/reset |
| Add encrypted records | Domain codec/store/editor | narrow vault-record/lifecycle/collection contract | post-await eligibility, version/conflict, no plaintext leakage, full restore |
| Add a provider | Domain provider adapter | deadline/budget/cache/provenance transport | offline parsing, rate/outage/partial failure, safe URLs, no saved-read IO |
| Add a cross-domain view | Composition plus app-owned source adapters | bounded loading/typed projection contracts | independent source failure, same authoritative facts, no privacy expansion |
| Add a background/feed integration | Owning domain/service plus ops contract | auth/scoped capability/revocation, bounded work | authorization/revocation/redaction, scheduling/idempotency, activation evidence |
| Add a genuinely new app | New domain plus explicit composition | existing platform/UI/storage/test recipes | one complete vertical slice, optional adapters, all relevant above guarantees |

Use several rows when the feature spans classes. That additional work is real
feature complexity; architecture should remove repeated plumbing, not hide it.

## 3. Implementation shape

A practical domain can have public entry points, models/contracts, pure rules,
queries/commands, adapters, views and tests. Create only the layers the feature
needs. Do not generate seven empty directories and a repository interface for a
one-field screen.

### Public surface

Expose routes/components intended for composition, bounded read models, commands
with typed results and small neutral capability interfaces. Avoid exporting the
entire stateful service or dozens of internal helpers “for flexibility.” Keep
concrete storage, HTTP and formatting adapters behind their owner.
An encrypted-record capability must actually support the consumer's browser-local
codec/encrypt/decrypt operations with owner/AAD/epoch constraints; envelope transport
alone must not force consumers back to the full concrete Finance vault service.

A cross-feature consumer should know the source fact's semantics and lifecycle,
not which internal BehaviorSubject/table happens to hold it. Hub/search/agenda can
request ready summaries or link references. They should not call a giant dashboard
load to retrieve five names or copy a source's ledger algorithm.

### Async ownership

For any operation that can outlive its caller:

1. Capture owner and lifecycle generation.
2. Join an existing operation when appropriate, with explicit freshness semantics.
3. Bound the overall action by deadline and connect cancellation to transport.
4. Validate external/decrypted payloads at their boundary.
5. Recheck eligibility after awaited work and immediately before publication.
6. Dispose listeners/timers/controllers with the correct route/service scope.
7. Preserve a recoverable same-session draft on expected failure/conflict.
8. Clear private derived state immediately on lock/logout/owner change.

`Promise.race` alone does not stop its losing branch from mutating state. An
unsubscribed HTTP request and a non-cancellable WebCrypto promise also require
publication guards. A repeated no-op cleanup must be safe; one consumer's exception
or disposer must not prevent another consumer from invalidating.

### Storage and compatibility

For SQL, choose the domain owner, principal scoping, parent/child constraints,
command transaction and a versioned migration. Preserve account deletion and
older-image compatibility deliberately. For encrypted records, register collection
ownership/schema/codec/limits/export/reset behavior and keep owner binding in the
protocol. Unknown versions get explicit unsupported/preservation behavior.

A card statement is not a current liability balance. A travel cost is not a Finance
transaction. A habit week is not a kept budget week. Link authoritative facts with
stable references; do not manufacture a second source of truth for convenience.

## 4. Registration checklist: necessary, optional and redundant

Current sites include `apps/web/src/app/routes.ts`, `apps/web/routes.json`, private
layout navigation, settings registry, server factory/schema composition, encrypted
allowlists, account cleanup, source adapters, test discovery and fixture reset logic.
Register each fact through its current owner and verify its security and data boundaries.

| Registration | Required when | Target behavior |
| --- | --- | --- |
| Domain/public entry point | A new feature boundary exists | small owned API with enforced imports |
| Document/Angular route | A navigable page exists | one descriptor or parity-checked route examples |
| App switcher/settings links | The feature needs those locations | explicit placement; avoid automatic top-level clutter |
| SQL metadata/migration/ownership | New SQL tables/constraints | owned registration and upgrade/delete tests |
| Encrypted collection contract | New vault collection/version | checked language subsets and all-collection restore |
| Hub/search/agenda adapter | It creates a useful cross-domain action | opt-in bounded projection using authoritative source facts |
| Provider/cache/budget policy | External IO is necessary | explicit action and network ownership, saved reads remain local |
| Source/tool/test discovery | New shipped source/spec appears | automatic inclusion or explicit reviewed ownership/exclusion |
| Fixture/seed/reset | A reproducible scenario needs records | domain-owned fixture with synthetic second owner and clock |
| Operations/recovery | New persistent/external capability appears | failure/retention/activation evidence with no invented runtime success |

Reserved server routes are not evidence the client mounts a page. Test files on
disk are not evidence CI discovers them. A list of collections is not evidence the
backup protocol restores each one. Registration checks need behavior examples.

## 5. Worked example: add one Media provider

1. Implement the provider-specific request/parser/identity adapter and fixtures.
2. Reuse shared bounded transport, cache/provenance and safe URL rules where identical.
3. Normalize to an owned typed result with explicit partial/unavailable states.
4. Invoke it from the explicit search/refresh/enrichment command, never from an
   ordinary saved-library read to silently repair records.
5. Verify quota/timeout/outage, malformed data, request counts, matching identity,
   safe artwork origins and database unit-of-work release before network IO.
6. Keep existing saved notes/ratings/links and use one authoritative record command.

A provider adapter may still require new domain rules. That is legitimate feature
work, not a reason to create an untyped universal provider object.

## 6. What a feature PR should make reviewable

State the concrete user trigger and resulting behavior; identify its domain/data
plane/public contract and any compatibility change. Include actual callers adopted,
old implementation removed, current tests proving the change and material limits.
For new storage, show lock/owner/version/reset/recovery coverage. For new routes,
show direct load, refresh, unknown404 and keyboard arrival. For provider work,
show request budgets and no provider IO on saved reads.

Use root AGENTS commands appropriate to changed files; run them locally before
opening a PR. Record exact failures instead of relabelling them as unrelated success.
Keep synthetic fixtures and private-data markers; do not debug with real decrypted
records or publish credentials. A screenshot is helpful visual evidence but does not
prove conflict/ownership/cancellation/recovery behavior.

Commands, floors, and architecture stay in [Verification](VERIFICATION.md), [Quality](QUALITY.md), [Architecture](ARCHITECTURE.md), [Security](SECURITY_MODEL.md), root [AGENTS.md](../AGENTS.md), the [deletion contract](../planning/implementation/deletion-strategy.md), and the [workflow](../planning/implementation/workflow.md). Bank CSV rules stay in [Adding a bank import](ADDING_A_BANK_IMPORT.md).

Primary sources for practices those documents already require: [Google code review](https://google.github.io/eng-practices/review/reviewer/looking-for.html), [small changes](https://google.github.io/eng-practices/review/developer/small-cls.html), [TypeScript narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html), [Angular DestroyRef](https://angular.dev/guide/components/lifecycle), [SQLAlchemy sessions](https://docs.sqlalchemy.org/en/20/orm/session_basics.html), and [W3C form validation](https://www.w3.org/WAI/tutorials/forms/validation/).

Select the next task from the [execution queue](../planning/implementation/README.md).
