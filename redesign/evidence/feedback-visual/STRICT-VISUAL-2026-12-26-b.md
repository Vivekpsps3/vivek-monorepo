# Strict visual critique — 26 December 2026 (b)

Independent review of the Soundings redesign. Judged against `redesign/MASTERPLAN.md`. Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Vault unlocked with the synthetic passphrase. This review did not edit application files, commit, restart servers, or reset seeds.

Evidence inspected with the image reader: newest 390 captures `coord-hub-390.png`, `coord-finance-390.png`, `coord-travel-390.png`, `coord-pixels-390.png`, `coord-garage-390.png`, `coord-town-390.png`, `coord-media-390.png`, `coord-settings-390.png`, `coord-clinic-390.png`, `coord-g03-firstpaint-390-after-g04.png`, plus `coord-g04-390.png`. 1280 counterparts under `redesign/evidence/`: `coord-hub-1280.png`, `coord-hub-live-1280.png`, `coord-finance-1280.png`, `coord-finance-1280-wait.png`, `coord-finance-live-1280.png`, `coord-finance-ready-1280.png`, `coord-garage-1280.png`, `coord-g04-1280.png`, `coord-town-1280.png`, `coord-pixels-1280.png`, `coord-settings-1280.png`. Travel, Media, and Clinic have no `coord-*-1280.png`. Live 390×844 and 1280×800 frames were recaptured after unlock.

A finding is a **confirmed defect** when the live screen or the named evidence PNG breaks a MASTERPLAN rule. A finding is **taste** when the rule is met or the choice is not specified.

**Settled Hub can check a habit. The redesign still fails cut placement, shoreline kinship, type roles, dock clearance, one filled verb, phone Lock, civil dates, and clipped last rows.**

---

## Verdict

**Fail. Do not mark Hub, Finance Home, Garage, Town, Clinic, Pixels Year, Travel, Media Now, or Settings done.**

Live figures used below are only what the screens published: Finance net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, quote date none; Garage `Synthetic wagon` last reading `12,453 mi` on `2026-12-25`; Health `No weight yet.`; Town `4 of 6` habits; Travel no upcoming trip; Media nothing in progress. No figures were invented.

Several 1280 evidence files are stale relative to live UI: `coord-finance-1280.png` is the unlock form; `coord-garage-1280.png` is vault locked; `coord-hub-1280.png` and `coord-pixels-1280.png` still show 25 December and empty selected-day copy; `coord-finance-live-1280.png` is an empty Home skeleton. Live recapture is the authority for current layout.

Fixture drift: `coord-garage-390.png` and `coord-g03-firstpaint-390-after-g04.png` show `1 vehicle`. Live Garage shows `2 vehicles` (`Strict G03 hatch`, `Synthetic wagon`). Seeds were not reset.

---

## Capture notes

- Town `/api/town` `town.today` is `2026-10-29`. Media calendar `today` is `2026-10-29`. Travel summary `today` is `2026-12-25`.
- Hub 390 first paint measured `Friday, December 25` at 323 ms, then `Thursday, October 29` at 574 ms. Settled Hub matches `coord-hub-390.png`.
- An early live Hub frame at ~1.2 s after navigation still showed `Friday, December 25`, `Checking dates…`, and skeleton habits. After sources settled, habits and Check in appeared.
- Phone dock top is y=787 on 390×844. Header Search and Lock compute to `display: none` below 760 px. Dock Find is present. Account menu is Settings and Sign out only.
- Cursor IDE browser cannot set the HttpOnly `finance_session` cookie. Live measurement used Playwright with the named cookies. No seed reset.

---

## Confirmed defects

### D1. Hub 390 first paint uses the viewer clock
**Severity:** high. **Confirmed defect.**  
Live Hub 390 at 323 ms paints `h1` `Friday, December 25` and week `22 Tue`–`28 Mon`. Town today is `2026-10-29`. At 574 ms the edition becomes `Thursday, October 29`. MASTERPLAN §3: Hub date, seven-day ruler, and yesterday’s `Open in Pixels` follow the edition day. A December first paint points Open in Pixels at the wrong yesterday.  
Evidence: live measure; early live frame. Settled `coord-hub-390.png` is correct.  
Selector: Hub `h1`. Owner: Hub date.

### D2. Phone Lock is not reachable from chrome
**Severity:** high. **Confirmed defect.**  
MASTERPLAN §2 desktop masthead includes lock. Phone keeps Hub, Apps, Add, Find, Sections. Live 390: `.lock-toggle` and `.search-toggle` are `display: none`. Find covers Search. Account menu has Settings and Sign out, no Lock. Lock Finance exists only after Settings → Finance. A phone user cannot lock the vault from the current view.  
Selector: `.lock-toggle`, `.suite-account`, `/settings/finance` `Lock Finance`.  
Search on phone: Find is present. That half of the Lock/Search check passes.

### D3. Finance Home civil day is 25 December
**Severity:** high. **Confirmed defect.**  
`coord-finance-390.png` and live Finance 390/1280 open on `Dec 25`, week `Dec 22 – Dec 28`, range `12/01/2026`–`12/31/2026`. Town today is 29 October. Hub settled edition is `Thursday, October 29`. Duplicate `Dec 25` appears in the month readout, the plot selection, and the day panel. MASTERPLAN §4: today’s balance sheet and the month plot.  
Selector: Finance Home month plot, `.month-plot__day`.  
`$0.00` equation, quote date none, and Refresh prices are present.

### D4. Finance 390 section index clips Calendar
**Severity:** high. **Confirmed defect.**  
`coord-finance-390.png` and live Finance 390 show `Calendar` as `Calend`. Live box: Calendar left 328, right 414 on a 390 viewport. Bills, Pay, Planning, Imports sit fully off-canvas (Bills left 414). Horizontal index overflow with a sheared label.  
Selector: Finance section nav, Calendar link from `finance-navigation.ts`.

### D5. Travel clips the last visible trip
**Severity:** high. **Confirmed defect.**  
`coord-travel-390.png` and live Travel 390: third past card `Jun 29 – Jul 4, 2026` top 693 bottom 915, dock top 787. Live Travel 1280: `Oct 12 – 20, 2026` top 730 bottom 885 on an 800 px frame. MASTERPLAN acceptance: reject clipped last rows.  
Selector: `a.trip-card.trip-postcard`.

### D6. Travel relative dates follow 25 December
**Severity:** high. **Confirmed defect.**  
Cards print `329 days ago`, `254 days ago`, `179 days ago`. 30 Jan 2026 to 25 Dec 2026 is 329 days. Town today 29 Oct 2026 would not yield 329. Travel summary `today` is `2026-12-25`.  
Selector: trip postcard age line.

### D7. Travel page heading is visually concealed
**Severity:** medium. **Confirmed defect.**  
Live `h1` `Trips` has class `ui-page-header__title--concealed`, clip `rect(0,0,0,0)`, 1×1 px. Phone and desktop show the section tabs and `No upcoming trips.` with no visible page title. MASTERPLAN type: one sans page heading per view. Trip titles are Source Serif 4 at 19/550, not the 40/44 or compact 30/34 date-or-title role.  
Selector: `h1.ui-page-header__title--concealed`, trip `h3`.

### D8. Travel cut does not mark a selected trip
**Severity:** medium. **Confirmed defect.**  
When there is no upcoming trip, `travel.component.ts` places `.soundings-cut.trip-cut` under the `Past` heading. MASTERPLAN: use the cut once per view to point from a selected date, stop, or ledger column toward its detail. The Past label is not a selected stop.  
Selector: `.soundings-cut.trip-cut`.

### D9. Travel cards have no route print
**Severity:** medium. **Confirmed defect.**  
MASTERPLAN §6: each trip gets a small route print with labelled endpoints, or a local map crop, or typeset dates and destination. Live and `coord-travel-390.png` typeset dates and `No destination saved.` only. Empty geography is honest. The missing print/crop on every card is not.  
Selector: `.trip-card.trip-postcard`, `.route-print`.

### D10. Settings 390 clips Flight schedules under the dock
**Severity:** high. **Confirmed defect.**  
`coord-settings-390.png` shears `Flight schedules` at the dock. Live: Flight schedules top 769 bottom 833, dock top 787. After scroll, Connections rows clear the dock. First viewport still clips the last useful Connections row.  
Selector: Settings index Connections, Flight schedules link.  
Masthead current app reads `Apps` on `/settings`. That label is a confirmed chrome defect against current section in the title bar.

### D11. Settings cut sits under the page title
**Severity:** medium. **Confirmed defect.**  
`settings-shell.component.html` places `.soundings-cut.settings-cut` immediately after `h1` Settings. Live 390 box y=113. The cut does not point from a selected register row.  
Selector: `.soundings-cut.settings-cut`.

### D12. Pixels 390 omits year orientation and clips day records
**Severity:** high. **Confirmed defect.**  
MASTERPLAN §9: on phone show the whole year as orientation, then a seven-column month. `coord-pixels-390.png` and live `/pixels` open month + day sheet. Year grid box is 0×0. Sheet covers days 11–17. Live dock clip: `Town check-in · Synthetic habit 3` top 774 bottom 818, dock 787. Find a date `10/29/2026` plus sheet `Thu, Oct 29, 2026` repeats the civil day; the native-plus-resolved pair is required on fields, but the sheet still covers the month the phone is supposed to keep.  
Selector: `.year-grid`, `app-memory-preview`, `.phone-dock`.

### D13. Pixels Year is not the mint night matrix
**Severity:** medium. **Confirmed defect.**  
MASTERPLAN §9: keep the mint night matrix. Live cells compute `rgb(47, 128, 122)`, token `--pixel-2: #2f807a`. That is teal. `coord-pixels-1280.png` is the same family.  
Selector: Year grid cells, `--pixel-*` in `packages/ui/tokens.css`.

### D14. Pixels 1280 clips the last selected-day action
**Severity:** medium. **Confirmed defect.**  
Live Pixels 1280 with day `2026-10-29`: `Open Town check-in` top 795 bottom 839 on an 800 px frame.  
Selector: selected-day column.

### D15. Town map is a thin strip, not a readable place
**Severity:** high. **Confirmed defect.**  
MASTERPLAN §8: fill the space between buildings; phone shows a pannable district crop; public Signal House, Hub, and Town share shoreline silhouettes. Live Town 390 map SVG is 366×70 at y=296. Live Town 1280 map is 856×156. Buildings cannot be picked from the crop. Hub shoreline shows window, sawtooth roofs, paired arms, red launch. Town does not share that elevation. Stale `coord-town-1280.png` still shows a full isometric district; live and `coord-town-390.png` do not.  
Selector: Town exterior SVG.  
Town cut sits on `Buildings` `SUMMARY`, not on a selected building.

### D16. Town 1280 clips the Today rail
**Severity:** medium. **Confirmed defect.**  
Live Town 1280: `Travel · +0/15 XP today` top 792 bottom 816 on an 800 px frame. The last Today source row shears at the frame.  
Selector: Town Today inspector.

### D17. Garage repeats Tire rotation and uses ISO dates
**Severity:** high. **Confirmed defect.**  
`coord-g04-390.png` lists Tire rotation three times with the same due line. Live vehicle Overview Coming up repeats the same three identical `Tire rotation: due 2027-02-28, at 42,000 mi, 29,547 mi remaining, 65 days remaining.` Odometer and every reading print `2026-12-25` with no resolved civil day. Town today is 29 October. No vehicle silhouette. Index of two vehicles has zero `.soundings-cut`. Opened vehicle has one cut. MASTERPLAN §5: stack vehicle, dated gauge, Overview / Schedule / History; show both thresholds. Duplicate identical upcoming rows fail a readable shop.  
Selector: Garage Coming up list, odometer date, `.soundings-cut.garage-cut`.  
`coord-garage-390.png` last reading `12,450 mi` sits above the dock. Live last reading bottom 775, dock 787: dock clearance on that row currently holds.

### D18. Garage vehicle view has two filled verbs
**Severity:** medium. **Confirmed defect.**  
MASTERPLAN: one filled verb per decision. Live Garage vehicle 390/1280 fills `Add vehicle` and `Update reading`.  
Selector: Garage header Add vehicle, Update reading.

### D19. Clinic phone type, measure, and two filled verbs
**Severity:** medium. **Confirmed defect.**  
`coord-clinic-390.png` and live Clinic 390: `h1` Clinic is 21.6 px, not page 26/32. Weight label to field gap is 12 px; MASTERPLAN measure is 4 px above fields. Filled verbs: `Add weight` and `Save`. Date field shows native `10/29/2026` and resolved `Thursday, 29 October 2026` — that pair is required, not a duplicate-date defect. Cut sits on the resolved civil day. Explore room / Clinic records sit above the dock on this capture. Desktop Clinic 1280 leaves the right half empty; the illustrated room is below the fold. MASTERPLAN §8: let the illustrated room expand underneath.  
Selector: Clinic `h1`, weight label/field, Add weight, Save.

### D20. Media Now cut points at an empty heading
**Severity:** medium. **Confirmed defect.**  
`now.component.ts` places `.soundings-cut.now-cut` under `In progress` even when copy is `Nothing in progress.` Live covers count 0. Empty is honest. The cut is not pointing from a selected work. MASTERPLAN §7 Now craft (160 px cover, ruled next rows) cannot appear without a continuing work; that empty is not scored as invented content. The decorative cut is scored.  
Selector: `.soundings-cut.now-cut`.  
Large empty ground below Coming out: taste, given honest empty.

### D21. Hub Town teaser does not share shoreline silhouettes
**Severity:** medium. **Confirmed defect.**  
Settled Hub 1280 shoreline is the coastal elevation. Below the fold, `Terraria-on-Sea` is two small houses. MASTERPLAN: Hub and Town share silhouettes.  
Selector: Hub Town teaser.

### D22. Hub phone fills three verbs
**Severity:** low. **Confirmed defect.**  
Settled Hub 390 fills two `Check in` buttons and `Plan a trip`. One filled verb per decision. Two open habits plus Plan a trip on one view.  
Selector: Hub habits Check in, Plan a trip.

### D23. Clinic 1280 empty field beside the form
**Severity:** medium. **Confirmed defect.**  
Live Clinic 1280: form column on the left, unused ground on the right, room not in the first viewport. Empty decorative field.  
Selector: Clinic room layout.

---

## Taste, not scored as defects

- Hub shoreline height 64 px, cut 10×11 under today, serif edition date 30/34 phone and 40/44 desktop: matches the contract on the settled frame.
- Finance cut on selected day 25: present. Quantity `$0.00` at principal size: present. Plot days 22–28 sit above the dock on the current 390 capture.
- Phone Find in the dock: Search remains reachable.
- Clinic resolved civil day beside the native date: required.
- Media `Nothing in progress` / `Nothing coming out this month`: honest empty.
- Travel `No destination saved.`: honest empty geography.
- Settings Appearance page shows Town crop, sample field, and sample table: Appearance task can be done off the index.
- Garage Overview / Schedule / History on the opened vehicle: present.
- Pixels selected-day serif `Thu, Oct 29, 2026` and Town check-in records: present on live Year.
- `GOOD EVENING` on a 29 October fixture: greeting vs Town hour is independent of this date-clock defect; not separately failed.
- Town `Lv 10 · Max` chrome: game language, not a MASTERPLAN type-role miss by itself.

---

## Evidence vs live

| Screen | Newest 390 evidence | Live 390 / 1280 |
|---|---|---|
| Hub | Settled Oct 29, habits, shoreline, cut | Same after settle. First paint Dec 25. |
| Finance | `$0.00`, Dec 25, Calendar sheared | Same. |
| Travel | Third card clipped, no prints | Same. 1280 last card clipped. |
| Pixels | Month + sheet, no year orientation | Same. Dock clips habit 3. |
| Garage | 1 vehicle, ISO dates, no cut in first paint | 2 vehicles. Opened wagon matches g03 first paint plus cut. g04 shows triple Tire rotation. |
| Town | 70 px crop, buildings list | Same. 1280 map 156 px, not the stale isometric PNG. |
| Media | Empty Now, large empty field | Same. Cut under In progress. |
| Settings | Flight schedules on the dock | Same. |
| Clinic | Weight form, dock clear on this PNG | Same. h1 21.6 px. |

---

## What must not be marked done

Hub first paint, Finance Home dates and phone index, Travel clips and dates, Settings dock clip, Pixels phone Year contract, Town as a readable place, Garage duplicate upcoming rows, Clinic phone type and filled verbs, and any cut that does not point at a selection.
