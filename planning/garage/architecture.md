# Garage architecture

Design baseline `65ea709f`. All names prefixed with Garage are proposals. The [experience](README.md) and [release slices](delivery.md) use these same invariants.

## Ownership and navigation

Use a lazy web feature at `apps/web/src/app/garage/` alongside Pixels. It owns its routes, forms, validation, scheduling, in-memory store, serialization, selectors and tests. Add guidance when that owner exists. Put the route beneath `PrivateLayoutComponent` in [routes.ts](../../apps/web/src/app/routes.ts). Add the exact private path to [routes.json](../../apps/web/routes.json), examples, route parity tests, the switcher and the pin allowlist. The [document server](../../apps/server/frontend.py) uses this manifest on refresh. Exclude from prerender and public navigation.

| URL coordinate | Validated values |
| --- | --- |
| `/garage` | Home, including locked and setup states |
| `v` | Random client ID of a vehicle that belongs to this unlocked owner |
| `tab` | overview, schedule, history, or a later implemented section |
| `item` | Random local identifier verified within the selected vehicle and tab |
| `add` | reading, visit or reminder, when supported by that context |

Only allow those keys through [ReturnContext](../../packages/ui/src/return-context.ts). Reject repeated or incompatible values, foreign return targets and mismatched identities. Resolve records only after a current eligible load. For unknown links show **Entry unavailable** with **Back to Garage**, and do not open a fallback editor. Keep names, free text, serial numbers, dates and prices out of routes, titles, analytics and stored navigation state. A guard covers dirty editors including query-only vehicle switches.

A lazy Garage entry exports routes and, later, a narrow `loadGarageAgenda` projection. Web composition injects that function via the shell into the Hub consumer when needed. Respect [boundary checks](../../scripts/check-shared-boundaries.py). Do not let Hub import feature internals. Use existing public UI packages and platform session context. Do not make Town depend on Garage. No gameplay events, XP or activity scoring.

## Persistence decision

Use **one encrypted book per vehicle** in a new `garage_books` vault collection. The storage unit matches the correction, concurrent edit and recovery unit. A multi-task visit, its reading and changes to appointments commit in one compare-and-swap write. There are no orphan event rows, separately persisted due counters, plaintext vehicle tables or cross-vehicle foreign keys. A merge recovery skips an existing book as a whole. The cost is re-encrypting a book for each edit and resolving conflicts even when two tabs changed unrelated visits on the same vehicle.

This is a personal log, with proposed launch bounds of 12 books per owner including archived, 384 KiB encoded UTF-8 JSON per book and no binary attachments. Check encrypted size separately. Show usage at 80%, support export and corrections, reject growth past the cap before sending and retain the current draft. Never truncate an existing book. A boundary contract must enforce the count transactionally on writes and restore, including concurrent creates. Count the final replacement state and reject over-cap imports before activation. Measure the largest supported fixture before release. If usage outgrows the model, design a versioned multi-record migration with atomic recovery grouping first. Splitting a book and reusing today's independent record merge would risk partial restores.

### Wire contract

Use [openVaultRecords](../../apps/finance/frontend/src/public-api.ts) and [VaultRecordCapability](../../apps/finance/frontend/src/app/crypto/vault-record-capability.ts). Keep the existing schema-2 encryption, authenticated metadata, owner, key version and key lifecycle. Use cryptographic random IDs (`gar_` plus 22 base64url characters from 16 random bytes). IDs never encode VINs or dates. No blind index. The server sees collection name, opaque IDs, ciphertext lengths, revisions, times and counts. Model this leakage explicitly in the [security model](../../docs/SECURITY_MODEL.md).

| Existing transport | Garage request and checks |
| --- | --- |
| GET `/api/vault/records?collection=garage_books` | One list per eligible refresh, no per-vehicle calls. Reject duplicate IDs, invalid envelopes or unsupported payloads. Revisions are local to each row, so `since_revision` cannot give a global watermark. |
| POST `/api/vault/records/upsert` | One encrypted envelope per changed vehicle. Create with null expected revision. Edit, archive and Undo with the loaded revision. Check returned identity, ciphertext, version and new revision. A different committed winner requires refetch. |
| POST `/api/vault/records/delete` | Only for explicit permanent vehicle removal. Require expected revision and check exactly one deletion. Reconcile zero or uncertain outcomes by reading again. |
| Existing counts, backup and staged restore | Include the new collection in counts and recovery. Preview names and proposed removals, apply atomically and clear participating tabs. No parallel backup format. |

The [storage policy](../../apps/finance/backend/services/encrypted_storage.py) currently separates Finance and Health. Add a disjoint Garage subset, derive recovery as their union and enforce v2-only Garage writes, reads, descriptors and staged restore validation. Align [policy parity](../../scripts/check_collection_policy.py), the Garage owner declaration and Finance's foreign set (Health plus Garage). Audit all Health-only special cases including reindex, resets and records without a collection filter. Keep Finance resets and exports scoped according to their documented purpose. The whole-vault wipe removes every domain. Update destructive copy and [admin summaries](../../apps/server/identity/admin.py) wherever they still refer to Finance alone.

Use existing storage tables. No Alembic migration unless implementation changes physical schema. Avoid adding an unbounded full-vault fetch in Garage or increasing unrelated Finance loads. Verify current limits across all collections including 512,000 decoded ciphertext bytes per row, 200 rows per batch and [portable recovery](../../apps/finance/frontend/src/app/crypto/recovery-bundle.ts) limits of 10,000 records, 16 MiB plaintext and 24 MiB file size. A vehicle fitting its own cap does not guarantee the entire vault fits. Preserve explicit overflow failure without a partial backup. Check older bundles in both modes. Merge preserves current books. Replace shows any Garage removals even if the file predates Garage, and requires the existing exact confirmation. Old pending stages with different collection sets must fail closed and offer discard and re-preview.

### Decrypted payload v1

This is the domain version inside a v2 envelope. All nested IDs are random and stable. Dates are validated Gregorian civil days. Store separate creation and correction instants in UTC. Reject unknown versions or fields without reserializing them. Add a new domain version for each incompatible expansion and retain prior decoders.

| Entity | Required data and rules |
| --- | --- |
| Book | format, id equal to client ID, latest mutation ID, created/updated instants, vehicle, readings, meter segments, tasks, visits. Validate unique IDs, references, ranges, allowed enum values and valid units on decrypt and before save. |
| Vehicle | name (1–60), distance unit, IANA zone, currency. Optional metadata from the profile, acquired day and archive day. Do not edit a physical unit into a different unit. Convert only presentation. |
| Reading | id, measured day, sequence within day, meter segment ID, original decimal distance and unit, source type. Optional visit reference must point back to the same reading. Only one reading per visit. |
| Meter segment | id, start day and sequence, opening gauge, optional previous closing gauge and previous segment. Require a single ordered chain. Missing closing gauge breaks comparability across that transition. |
| Task | id, name (1–80), category, active/paused/archived, once or repeating, versioned rule with first targets or baseline, positive intervals and optional nonnegative warning leads. Optional snooze with occurrence key and resume day. |
| Visit | id, performed day, within-day sequence, work items (task ID and title snapshot or custom label), optional reading ID, shop, invoice reference, amount, plain note up to 2,000 characters. Reject duplicate task IDs within one visit. Keep referenced tasks archived. |
| Amount | Currency and signed-safe integer minor units with supported currency precision. Visits use nonnegative totals only. Store absence distinctly. Sum exactly per currency and guard overflow. |
| Later versions | Observations, appointments, term renewals, tire periods and energy sessions live inside the same vehicle book, with stable references to a visit or reading. A derived amount or mileage does not become another paid item or reading. |

### Deterministic scheduling

Implement one pure projection from validated book plus `asOf`, with no network, storage, timers or framework injection. The editor preview, vehicle view and Hub call it. A returned row has task ID, occurrence key, basis visit or baseline, due day and/or distance, signed remaining amounts, states per axis, uncertainty reason, visibility and next action.

1. Compare civil dates in the vehicle zone. Convert today from the passed instant. Recompute at zone midnight, foreground resume and zone change. Preserve stored dates. Reject invalid days, nonexistent appointment times and ambiguous local times without an explicit offset choice.
2. Order visits and readings by occurrence day, explicit sequence and stable ID. Backfills fit between neighboring readings in the same segment. Reject decreases and future measured days. A replacement with two known readings gives the next segment an offset equal to previous continuous closing distance minus new opening distance. Never bridge an unknown gap. Use fixed-point integers, for example millimetres with 1 mi = 1,609,344 mm and 1 km = 1,000,000 mm. Parse up to three decimals, round once at ingestion to the nearest millimetre and retain entered precision. Never decide status from a rounded label.
3. Choose the latest linked completion at or after the effective manual baseline. The baseline may be tied to an existing visit and follows its correction. Before first completion, use the owner's explicit first targets if present. After completion, add calendar months to the performed day, clamp to the target month's last day, then add the distance interval to the completion reading independently. Never take an unrelated reading as the completion mileage. An unknown completion mileage leaves that axis unknown until corrected or explicitly rebased. A completed one-off leaves the queue.
4. For each configured axis compare target minus observed value. Negative means past target, zero due, positive up to the inclusive lead means coming up and larger means later. Proposed defaults are 14 days and 300 mi or 500 km, editable at setup. Neither interval is a maintenance recommendation. Flag readings older than 30 days as stale. Known crossings remain due, and a stale reading below target leaves current distance status uncertain. On a missing axis, keep the other axis visible.
5. Sort by past target, due, coming up, needs details, then later. Show uncertainty alongside any known urgent result. Break ties by due date with unknown dates last, then case-folded name and ID. Never divide distance by time or predict a date. Suppress paused, archived and completed items from active groups. Snoozes expire at the start of the selected day and apply only to the same task ID, rule revision, anchor ID and target pair.
6. Editing, deleting or undoing replays from source facts, including the previous completion and current reading. Block removal of referenced readings until the owner resolves dependents. Editing a linked visit removes its owned reading only when unreferenced elsewhere. Preview affected reminders and totals. A later matching visit wins over a historical insertion.

Example with an owner-entered interval of 6 months or 5,000 mi and a visit on 31 Aug 2026 at 37,000 mi. The targets are 28 Feb 2027 and 42,000 mi. On 12 Dec 2026, a reading of 42,180 mi makes the item 180 mi past target despite the later date. A new visit that day at 42,180 mi moves the thresholds to 12 Jun 2027 and 47,180 mi. Undo restores the original limits. A second vehicle's thresholds never move.

## Concurrency and integration

- Scope work to the session revision, concrete owner, lock generation, route and request generation. Use the platform session, `bindLockSnapshots`, the bounded-work utilities and teardown. Recheck eligibility after each await and before send, render, toast or export. Release subscriptions, abort pending work, clear references, revoke blob URLs and drop selection on invalidation. Keep no plaintext in durable storage.
- Serialize mutations per vehicle. Assign a random mutation ID before encrypting and retain it during an uncertain network outcome. Re-read on timeout. A matching mutation ID and content confirms success. If the base revision is unchanged offer Retry with the same identity. If it changed, show a comparison and require an explicit decision. Never automatically replay a stale draft. On Undo write the inverse against the confirmed revision only.
- Other tabs may receive an invalidation signal without vehicle data. Re-read on focus. Preserve eligible drafts and mark conflicts. Suppress late loads, saves and old-owner errors. Decrypt with bounded concurrency and allow independent healthy vehicles to open when one book is unreadable. Incomplete fleet totals remain marked incomplete.
- Hub is an opt-in consumer. A shell provider supplies a bounded, lazy, unlocked-only function returning source state and dated occurrences within the requested window. Share one read across compact and agenda views. Include opaque links, date and minimal label only. Preserve Hub's 14-day and overdue behavior. Keep distance-only work and deferral semantics in Garage. A lock clears its rows before another render and must not clear unrelated sources.
- Exclude photos, original receipts and external links at launch. Keep only a short receipt reference. Any future attachment transport needs a separate size, privacy, deletion and recovery design. Exported plaintext leaves vault protection. Require a deliberate preview, use safe text rendering and neutralize spreadsheet formulas.
