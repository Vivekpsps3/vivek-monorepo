# Visual critique — coord screens — 2026-12-25

Independent review of the rendered product. Judged from the screenshots only.

Viewport sizes: desktop captures are 1280×800; phone captures are 390×844.

Expected tasks:

1. Hub at 1280: in five seconds see the date, next commitment, and check a habit.
2. Finance unlock at 1280: understand why a passphrase is needed and unlock.
3. Garage at 1280: see the selected vehicle, last odometer, and update the reading.
4. Garage decrease error at 1280: understand the rejection and the correction path.
5. Garage at 390: update a reading on a phone without losing Save/Cancel.

## Verdict

The product has a calm cream-and-ink palette, a readable serif date, and two screens with real graphic identity: Town’s map and Pixels’ year grid. The five assigned tasks mostly fail in the first viewport. Hub shows the date and habit buttons, then an empty “Up next.” Garage hides the last odometer and the phone Save/Cancel row behind stacked error toasts. Finance unlock is the only assigned task that can be completed from the screenshot as captured.

A finished product would let each of those five tasks succeed in one glance, with the primary fact and the primary action fully on screen.

---

## Task 1 — Hub at 1280

File: `coord-hub-1280.png`

**What the task needs:** date, next commitment, habit check, in five seconds.

**What the screen shows**

- The date is the strongest element: `Friday, December 25` in large dark serif, with `GOOD EVENING, SYNTHETIC USER` above it.
- Habit check is possible. `Today's habits` lists six rows. Unchecked habits use a solid blue `Check in` button (about 77×44). Checked habits use `Undo`.
- There is no next commitment. `Up next` says `No Travel or Media events in the next 14 days.` A second line says `Nothing scheduled through Thursday.` The only action is `Plan a trip`.
- A decorative shoreline banner, about 140 px tall, sits between the date and the week strip. The week strip lists `22 Tue` through `28 Mon` with no event marks.
- The left column under `Up next` is mostly empty cream. `Terraria-on-Sea` and two tiny buildings peek in at the bottom edge.
- Top navigation repeats the current place: `Hub` … grid icon … `Hub`.

**Five-second result:** date yes, habit check yes, next commitment no.

**Shortcomings**

- Visual hierarchy spends the first band on greeting, date, shortcut links, and a landscape illustration. The commitment, which the task asks for, is an empty state.
- Information density is lopsided. Habits occupy a tight right rail; the larger left area holds two empty-state sentences and a lock notice.
- `Bills hidden: Finance is locked` plus `Unlock` sits in the commitment column and competes with the missing agenda.
- `Travel` and `Media` filter chips sit in the `Up next` header with similar weight to `Explore agenda`, so the empty agenda looks like a filtered view.
- The bottom town teaser is cropped mid-building. It reads as overflow.
- Habit names are `Synthetic habit 0` … `5`. The check action is clear; the content looks like placeholder data.
- Cohesion with Town is weak: Hub uses `Check in` / `Undo`; Town uses square checkboxes for the same six habits.

**A finished Hub at 1280 would show**

- The date, then the next commitment as a timed item (when, what, where), then a one-tap habit check, all above the fold.
- The week strip carrying marks for actual events.
- Habits with real names and a checked state that matches Town.
- One current-location label in the header.

---

## Task 2 — Finance unlock at 1280

File: `coord-finance-1280.png`

**What the task needs:** understand why a passphrase is needed, then unlock.

**What the screen shows**

- Title: `Unlock your vault`. A thin line lock sits above a narrow card.
- Copy explains the need: `Finance is locked in this browser. The vault passphrase decrypts your records here. It does not start a new session.`
- A second paragraph repeats the idea: `Your passphrase decrypts your data in this browser. It's never sent to the server.`
- Field label `Vault passphrase`, a `Show` control inside the field, a full-width blue `Unlock` button (about 270×44).
- Footer: `Forgot it? Nobody can reset a lost passphrase. Your encrypted data can't be recovered.`
- Also on the card: `Signed in as synthetic. This session is still open. Not you? Sign out`.

**Task result:** the reason and the unlock control are both present. This task can be completed.

**Shortcomings**

- The card floats in a large empty field. Beauty and composition are sparse.
- The lock drawing is a generic outline. It does not carry the same graphic quality as Town or the Hub shoreline.
- The reason is split across two similar paragraphs, plus session copy, plus a recovery warning. The eye has to read a stack of gray text before the field.
- `Show` sits inside the input with no visible button chrome, so it is easy to miss.
- Header again repeats the place: `Finance` … grid … `Finance`.
- The page never previews what unlocking reveals (balances, bills, holdings). The user is asked to trust a form.

**A finished unlock screen would show**

- One short reason beside the field: records stay encrypted in this browser until the vault passphrase decrypts them.
- The passphrase field and `Unlock` as the only primary actions.
- Recovery consequence next to the field, in the same visual group.
- A lock treatment that belongs to the same product as Town and Hub.

---

## Task 3 — Garage at 1280

File: `coord-garage-g03-1280.png`

**What the task needs:** selected vehicle, last odometer, update the reading.

**What the screen shows**

- Selected vehicle is clear: `Synthetic wagon` is highlighted in the left list and named in the detail pane.
- Last odometer is the task’s second fact, and it is damaged. The heading `Odometer` is clipped on the left. The reading renders as `,450 mi · 2026-12-25` because the leading `1` sits under a toast. Helper text is also clipped: `…is the last recorded measurement` and `…mparable distance 12,450 mi.`
- `Update reading` sits on the bottom edge of the 800 px viewport (button box about y=753–796). The left portion of the blue button is covered by the lower toast. `Record meter replacement` remains visible to its right.
- Two toasts occupy the lower left, about x=27–380, y=621–692 and y=706–776:
  - `Couldn't finish a security upgrade. We'll retry next time you unlock.`
  - `Something went wrong. Reload the page if this keeps happening.`
- Above the odometer, the detail pane spends its first screen on `Distance / Miles`, `Currency / USD`, `Home time zone / America/Los_Angeles`, `Plate / Hidden`, `VIN / Hidden`.
- Vehicle rows repeat `Miles · USD · America/Los_Angeles` and omit the last reading.

**Task result:** selected vehicle yes; last odometer and update action are partly hidden.

**Shortcomings**

- Information hierarchy puts identity metadata above the odometer. On an 800 px desktop capture, the reading the task asks for lands in the toast zone.
- The toasts are unrelated to the odometer task and cover the reading, the helper text, and the update button.
- `Update reading` is clipped by the viewport bottom. There is no safe padding under the primary action.
- The vehicle list does not show last odometer, so selection and reading cannot be scanned together.
- Graphic quality is a plain two-column form. There is no vehicle identity beyond the name.
- Perceived speed suffers: the first Garage view already shows two failure notices.

**A finished Garage at 1280 would show**

- Selected vehicle name and last odometer (`12,450 mi` on `Friday, December 25`, or the same date language as Hub) in the first detail block.
- `Update reading` fully visible, with space below it.
- Plate, VIN, currency, and time zone below the reading, or in a secondary group.
- Toasts that leave the reading and the update action uncovered.
- Last reading on each vehicle row.

---

## Task 4 — Garage decrease error at 1280

File: `coord-garage-g03-decrease-1280.png`

**What the task needs:** understand the rejection and the correction path.

**What the screen shows**

- The rejection itself is the clearest error in the set: red text with a warning mark, `This reading is lower than 12,450 mi on 2026-12-25.` The odometer field `100` has a blue focus ring.
- Correction actions are present as three similar outline buttons: `Change the date`, `Correct the prior reading`, `Record a meter replacement`.
- Context above the form is clipped by the header: `Comparable distance 12,450 mi` is cut at the top. The vehicle name is off-screen.
- `(required)` sits on its own line under `Reading date` and `Odometer`.
- The same two Garage toasts cover the lower left. They overlap the `Unit` / `Miles` control and hide `Cancel`. `Save reading` remains visible as a solid blue primary button (about x=493–614, y=731–774).
- `Save reading` still looks like the action to take, even though the reading is rejected.
- A `Readings` heading is cut off at the bottom edge.

**Task result:** the rejection is understandable. The correction path is incomplete in the viewport: `Cancel` is covered, the unit control is overlapped, and Save still looks enabled and primary.

**Shortcomings**

- Interaction clarity: three equal outline buttons do not say which correction is the usual one. Save remains the strongest button on a rejected value.
- The form is scrolled so the user loses the vehicle name while correcting a reading for that vehicle.
- Date language fractures: context uses `2026-12-25`, the date field uses `12/25/2026`, Hub uses `Friday, December 25`.
- `(required)` as a second label line adds noise without helping the correction.
- Toasts again cover form controls. A finished error state would keep Cancel, Unit, and Save fully visible.
- The page still feels like a system failure plus a validation failure at the same time.

**A finished decrease-error screen would show**

- Vehicle name, last reading, the rejected value, and the sentence that the new reading is lower than 12,450 mi on that date.
- One primary correction, with the other legitimate paths available and labeled.
- `Save reading` visually unavailable until the value is valid.
- `Cancel` and `Save reading` fully on screen, clear of toasts.
- The same date format used on Hub.

---

## Task 5 — Garage at 390

File: `coord-garage-g03-390.png`

**What the task needs:** update a reading on a phone without losing Save/Cancel.

**What the screen shows**

- The phone form is readable down through the error: `Add reading`, last reading `12,450 mi on 2026-12-25`, date `12/25/2026`, odometer `100`, red rejection text.
- `Change the date` is the only correction button fully visible.
- Two full-width toasts cover the lower form, from about y=659 to y=762. Behind them, `Record a meter replacement` is partly readable. `Correct the prior reading` is covered.
- Save survives as a blue sliver about 10 px tall (about x=199–321, y=766–775). Cancel is a gray sliver on the left. Neither control is a usable tap target.
- The bottom tab bar (`Hub`, `Apps`, `Add`, `Find`, `Sections`) sits under the covered actions.
- The top of the form is leftover context from the vehicle page: `new observation.` and `Comparable distance 12,450 mi.`
- `(required)` again occupies its own line.

**Task result:** fail. Save and Cancel are lost under the toasts.

**Shortcomings**

- Mobile usability fails the assigned constraint. The primary commit and cancel actions are not tappable.
- The toast stack is taller than the remaining space above the tab bar, so it consumes the action row.
- Correction path on the phone is reduced to one button.
- The form opens mid-scroll, so the vehicle name is gone.
- Error color on the odometer field is clear; the rest of the phone layout does not protect the actions.

**A finished Garage at 390 would show**

- Vehicle name, last reading, date, odometer, and a sticky Save/Cancel row above the tab bar.
- Validation error and correction actions above that sticky row.
- Toasts that sit above the sticky actions, or as inline banners that leave Save/Cancel tappable.
- Full 44 px targets for Save and Cancel.

Related phone capture `coord-garage-390.png` is a locked state: `Vault locked` / `Unlock to open Garage.` That screen is sparse and clear, and it is a different task from updating a reading.

---

## Other present screens

### Hub at 390 — `coord-hub-390.png`

- Date remains strong. Habit check is available for `Synthetic habit 1` and `Synthetic habit 4`, with `Show all 6 habits`.
- `Up next` is pushed to the bottom. The `Travel` and `Media` chips are cut by the tab bar (chips around y=756–786; tab bar starts about y=792).
- The shoreline banner and week strip still consume the upper half. Next commitment is off the first phone viewport.
- `In progress` shows `Synthetic book 179` with a second `In progress` label, which reads as a duplicate status.
- A finished phone Hub would keep date, next commitment, and habit check in the first screen, with filters fully above the tab bar.

### Town at 1280 — `coord-town-1280.png`

- Strongest graphic quality in the set. The isometric night map, district chips, and building row give the product an original place.
- Habit check on the right uses square checkboxes. Several boxes are pale blue with a check; habits 1 and 4 are solid blue with a check. Hub’s same-day list shows habits 1 and 4 as still needing `Check in`. The two screens do not present one shared checked state.
- `Treasury` is marked `Finance vault locked`, which is useful.
- `Buildings` is cropped at the bottom of the 800 px capture.
- A finished Town would keep the map, and would show the same habit completion as Hub.

### Pixels at 1280 — `coord-pixels-1280.png`

- The year heatmap is the second original graphic: dense, aligned, and readable as a year of activity.
- `Find a date` is inserted as a floating field and `Show day` button between the year controls and the stats. The field sits on its own row, left of a large empty area, and breaks the stats alignment.
- Header after the grid icon says `Year`, while the page title says `Pixels`.
- `Budget kept` is a lock icon. `Selected day` says `Choose a day to see its records.`
- The heatmap is cropped at November/December.
- A finished Pixels year view would keep the grid, place date-find in the control row, and show the full year.

### Settings at 1280 — `coord-settings-1280.png`

- Readable list: account, finance lock, appearance, game, travel day, connections.
- Content ends near x=760 of 1280. The right half of the screen is empty cream.
- Rows look like static labels. There is no visible chevron, edit control, or selected state.
- Header omits the current place after the grid icon.
- `Back to Hub` is a plain text link.
- A finished Settings screen would use the width, show that rows open, and mark the current location in the header.

---

## Evaluation across the set

**Beauty.** The palette is quiet and consistent: cream ground `(246, 245, 238)`, near-white surfaces, ink text, one blue. Hub’s date and Town’s map are handsome. Garage, Finance unlock, and Settings look like unfinished admin pages on the same background.

**Originality.** Town, the Hub shoreline, and the Pixels grid are specific to this product. Unlock, Garage forms, and Settings could belong to any internal tool.

**Visual hierarchy.** Hub puts date first and commitment last-or-missing. Garage puts plate and VIN above odometer. Finance puts three explanatory paragraphs above the field. Town puts the map first, which is correct for that screen.

**Composition.** Desktop Hub, Finance, and Settings leave large empty regions. Garage fills the lower left with toasts. Phone Garage and phone Hub clip actions against the tab bar. Pixels inserts a date finder into the middle of the year summary.

**Typography.** Serif titles (`Friday, December 25`, `Unlock your vault`, `Garage`, `Pixels`, `Settings`) give the shell a voice. Body UI is a plain sans. Date formats disagree across Hub, Garage, and Settings. Garage `(required)` lines weaken the form rhythm.

**Alignment.** Hub habit buttons share a right edge. Finance card is centered. Garage list and detail columns align at the top, then the detail content runs into the viewport bottom. Settings labels and values align in a short column that stops mid-screen. Pixels stats sit on one row; the date finder does not join that row.

**Information density.** Hub is too empty on the left and too decorative at the top for a five-second scan. Garage is dense with metadata and then hides the one number that matters. Pixels is appropriately dense. Settings is too thin for 1280.

**Interaction clarity.** Finance `Unlock` is clear. Hub `Check in` is clear. Garage `Update reading` is clear until a toast covers it. Decrease error text is clear; the three correction buttons and the still-primary Save are not. Phone Save/Cancel are not available.

**Mobile usability.** Phone Hub keeps date and two habit checks, then loses `Up next` under the tab bar. Phone Garage loses Save/Cancel under toasts. Tab bar labels are small and even, which is usable, but content is not given a safe area above them.

**Graphic quality.** Town map and Pixels cells are the high-water marks. Hub shoreline is a thin decorative strip. Finance lock is a hairline icon. Garage has no vehicle imagery. Toast cards are standard white panels with a red edge.

**Cohesion.** Shared header, cream ground, blue actions, and serif titles hold the shell together. Interaction language splits: Hub `Check in`/`Undo`, Town checkboxes, Garage outline-plus-primary buttons. Header current-place labels split: repeated app name, `Year` on Pixels, blank on Settings. Lock treatment splits: Finance line icon, Garage `Lock` text, Pixels lock glyph, Town `Finance vault locked`.

**Perceived speed.** Static screenshots cannot show load time. They do show two persistent Garage failures (`security upgrade` and `Something went wrong`) on the reading screens. That makes Garage feel broken on arrival.

**Accessibility.** Main ink-on-cream text is high contrast (date about 13.6:1). Hub greeting gray is about 5.9:1, enough for that size. Failures that show in the captures: Garage toasts covering text and controls; phone Save reduced to a 10 px sliver; phone Hub filters clipped by the tab bar; Garage `Update reading` clipped at the viewport bottom; Finance `Show` with weak affordance; decrease `Cancel` covered. Check-in and Unlock buttons that are fully visible are about 44 px tall.

---

## Worst defects

1. **Phone Garage hides Save/Cancel.** On `coord-garage-g03-390.png`, two toasts cover the action row. Save is a ~10 px blue sliver; Cancel is a sliver. The assigned phone task cannot be finished.

2. **Desktop Garage hides the last odometer and crowds Update reading.** On `coord-garage-g03-1280.png`, toasts clip `Odometer` and turn `12,450 mi` into `,450 mi`. `Update reading` sits on the bottom edge and is partly covered. Metadata occupies the space above the reading.

3. **Hub at 1280 has no next commitment.** On `coord-hub-1280.png`, the date and habit checks are present. `Up next` is an empty Travel/Media state. A shoreline banner and week strip spend the five-second scan on decoration and blank days.

4. **Garage decrease error leaves the correction path incomplete.** On `coord-garage-g03-decrease-1280.png`, the rejection sentence is clear. Toasts cover `Cancel` and overlap `Unit`. `Save reading` stays the primary blue button. The vehicle name is scrolled away. On the phone capture, only `Change the date` remains fully visible.

5. **Garage arrives already failed, and the shell does not protect primary actions.** The same two toasts appear on every Garage task capture. Phone Hub clips agenda filters under the tab bar. Header place labels repeat or drift (`Hub`/`Hub`, `Year` on Pixels, blank on Settings). The product feels unfinished at the moment of use.

Finance unlock is the assigned screen that currently supports its task. Town and Pixels show the graphic standard the rest of the product has not reached.
