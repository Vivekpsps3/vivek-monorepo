# Garage

**[Proposal for a private maintenance log and planner](https://github.com/Vivekpsps3/vivek-monorepo/issues/755).** The first screen answers three questions. Which vehicle needs attention? What triggered it? How do I record the work? Someone leaving a shop should be able to save a visit on a phone before putting the receipt away.

[Open the interactive preview](preview.html) locally in a browser. With the sample car, log a tire rotation at 42,180 mi and check that the target moves to 47,180 mi. Open History, try Undo and switch to night mode. This focused prototype uses a fixed date, one vehicle and a single service type. All changes disappear on reload. The preview places the action at the top on mobile. Compare its reachability with the sticky bottom action in the wireframe below.

The [architecture](architecture.md) specifies storage, lifecycle, scheduling and integration. The [delivery plan](delivery.md) lists dependencies, fixtures and release gates. These are proposed decisions for a new feature. They do not change the active [implementation queue](../implementation/README.md) or describe shipping functionality.

## Product decisions

- Start with one signed-in owner and multiple vehicles, including electric, hybrid and older cars with incomplete histories. Give every vehicle its own distance unit, currency default and home time zone. A nickname is enough to get started.
- The owner chooses tasks, intervals and dates using their own records or manual. Optional task names shorten typing. Never invent manufacturer recommendations, diagnose a fault, infer legal deadlines or claim a vehicle is safe.
- Keep reminders inside the unlocked app. Identifiers, notes, prices, shop names and service history stay private. No VIN lookup, location tracking, bank connection, calendar subscription, remote notification or server job is needed.
- Make Garage a destination in the existing switcher. A user can pin it. Avoid adding a permanent shell button, tutorial, streak, badge economy or extra navigation tier.
- Launch around one reliable loop. Add vehicle → define reminder → update mileage → log visit → see the next threshold → correct or undo. Later additions must serve that loop or answer a specific ownership question.

## First visit and return

The private route is `/garage`. When unlocked and empty, show **Add your first vehicle**, one **Add vehicle** button and a short line saying the mileage can wait. Skip the empty list of tabs and charts. If the vault is locked, show **Unlock to open Garage** with the existing unlock flow. Offer setup only after confirmed absence. Return to the original vehicle, section and requested action after an eligible unlock.

The first form asks for **Vehicle name**, **Distance** (mi / km), and optional **Odometer** with an editable reading date. Show inferred browser time zone and currency default for confirmation. Put year, make, model, trim, powertrain, acquired date, plate, VIN and a plain note under **Vehicle details**. Name, default unit, valid currency and zone are required. Trim whitespace, allow Unicode, keep identifying fields optional and concealed until revealed. Warn on duplicate names and exact known identifiers in this vault. Let owners distinguish two similar vehicles. Do not require a modern VIN for a vintage vehicle.

After creation, show the vehicle with **Add reminder** and **Log past service**. Before the first reminder, display **No reminders yet**. With multiple vehicles, **All vehicles** groups attention items by urgency with the name on each row. One active vehicle opens directly. Vehicle selection stays visible and persists in browser history as an opaque ID. Archived vehicles sit under **Manage vehicles**. If all vehicles are archived, offer **View archived** alongside **Add vehicle**.

## Working layout

Synthetic mobile example for 12 Dec 2026 at 390 × 844. The comparison is against the owner's entries.

```text
Garage                           [More]
[ Blue hatch                       ▾ ]
42,180 mi · Dec 11            [Update]

Overview     Schedule     History

Needs attention
Tire rotation
180 mi past your target       [Log]
Due at 42,000 mi or Feb 28

Coming up
Registration                   [View]
Dec 23 · in 11 days

Last visit
Nov 14 · Inspection            [View]

[             Log service            ]
```

The top action at rest updates a reading in place. The prominent bottom action adds a visit. A row's **Log** selects only that reminder. Give each repeated button an accessible name including its task and vehicle. Hide the sticky action when the keyboard or a dialog would cover it and reserve space for the final row. Show up to three upcoming items, with **See schedule** for the rest. Remove empty section headings. When no work is due, show the next real threshold and its source reading. Unknown mileage gets a specific **Add reading** prompt in place of a confident all-clear.

At 1280 × 800, keep the same reading order. Place the vehicle list in a narrow left column, attention and upcoming items in the main column and a summary of the latest visit on the right. Open a selected entry in that right column with a close action. On narrow screens it becomes a detail page with Back restoring the triggering row. One heading, one selected vehicle and one primary action per context. Use the suite's existing spacing, typography, button, menu, dialog and table components. Distinguish **Past target**, **Due today**, **Coming up** and **Needs reading** with words and icons. Color is secondary. No decorative gauges or repeated explanation cards.

### Schedule

Group recurring work, one-off targets and paused tasks. Default to active, soonest first within each urgency group. Filter by category or status. On a task, show its source visit or manual baseline, interval, both next thresholds, last reading date and why it appears here. Display **Change**, **Pause** and **Archive** in the detail menu. A pause removes reminders until resumed but preserves history. A one-off closes only on explicit completion. Reopening a completed one-off shows the previous completion as history and asks for a new target.

**Add reminder** offers a short list of labels such as tire rotation, oil change, inspection, registration and custom. Never prefill a service interval. Pick **Once** or **Repeat**, then a date or calendar interval, an odometer target or distance interval, or both. With both, display **Whichever comes first**. Repeating tasks need the last occurrence's date and/or reading, a linked existing visit, or an explicit first target. Let an unknown baseline remain unknown. Live preview shows exact next thresholds before saving. A reminder can be saved with a missing baseline and appears under **Needs details**. Editing an interval previews the impact on the current cycle and preserves historical visit labels.

**Remind me later** chooses a future civil date. It moves the item to a visible deferred section, shows the original threshold and offers **Resume now**. A deferral belongs to this occurrence. It never creates a service entry or changes the due date.

### Log a visit

```text
[Cancel]           Log service
Blue hatch
Service date        [ Dec 12, 2026 ]
Odometer            [          ] mi
[ ] Reading unknown
Work done
[x] Tire rotation
[ ] Inspection
[+ Other work]
[+ Cost, shop or notes]
Next rotation       Add mileage
[             Save visit             ]
```

- Default to today in the selected vehicle's zone. Show the previous reading as a hint, never as a fresh measurement. A historical visit may predate ownership. Future work belongs in appointments.
- Select one or many tasks and add free-text work in one visit. Require a date and at least one item. Permit an explicitly unknown reading. One invoice, one amount and one reading apply across the selections. Show each affected next target in the preview. Never auto-match a title to a recurring task.
- Optional details include shop or DIY, invoice reference, a total with currency and a short plain-text note. Blank amount means unknown. Zero means a known zero. Warn on a possible duplicate with **View visit** and **Save separately**. Use a review step only for conflicts or surprising changes.
- On success show **Visit saved** and **Undo**. Open the saved detail with **Edit** and **Delete** available later. Reversing or editing a visit previews affected reminders and cost totals. Confirm removal with the date and work summary. Do not undo a different tab's changes.

### Update mileage and inspect history

The reading form displays the current unit, last reading and date. Show a suspicious decrease next to the field with actions to change the date, correct the prior entry or record a meter replacement. A higher reading can cross several thresholds at once. Confirm the reading once and refresh all affected rows. A replacement starts a new meter segment with the closing and opening readings. Show the physical gauge on the vehicle and the continuous distance for calculations. If continuity is unknown, retain the gap and request a baseline for affected tasks.

History is a descending timeline with **Service**, **Readings**, category, year and local text filters. Show all matched counts and currency totals over the complete selection, then page the rows. A row identifies date, work, reading and amount if known. Its detail lists linked tasks, optional details and corrections. Preserve position after editing, support clearing filters and distinguish no matches from no history. Across a lock clear text filters and private drafts. Never add raw search terms to the URL.

**Archive vehicle** asks for a sale or retirement date and previews reminders removed from view. Archive preserves access, read-only history and export. **Restore vehicle** previews newly due items and resumes active rules without fabricating missed visits. Permanent removal lives only in archived details with an exact confirmation phrase, a count of affected entries and a backup reminder. A stale revision must stop removal.

## Additional ownership tools

| User question | Design and boundaries |
| --- | --- |
| What should I tell the shop? | Capture an observation with date, mileage, text and state (open, booked, resolved or dismissed). Select observations and tasks for an appointment. Capture provider, local start with zone, estimate, reference and notes. Reschedule or cancel without closing tasks. Convert a booking into a prefilled visit that requires confirmation. Resolve only checked observations. Show outstanding work after a partial visit. |
| How much did this car cost? | Compare recorded service, repairs, fuel, charging and renewals by civil date range and vehicle. Group by currency. Show unknown counts, excluded estimates and coverage dates. Drill through every subtotal. Keep forecasts and paid costs separate. Avoid a duplicate Finance transaction or a second bank feed. |
| How much energy did I use? | A fill or charge records date, reading, volume or energy, optional price paid and a full/partial flag for fills. Keep fuel and electricity separate for hybrids. Use comparable full-to-full spans including intervening partials. For EVs show delivered kWh and spend. Only compute energy per distance for owner-confirmed complete comparable spans. Show a gap instead of interpolation. |
| What expires next? | Track registration, inspection, insurance and warranty entries with user-entered dates, optional mileage limit, issuer and masked reference. Link to a prior visit for part coverage. Show the user's recorded thresholds. Renew by adding a term and retaining the previous one. No invented coverage decision or automatic renewal. |
| Where did I put the winter set? | Record named tire sets, sizes as written, purchase date, storage location, installation and removal readings. Calculate distance across closed, continuous intervals. Display the current open interval separately. Prevent overlapping installations on one vehicle. Link a swap to a visit without duplicating costs. |
| Can I take my records elsewhere? | Preview a local CSV import with explicit date format and unit mapping, row errors and duplicate resolution. Download a filtered, redacted service history or print it after preview. Exclude identifiers, notes, prices and shop details by default. Use the existing encrypted recovery flow for full fidelity. |
| Can I see dates in Hub? | Opt in to a small unlocked projection of dated targets and appointments. Open the existing editor from Quick add. Mileage-only work stays in Garage. Use no external feed and give the owner an immediate off switch. |

The last four tools belong in vehicle details, History filters or the contextual **More** menu as they ship. No disabled tabs, placeholders or mandatory setup steps for later features.

## Interaction and failure contract

| State | What the owner sees and can do |
| --- | --- |
| Loading | Reserve space, label progress once and expose Cancel on long work. Keep other sources usable. |
| Empty | One relevant next action after an authoritative successful read. |
| Locked, expired or missing vault | Clear private rows immediately. Unlock, sign in or set up as appropriate. An unknown status offers Retry. |
| Stale or offline | Show the last current-owner snapshot with its time and Retry. Keep drafts in memory while eligible. Never claim a queued write. |
| Invalid input | Keep fields, focus the first invalid input, link plain-language errors and show expected units. |
| Conflict or uncertain save | Show the saved version alongside the draft. Refresh first, then review differences and explicitly reapply. Never silently resubmit an unknown outcome. |
| Damaged or newer data | Identify incomplete results and report the unreadable count. Offer retry or update. Preserve ciphertext. No empty-state onboarding, guessed totals or overwrite of affected records. |
| Dirty navigation | Stay or discard for route, vehicle and Back changes. Cancel preserves browser history and restores focus. Lock and sign-out always clear secrets immediately. |

Use real links for sections and label all units in text. Test keyboard-only, reduced motion, both themes, 44px targets, 320px, 390 × 844, 1280 × 800 and 200% text zoom. Trap dialog focus, handle Escape, return to the invoker and announce a saved state only after confirmation. Review the two primary flows with the owner before treating the visual design as accepted.
