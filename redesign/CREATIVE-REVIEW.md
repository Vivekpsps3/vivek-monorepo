# Soundings · Creative review

**Hold the presentation. I would not sign this build.** I would show the date above the water, the mint year and the moment a December expense resolves to Harbor Ferry. Then I would have to explain why the same tap can check two different habits, why a dispatch appears that nobody sent, and why the reading room has lost its view of the sea.

The vision was to recognize a day at a distance and follow it to a record. Too often instructions, navigation and software explanations get the best space. **Give that space to the record.**

Reviewed 25 December 2026 against [MASTERPLAN](MASTERPLAN.md), the current [evidence](evidence/) and an isolated Chromium build with synthetic records. [Additional captures](evidence/creative/) document live checks. `ASTRA-REVIEW.md` and interaction recordings were absent. Motion observations below come from browser interactions and frame sampling. Real phone keyboards, assistive technology, production performance and comparative speed remain unverified. Screens were changing during review. Findings are ranked by impact.

## P0 · Fix before another demonstration

### 1. Hub can check the wrong habit · Web / Hub

At 390px I clicked the first Check in twice, 260ms apart. [Initially](evidence/creative/cr-vv-before.png) habits 1 and 4 were open. [After one click](evidence/creative/cr-vv-checked.png), 4 took 1’s position and the only Undo belonged to 0. [After two](evidence/creative/cr-vv-second.png), both were checked. Two different record IDs received writes.

Keep both rows fixed through the visit. Show pending in place, then a 120ms check and named Undo. On failure restore that row with Retry. Reorder on fresh entry or deliberate expansion. With fast, slow and rejected saves, verify focus, Town’s count and zero writes to adjacent records.

### 2. Editing loses its boundaries · Shared shell, dialogs and app forms

- **Garage.** Retest at 21:43 UTC fixed the duplicate [phone actions](evidence/creative/cr-vv-meter.png) but exposed a desktop blocker. At 1280, focus Vehicle name. The visible [Save vehicle](evidence/creative/cr-vv-afterclick.png) had `tabindex="-1"` and `aria-hidden="true"`. Zero Save buttons were discoverable by role. At 390, Tab from Unit on Update reading visited history Edit and Remove before Cancel. Conceal originals only while a visible dock replaces them. Verify exactly one accessible pair immediately after the fields, including across resize.
- **Media.** Favorite floats over ratings 6–10 on [initial entry](evidence/media-detail-390.png). Scrolling exposes them but covers State next. With a dirty note at [740×360](evidence/creative/cr-vv-land.png), navigation and Favorite survive while Save is out of view. Return Favorite to the metadata group. Reserve the lower edge for Cancel and Save. Preserve the excellent [recovery explanation](evidence/creative/cr-vv-discard.png). Rotate mid-sentence, leave, resume and save once.
- **Imports.** Choose a CSV, select Chase, leave Account name blank and preview. [The error](evidence/creative/cr-vv-reject.png) asks for a file and bank already present. [Resizing to 390](evidence/creative/cr-vv-rejectphone.png) puts the message behind Preview. Even the file picker says “No file chosen” beside a queued file. Label it “Add another file,” name the missing field and file, focus the field and reserve footer space. Give multi-file mapping a page. Retest two accounts, one rejected row and a duplicate. Identify exactly what will post before confirmation.

### 3. The phone layout breaks at ordinary constraints · Shared navigation + Hub

At [320](evidence/creative/cr-vv-hub320.png) Library prints through Quick add. At [200% text](evidence/creative/cr-vv-zoom.png) pins, weekdays and dock labels collide. Even at 390, the coast is an 18px ribbon marooned in whitespace.

Move pins to Apps, use the existing bottom Add, put Help in account and draw a 44px-high phone elevation around the window and launch. Stack weekday over number. At large text use a selected date between previous/next and an expandable week. Let dock labels wrap and reserve the measured height. At 320×640 show a complete next action. At double text, hit-test every label and scroll the last row fully clear.

### 4. Finance undermines confidence in numbers · Finance

[Savings](evidence/creative/cr-vv-savings.png) initializes Expected return (%) to `7.000000000000001`. A huge setup invitation precedes an already working calculator. Even the target says “about.” Format percentages at the display boundary, keep partial input intact and mark only estimates approximate. Put the monthly need beside the target, show the rounding surplus below, demote setup to an optional link. Round-trip 0, 7 and 7.25 through edit, blur and reopen. Changing one assumption must expose its delta against a fixed baseline.

### 5. Signal House fabricates the visitor’s history · Public site

Send dispatch → Next → Interrupt East jumps from step 02 to [05](evidence/creative/cr-vv-east.png). A second dispatch and its suppressed duplicate enter the log. At step 01 the three apparent commands are all disabled. At the finish the held East station displays Receipt 03 while the text credits West.

Separate playback from operator controls. Show the reason a bank cannot answer, put the receipt on the receiving side and preserve the numbered trail. Interrupt after 01, send twice, retry the same ID, switch and step backward. The visible slots, active bank, receipt and log must agree at every step.

## P1 · Make the product worth returning to

### 6. The daily edition needs an editor · Hub and shared search

[Hub](evidence/hub-1280.png) reports no Travel or Media events, says bills are hidden, then declares “Nothing scheduled through Thursday.” The broadest claim has the weakest evidence. The empty left column waits for six habit rows to end. Keep one scoped statement and one quiet lock action. Give that space to Continue or a pin. When travelling, place local time, next address and Copy above habits.

Keep the [quiet skeletons](evidence/creative/cr-vv-loading.png). [Two failed sources](evidence/creative/cr-vv-failure.png) produce three large Retry panels. Consolidate the two Travel errors. Fail each source separately. No false all-clear or displaced action.

[Apps](evidence/creative/cr-vv-apps.png) and Sections show virtually the same menu in different orders. Opening Apps then pressing Tab reached Skip to content. [Find “Library”](evidence/creative/cr-vv-results2.png) returns no Travel or Media matches while Library is visible behind it. Show pins and destinations in Apps, the current index in Sections. Focus the active entry. Put local destinations above records, label locked coverage and require explicit private scope. Verify pinned Activity in two taps, Library by Enter, Escape to invoker and no private query on the network.

### 7. Finance should read like a ledger · Finance + shared tables

[Home](evidence/finance-390.png) repeats $4,200 in labels and prose. Nine tabs, Home and a price notice precede it. The red monthly net sits against an amber positive delta with no noun. Set a single aligned equation with linked operands. Put quote status beside Holdings, retain disclosure before requests and label “Spent $18.40 more.” Use Sections on phone. Fit the selected week, zero line and first contributor above the dock.

Keep the [two tracks](evidence/finance-plot-1280.png). Add a currency scale, continuous zero rule and shared selection column. Put the selected merchant immediately below the phone plot, ahead of range inputs. Test a refund, a transfer, a matched bill and missing coverage. Count the match once and reconcile to Activity without losing the date.

[Activity](evidence/feedback-apps/finance-activity-1280.png) spends 700px getting to row one. Net drops below the other figures. Amount misses its column edge and Delete gets permanent billing. Align totals on one baseline, fold category tools into Filters, align sortable headers to digits, put destructive actions in a named row menu. Require five readable rows at 1280×800 and two at 390×844 with populated data. Edit row 40 and return with sort, filters, scroll and focus intact. Open Close month at its first unresolved item, above the balance sheet. Remove the engineering note about future snapshot support.

### 8. Travel asks for a method before a destination · Travel

Plan a trip opens three buttons and empty space. Start with destination and dates editable. Flight and calendar should prefill that draft after preview. [Trips](evidence/travel-trips-390.png) prints dates and missing destination twice, plus Past three ways. Use one chronological row and reserve route art for known geography. [Trip](evidence/travel-trip-390.png) clips the destination sentence and spends three bands on Edit, List/Map and Add. Lead with the next stop, time and Copy. Keep explicit Move map. Replace the blank grey rectangle with Add place when unlocated. Tile failure is unproven and needs a distinct fallback.

[Terminal](evidence/creative/cr-vv-terminal.png) puts disabled booking actions over the flight form. [Memories](evidence/travel-memories-390.png) repeats the same facts below “Return postcard.” Move actions after inputs. Print one dated journey with Town credit separately postmarked. Tick the year slider at populated years. Replace PTO’s cramped five-box radio grid with a cadence select and preview hours before/after the trip. Verify an undated draft, overnight leg, offline map, half-day leave and two visits to the same city. List, map and Pixels must return to the chosen stop or day.

### 9. Media loses the work inside the catalog · Media

[Library](evidence/media-library-1280.png) shows three full records out of 180. Most of each line is empty. Covers 178 and 177 are near twins. At detail scale the horizontal bars resemble redactions. At [Discover scale](evidence/media-discover-390.png) “Synthetic” breaks mid-word.

Use a compact ruled index with a selected-work inspector. Place creator, progress and last note beside the cover. At thumbnail scale keep just a spine, maker’s mark and distinct two-ink motif. At edition scale compose a proper title page. Test twenty adjacent missing covers with long multilingual titles.

Now leads with Refresh release metadata. Move maintenance to Calendar. Offer a saved work or one direct choice in the empty state. In [Filters](evidence/creative/cr-vv-filter.png), suppress the orphan Tags heading and draw an 18px check inside the 44px target. Preserve the filter count and direct Clear filters. Verify returning from a book keeps its position and a confirmed progress change reaches Continue.

### 10. Pixels has the signature image · Web / Pixels

The [year](evidence/pixels-1280.png) has a beautiful ragged edge from real month lengths. An outlined day faces an empty inspector. Phone transposes the axes, shrinks days to slivers and places the usable [month](evidence/creative/cr-vv-oct2.png) below the entire matrix. Make today’s marker distinct from focus and selection. Seed the inspector with the chosen day. Use the year as a compact locator above a seven-column month. Suppress arrow-key coaching on touch.

[Day](evidence/feedback-apps/pixels-day-390.png) puts disconnected services ahead of lived events and gives every check-in another bordered date. Group by source under one serif date, put optional connections last and separate timed entries. Photos still says Year in the masthead. Verify leap day through Year → Day → source → Back with the month, cell and scroll restored. Lock must remove private content immediately while preserving eligible entries.

### 11. Health needs one fast gesture · Web / Health

[Clinic](evidence/feedback-apps/health-clinic-390.png) spills its inner panel past the right edge. The same measurement date appears repeatedly. Add weight repeats it below a lecture on “canonical units.” Lead with the last value and date once. Focus the numeric field with a unit suffix, keep the preselected date editable and put Cancel beside Save. [Gym](evidence/feedback-apps/health-gym-390.png) has four blue fills, two empty banners and two unit selectors before any set. Give Start or Resume sole emphasis. Move units beside the relevant inputs. Test a backdated weight and resumed set one-handed with the keyboard up. Previous load, reps and rest must stay reachable.

## P1 · Art and motion that justify the ambition

### 12. Town needs one geography and one scale · Web / Town, Hub and Media

[The phone island](evidence/town-390.png) is about 108px high. Roads dominate, roofs flatten, six waterfront plots repeat in pairs. Snow reads like evenly spaced screen noise. Preserve the roof palette, direct picks, alternatives and excellent next-habit strip. Keep projection fixed, crop a district and collapse district choices. Use a foreground quay, overlapping middle street and distant ridge. Tie doors to paths, cast shadows from one light and collect snow on ledges.

In normal motion Culture went from 1× to 2× on the first sampled frame. [Back from Library](evidence/creative/cr-vv-return.png) retained a blue box but lost the district framing. Select immediately, travel 420–540ms about the roof, retarget from the current pose and stop under a finger. Lift the roof into the same window. Reverse to the exact crop. Interrupt twice and drag halfway. No queued flight, sliding labels or hit drift.

[Reading Hall](evidence/feedback-apps/town-library-1280.png) has the best material detail in the suite, especially the open book and rug binding. Yet the desk lacks a chair, the low windows face nowhere and [Reading desk](evidence/creative/cr-vv-desk.png) opens Media Now while Study sits elsewhere. Give it the tall window, reversed harbor view, red launch and a chair pulled into lamplight. Make Study the desk action. Town’s Theater opened an empty Movies filter with Exit to Hub. Offer Back to Town even when empty.

[Home](evidence/creative/cr-vv-living.png) has doll-sized furniture on a vast floor. [Hall](evidence/creative/cr-vv-hall.png) switches to frontal symbols. [Residents](evidence/creative/cr-vv-residents.png) are faceless counters, [Discoveries](evidence/creative/cr-vv-discoveries.png) and [quests](evidence/creative/cr-vv-quests.png) use enlarged utility icons. Draw a common door-to-person scale. Give Mara a book cart, Ada a notice roll and the ferry bell a worn pull. Let one cart disappear behind the Inn and reappear at the Library. Check silhouettes without captions at 390, noon and dusk. Match objects across rooms, streets and journal.

### 13. Garage is a reading log today · Web / Garage

[One car](evidence/feedback-garage/strict-g03-vehicle-1280.png) gets a redundant vehicle index, three identical mileages and competing blue Add vehicle and Update reading. Move vehicle management into the name selector, show comparable distance only when it explains a difference, and keep the dated gauge, Update and last visit together. Preserve blank entry and the three useful lower-reading corrections. Replace browser draft confirmation with the shared object-specific dialog. Prove a two-task service using one reading, one invoice and one Undo before presenting this as a service book.

**Inspection bay is unbuilt.** No asset, camera, lighting, interaction or frame-rate verdict is possible. Judge the proposed bay after the service book works.

- Start at hub height, 50mm front three-quarter. Flatten the contact patch slightly. Model arch returns, seam depth, window thickness, brake clearance and the underside visible on extraction. A continuous white strip should bend over the fender, break at seams and fall away on rubber. Cool concrete bounce, warm overheads, directional rotor brushing. Inspect stills at wheel height, grazing angle and full lock for floating tires, clipping and painted-on gaps.
- Pick by mesh or list. Outline the same corner immediately, ease to 85mm over 540ms, keep the floor fixed and let the user scrub the wheel along its axle. Reserve the upper 42% on phone. Show linked service, distinguishing set-wide from corner records, and next target. Label illustrative geometry. Never imply measured wear. Interrupt mid-pick, lose WebGL and finish via the drawing with identical records. Require 30fps on the target phone and no automatic orbit.

### 14. Make the public machine mechanically legible · Site

[Signal House](evidence/public-home-1280.png) has two tan boxes, blank panes, tiny slots and a toothless disc. The 30° turn took about 540ms with a soft camera ease. Brass should engage. Draw twelve teeth, a pawl, bearing and connected rod. Index in 140ms, catch over 40ms, then lift the arm and answer across the water. Enlarge the active slip. Keep both arm tips in frame on phone. Play silently with the log covered. Identify the failed bank and outstanding number. Reduced motion must tell the same story in stills.

Preserve the name, contact order and visible Work entry. Replace “Software, infrastructure, and AI” with the specific operator decision behind the first case study. Keep the under-ten-minute recovery evidence near its claim. Consolidate the encryption demo’s three waiting rows until a message exists.

## P2 · Finish the shared system

**The strongest AI tell is specification language leaking into the interface.** It suggests a lack of editing, without proving authorship. [Appearance](evidence/feedback-apps/settings-appearance-1280.png) says “Permanent label, 44px target, work-surface fill” and describes snow on roofs beside an empty green road. Show a roof responding to the chosen season and a believable sample transaction. Keep Settings’ quiet register. Remove repeated explanations across Sign in and Unlock while preserving the account, session distinction and recovery warning. Submit a blank username. Place the correction beside Username.

**Shared UI.** Keep the warm paper, dark marine ink, serif dates and tabular figures. The cut disintegrates into specks on Hub and login. Draw it once in a continuous rule pointing at real detail. Remove decorative strays. Use underlines for navigation, pale fill plus a mark for selection and cobalt for the commit. Replace literal arrow characters with optically aligned icons. The old application resurfaces in the native file picker, browser discard prompt and [Game](evidence/feedback-apps/settings-game-390.png) checkboxes drawn as large as buttons. Keep 44px hit areas around 18px marks. Compare Clinic, Gym, Filters and PTO in grayscale. Location, choice, focus and commit must remain distinct.

**Motion.** Preserve the opaque 24px Apps entrance, nearly settled by 140ms, and immediate placement under reduced motion. Find → Escape → reopen left one focused input. Give Apps and Add the same interruptible dismissal. Spend additional animation on retaining identity, a 140ms date rule and a 240ms cover-to-detail match. Leave digits, typing, app switches and repeated saves immediate. Record rapid reversal, failed saves and lock during exit. No departing private frame may survive lock.

## Final sign-off

- Repeat the checks above in both themes at 320, 390×844, short landscape, tablet and 1280×800, normal and 200% text. Include real phone keyboards, forced colors, reduced motion, keyboard and screen-reader evidence. No hidden focus, clipped controls or overlapping 44px targets.
- Run five unprompted trials per task. Four must pass. Identify departure and check a habit within five seconds, reach pinned Activity in two taps, log weight in 15 seconds and two services in one visit in 45. Zero wrong-record writes.
- Record one continuous visit from a book to its completion day, trip and private photo, then back. Lock halfway on a second run. The photo disappears. The book, journey and light in the reading-room window remain. **That is the demonstration I would remember.**
