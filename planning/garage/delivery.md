# Delivery and validation

This is a proposed sequence for [Garage](README.md). The [architecture](architecture.md) owns the data contract. When a proposal enters the active roadmap, add an exact issue packet, verification profile, dependencies and conflicts following the [workflow](../implementation/workflow.md). Use [common acceptance](../product-revamp/acceptance.md) for each slice. Split a large change before implementation while preserving its acceptance rows.

| Key | Outcome | Release | Requires |
| --- | --- | --- | --- |
| [G01](https://github.com/Vivekpsps3/vivek-monorepo/issues/756) | Add Garage to the encrypted vault and portable recovery policy | Core | None |
| [G02](https://github.com/Vivekpsps3/vivek-monorepo/issues/757) | Open a private Garage and add the first vehicle | Core | G01 |
| [G03](https://github.com/Vivekpsps3/vivek-monorepo/issues/758) | Capture reliable odometer readings and handle meter replacements | Core | G02 |
| [G04](https://github.com/Vivekpsps3/vivek-monorepo/issues/759) | Build an explainable date and distance reminder schedule | Core | G03 |
| [G05](https://github.com/Vivekpsps3/vivek-monorepo/issues/760) | Save a multi-task service visit and reverse it safely | Core | G04 |
| [G06](https://github.com/Vivekpsps3/vivek-monorepo/issues/761) | Make the fleet overview and service history useful at a glance | Core | G05 |
| [G07](https://github.com/Vivekpsps3/vivek-monorepo/issues/762) | Archive, restore and deliberately remove a vehicle | Core | G06 |
| [G08](https://github.com/Vivekpsps3/vivek-monorepo/issues/763) | Turn observations and appointments into confirmed service records | Extension | G07 |
| [G09](https://github.com/Vivekpsps3/vivek-monorepo/issues/764) | Track renewal terms and warranty thresholds | Extension | G07 |
| [G10](https://github.com/Vivekpsps3/vivek-monorepo/issues/765) | Track tire sets, storage and installed distance | Extension | G07 |
| [G11](https://github.com/Vivekpsps3/vivek-monorepo/issues/766) | Record fuel and charging with honest coverage | Extension | G07 |
| [G12](https://github.com/Vivekpsps3/vivek-monorepo/issues/767) | Explain recorded ownership costs with drill-through totals | Extension | G08, G09, G11 |
| [G13](https://github.com/Vivekpsps3/vivek-monorepo/issues/768) | Import a service history with duplicate review and Undo | Extension | G07 |
| [G14](https://github.com/Vivekpsps3/vivek-monorepo/issues/769) | Preview a redacted service report for printing or export | Extension | G07 |
| [G15](https://github.com/Vivekpsps3/vivek-monorepo/issues/770) | Surface selected dates in Hub and open the existing Garage editor | Extension | G08, G09 |

## Release boundaries

1. **Storage compatibility**. Deploy compatible readers, parity checks, backup and restore support before allowing new writes. Coordinate shared vault policy and reset wording. Exercise restore from an older backup and preserve active data after a failed stage.
2. **Core pilot**. Keep navigation and writes behind the same release decision until G01–G07 form a complete loop. Use a disposable database and synthetic accounts. Verify feature availability independently from merge. Do not enable external notifications.
3. **Core release**. Record owner review of the first visit and ordinary return, measured load results, backup and restore evidence and the shipped revision. Record separately whether the live environment actually serves the route.
4. **Extensions**. Introduce one user-facing flow at a time with codec compatibility and tests. Add no placeholder sections. Review data size before high-frequency logging. Ship Hub integration only after source and lock behavior are proven.
5. **Rollback**. Hide entry points, stop new Garage writes and keep a compatible reader and recovery policy. Never roll back to a server that rejects already-written books. Stop rollout on owner leakage, recovery mismatch or revision loss. Preserve ciphertext, diagnose with synthetic reproduction and verify recovery before re-enabling.

## Shared fixture matrix

| Fixture | Assertions |
| --- | --- |
| New owner | Absent, locked, unavailable and confirmed empty have separate actions. Add a car without mileage, refresh, lock and return. No sample facts. |
| Ordinary return | Two cars in different units. An upcoming date on one, distance crossing on the other. A two-item visit with one invoice advances only selected tasks. Undo restores prior dates, gauge and totals. |
| Correction | Backdated same-day work, changed meter with a gap, leap day, zone midnight, expired deferral and a deleted completion. Recompute from source events. |
| Concurrency | Two owners with unique markers, two tabs on one book and a dropped acknowledgement. Resolve delayed requests after lock, switch, session expiry and Back. No stale toast, hidden draft, duplicate visit or rollback of another writer. |
| Recovery | Mix pre-Garage and current backups, staged replacement, overlapping merge, unknown schema, malformed payload, cap overflow and an unrelated encrypted collection. Prove atomic failure, preview counts and active winner. |
| Scale | Compare one book, three years of visits and 12 near-cap books. Capture transfer size, fetch count, main-thread stalls, time to useful content and memory after lock. Target immediate pending feedback within 100 ms, one collection read per refresh and zero requests from inactive Hub. Revisit the proposed cap or storage model if the largest supported case stalls interactions. |
| Interaction | 320px, 390 × 844 and 1280 × 800, both themes, touch, keyboard, 200% text zoom and reduced motion. Verify no overlapping controls, inaccessible final row, unexpected route changes or focus loss. |

## Acceptance by slice

### G01 Add Garage to the encrypted vault and portable recovery policy

Keep the vehicle, reading, invoice and task history private and recover them as one unit. A separate plaintext vehicle API would expose private records and duplicate the existing encrypted transport.

- Add garage_books as a disjoint Garage subset. Derive recovery from Finance, Health and Garage. Pin Finance foreign membership to Health plus Garage. Keep existing Finance and Health names, authenticated metadata and schema compatibility.
- Use one v2 encrypted record per vehicle, random gar_ IDs, no indexes. Verify version policy at ordinary writes, reindex boundaries, backup descriptors and staged restore. Enforce a proposed maximum of 12 books including archived per owner in the final transaction state. Test two creates racing at 11.
- Exercise owner isolation, conflicts, staging, activation, lock, pre-Garage backup merge and a replace preview that names removed books. Keep invalid or older pending stages inert and offer fresh preview. Never silently drop a book at the existing aggregate recovery limits.
- Prove domain resets preserve unrelated and unknown ciphertext. Whole-vault wipe and account deletion remove Garage. Make destructive confirmations and admin audit summaries accurately name the affected vault. Use synthetic markers to verify no vehicle plaintext in server rows, logs or response bodies.

### G02 Open a private Garage and add the first vehicle

An owner can open Garage from the switcher, unlock if necessary, save a vehicle without locating a VIN and find the same vehicle after refresh.

- Mount a lazy authenticated /garage route with a switcher destination and pinnable home. Validate opaque vehicle ID and known section on unlock return. Reject malformed URLs and owner mismatches. Never place private fields in navigation or page titles.
- Distinguish loading, absent vault, locked, expired, unavailable, empty and incomplete. Use one Add vehicle action on confirmed empty. Require name, mi/km, currency and zone with editable defaults. Hide optional metadata and identifier reveal behind details. Reading capture follows in G03.
- Use Finance public openVaultRecords for a single bounded collection read and a v2 encrypted upsert with null expected revision. Keep one schema-versioned JSON book per vehicle under 384 KiB UTF-8. Reject growth above the limit while preserving drafts. Preserve unreadable rows and warn before reaching capacity.
- Hold load, decrypt and save through lock, sign-out, owner switch, route change and disposal. Verify no stale publication or retained draft. Test a double-submit and lost acknowledgement with a stable mutation ID and refetch before retry. Reopen the same saved book on a fresh real session.

### G03 Capture reliable odometer readings and handle meter replacements

A driver can record today’s gauge quickly, backfill a visit and correct a mistake without moving a different vehicle’s history.

- Display last measurement and date as context, never as a new observation. Let owners add, edit and remove readings. Validate dates in vehicle time, retain within-day order and reject decreases between known neighbors. Offer a correction path beside the offending field.
- Store original value and unit plus canonical integer millimetres. Convert once from decimal input, use exact integer comparison and format only for display. A unit preference change leaves measurements, ordering and due thresholds unchanged.
- Model meter replacement as an explicit transition with opening and optional previous closing reading. Maintain comparable cumulative distance across known transitions. Unknown continuity stays a gap until supplied or a new baseline is chosen.
- Test zero, equal same-day readings, mixed units, a historical insertion, a future date, missing closing gauge, replacement reversal and two editors saving against one revision. Show conflicts and preserve only still-eligible drafts.

### G04 Build an explainable date and distance reminder schedule

When an owner enters a schedule from their own records, show exactly which threshold will be reached first and why. Keep intervals unset until entered by the owner.

- Support one-off targets, repeating calendar months, fixed distance and either threshold first. Offer labels and custom tasks, last service baseline or explicit first target, per-axis warning leads, preview and edit. Save incomplete plans as Needs details without inventing a baseline.
- Use vehicle-zone civil dates and clamp calendar month addition. Evaluate target minus observation on each axis. Negative is past, equality due, positive through the lead inclusive upcoming. Surface missing or over-30-day-old readings as uncertain without hiding known crossings on either axis.
- Show source reading and threshold, due date and remaining distance. Sort past, due, upcoming, unknown, later with stable ties. Pause, resume or archive without deleting linked history. Defer just the current occurrence with original due state and an immediate resume action.
- Test Jan 31, leap day, midnight and resumed tab, equality at a threshold, a stale crossing, unknown mileage, mixed units, changed rule, expired deferral and simultaneous triggers. Example from Aug 31 2026 at 37,000 mi plus 6 months or 5,000 mi gives Feb 28 2027 and 42,000 mi.

### G05 Save a multi-task service visit and reverse it safely

Record one shop visit from a phone, update all selected reminders and preserve one invoice amount. Undo must restore the correct prior cycle.

- Default to the vehicle’s civil day. Require at least one selected task or custom work item and an explicit reading or unknown choice. Preserve task label snapshots. Keep cost, currency, shop or DIY, invoice and notes optional. Show likely duplicates with a view-or-save decision.
- Preview the new thresholds before committing. Write one visit, at most one reading and related changes in one encrypted book update against the expected revision. Repeating rules use latest linked work, one-offs close. Missing service mileage leaves that axis unknown. Historical backfills cannot supersede newer work.
- Allow editing or removing specific items and deleting the visit after an impact preview. Undo only against the confirmed revision. On timeout reconcile by mutation ID, on a conflict compare the draft to the saved winner and require explicit reapplication. No partial save or duplicate after retry.
- Test 42,180 mi on Dec 12 2026 against 42,000 mi and Feb 28 2027. Next targets for a 6-month/5,000-mi rule are Jun 12 2027 and 47,180 mi. Undo restores both previous targets. Include two tasks, an unrelated task, a later visit, duplicate click and network loss.

### G06 Make the fleet overview and service history useful at a glance

Switch cars, recognize the next action and inspect old work without reading a dashboard of explanations.

- Open one active car directly. With more, group attention by urgency and show a vehicle on every row. Put the gauge and measurement day beside Update. Render up to three upcoming tasks, latest visit and a primary Log service action. Keep empty sections out of the layout.
- Use a compact list and keyboard-accessible detail view at phone width, with a vehicle rail and detail column on wide screens. Scope each Log action to the selected task and vehicle. Keep sticky actions clear of the keyboard and last row.
- Filter complete history by year, category, reading or service, and private local text. Page after filtering, preserve return position and offer Clear filters when nothing matches. Direct links validate each ID against the current unlocked book. Guard dirty switch, refresh and Back flows.
- Exercise one and multiple vehicles, an incomplete book, three years of entries, a long name, no matches, empty schedule and stale reading. Record compact and desktop captures, keyboard order and request counts. Verify one collection fetch per refresh and no per-row API calls.

### G07 Archive, restore and deliberately remove a vehicle

A sold car should stop appearing in reminders while the owner keeps a complete history and can reverse the decision.

- Preview which pending tasks disappear, confirm an archive date and preserve the entire encrypted book. Keep archived history read-only. When no active cars remain, offer View archived alongside Add vehicle. Respect the book cap without pressuring the owner to delete data.
- Restore only after previewing current thresholds. Resume only rules that were active before archive. Reevaluate current dates, preserve original facts and create no historical completions.
- Keep permanent deletion inside archived details. Show affected counts, suggest a backup and require an exact phrase. Send an expected-revision delete. Reconcile zero or unknown outcomes by reload, block stale deletion and never promise Undo after permanent removal.
- Test a second vehicle, last active vehicle, paused rule, archive conflict, held delete through owner switch and recovery restore. Show that no other owner or unrelated vault collection changes.

### G08 Turn observations and appointments into confirmed service records

A driver can bring a checklist to a shop, reschedule and record partial work without falsely completing all booked tasks.

- Add dated observations with optional meter reading and text. Track open, booked, resolved and dismissed. A booking can reference observations and scheduled tasks with provider, local date/time, explicit zone, reference and estimate. Reject nonexistent times and resolve ambiguous offsets.
- Move or cancel an appointment without changing the original maintenance thresholds. Display the scheduled time with its zone. Preserve past open appointments for review instead of assuming completion.
- Prefill one visit from a booking and require explicit work selections, actual date and paid amount. Resolve only selected items. Unfinished observations and tasks remain visible. Save all changes in one revision and restore references on Undo.
- Test a canceled booking, partial visit, changed task, daylight-saving transition, duplicate conversion, stale tab and mixed-currency estimate. No appointment or estimate counts as paid work.

### G09 Track renewal terms and warranty thresholds

Keep registration, inspection, insurance and warranty dates together while retaining evidence of previous terms.

- Capture issuer, masked reference, category, owner-entered start and end date, optional distance cap and optional linked visit. Reject reversed ranges and invalid references. Never infer legal dates or declare coverage.
- Use the same date and distance projection as maintenance tasks. Render the basis and uncertainty. Preserve records with no known mileage, archive inactive terms and avoid two reminders for a linked source.
- Renew by creating a successor term. Preview overlaps or gaps before saving. Retain the old term, distinguish paid cost from a quote and reference an existing invoice when appropriate.
- Test early renewal, lapse, exact mileage boundary, stale gauge, masked identifiers after unlock, canceled renewal and a cost already recorded in a visit. Verify rollback and owner isolation.

### G10 Track tire sets, storage and installed distance

Answer where the seasonal set is stored and how far each set has traveled across multiple installations.

- Capture a set name, size as written, acquired date and optional storage location. Keep identifiers private. Show installed and stored sets with the latest change date.
- Record a swap with one gauge observation. Close the old period and open the next atomically. Prevent overlapping installed periods on a vehicle, invalid chronology or a closed interval without a comparable baseline.
- Show completed distance separately from current distance. Recompute from linked readings after corrections. Flag unknown gaps across meter replacement and preserve history on retirement. A linked visit supplies cost only once.
- Test repeat winters, an initial set without mileage, a swap on the same date, mixed units, an unknown meter gap, backdated overlap, and Undo after another tab edits the vehicle.

### G11 Record fuel and charging with honest coverage

Track what a fill or charge cost and show consumption only across supported, comparable observations.

- Save date, gauge, volume or delivered energy, unit and optional amount. Distinguish litres, US gallons, imperial gallons and kWh. Keep fuel and electricity separate for hybrids. Reject invalid quantities and clarify full versus partial fills.
- Calculate full-to-full consumption from positive comparable distance and quantities after the first full fill through the next full one. Include intervening partials. A missing fill, meter gap or zero distance makes that span unavailable. EV consumption needs an explicitly confirmed comparable complete span.
- Show delivered kWh, paid totals by currency and the exact contributing sessions even when consumption is unavailable. Editing or deleting a fill recomputes adjacent spans. Never average already-rounded per-fill ratios.
- Test a partial between full fills, mixed units, a free charge, missing charge amount, interrupted sequence and duplicate save. Measure book growth on a long multi-year fixture. Resolve capacity concerns before enabling high-frequency capture.

### G12 Explain recorded ownership costs with drill-through totals

An owner can understand paid costs across categories, compare periods and see what is missing without mixing currencies or estimates.

- Group paid visit, renewal, fuel and charge records by vehicle, civil date range, category and currency. Store amounts as validated integer minor units. Count multi-task invoices once and reuse a stable source identity for references.
- Keep quotes, unpriced items and known zero distinct. Show the coverage period and missing amount count. Present estimates separately from actuals. Avoid implied totals when a book is unreadable. Never create Finance transactions or pull bank data.
- Drill into the matching rows for every subtotal and preserve filters on Back. Use the full match set before pagination. Round for display only. Avoid cost-per-distance unless the period has comparable boundary readings and clear coverage.
- Test multiple currencies with different precision, missing amount, zero, one invoice for three tasks, renewal linked to that invoice, canceled booking and an edited or deleted source. Reconcile every subtotal to its displayed rows.

### G13 Import a service history with duplicate review and Undo

Bring existing records into one vehicle without sending a raw file to a server or creating duplicates during retries.

- Select one vehicle and a bounded local file. Require explicit unit, date format, currency and field mapping. Support quoted fields, line numbers and Unicode. Treat cells as text. Reject invalid dates, oversized files and incompatible values before writing.
- Show parsed, blocked, duplicate and ready row counts. Compare normalized date, work, reading, amount and invoice locally, allow explicit duplicate resolution and never auto-link a maintenance task by title. Preview the resulting schedule and book size.
- Apply only confirmed valid rows in one revision. Show a batch receipt and Undo against the confirmed winner. Reconcile timeout via stable operation identity. Cancel, owner switch, lock or disposal clears file bytes and previews without any upload.
- Test malformed quoting, ambiguous dates, mixed units, repeated import, reordered rows, meter decrease, capacity overflow, an intervening edit and a failed write. Assert no raw CSV in durable storage, logs or network requests.

### G14 Preview a redacted service report for printing or export

Hand a buyer or shop a useful maintenance history without exposing unrelated private information.

- Choose one active or archived vehicle and a date range. Preview the exact full filtered result and omitted fields. Include work, dates and recorded readings with units. Exclude VIN, plate, free text, shop, invoice, prices and unrelated records by default.
- Allow explicit per-field inclusion, show a plain-file warning and require confirmation. Keep full-fidelity backup in the encrypted recovery flow. Use safe text rendering, spreadsheet formula neutralization, correct CSV quoting and a generic filename.
- Generate entirely in the current browser. Stop late export after eligibility changes, clear preview and revoke object URLs on leave or lock. Explain that a completed file or print job remains outside the vault.
- Verify redaction with unique synthetic markers, punctuation, formula-like text, long notes, two owners and multiple pages. Compare printed and downloaded rows to the preview. Confirm no external uploads or durable plaintext cache.

### G15 Surface selected dates in Hub and open the existing Garage editor

An owner who chooses to see Garage in Hub can follow a due date into the right vehicle or log a visit without exposing a locked car history.

- Make inclusion opt-in with immediate removal. Compose one lazy bounded browser projection through the shell. Share the source across Hub and agenda. Expose minimal labels, civil dates and opaque links only. Avoid direct cross-feature store imports.
- Respect the existing compact 14-day and overdue rules, month windows and filters. Show dated tasks, appointments and renewals once per occurrence. Exclude mileage-only predictions, paused, deferred and archived items. Never emit calendar feed, notification or game events.
- Quick add opens the same editor, with owner-bound vault return. Keep locked, absent, unavailable and stale states independent from other Hub sources. Clear private rows and pending work synchronously on lock, opt-out, logout or owner change.
- Verify a held read after switch, month navigation, unlock return, partial service, corrected date, canceled appointment, archived vehicle and source outage. Assert no Garage fetch while disabled or locked and no duplicate requests across Hub views.

## Verification

Use isolated synthetic fixtures and the repository's common acceptance contract. Record the tested revision, before/after evidence, precise gate results and any remaining limitations. Run `make test-fast` and every root gate touched by the diff. Exercise mobile and desktop, keyboard, both themes and 200% zoom. Verify first-invalid focus, 44px targets and focus return. Hold one asynchronous operation across lock and owner change. Preserve drafts only while eligible. Run web Karma, production build and the affected real Playwright journey. Preserve supported records and unknown ciphertext. Keep existing quality gates enabled.

For storage changes include collection parity, Python lint and types, Finance and server coverage, Finance Karma and the real recovery and administration journeys. Preserve quality floors. Record fixtures, viewport, clock, theme and request counts with evidence. Never use live identifiers or source files in fixtures.
