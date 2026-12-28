# Strict visual critique — 27 December 2026 (d)

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`. Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Finance and Travel civil day follow the real browser date (`2026-12-26`). Vault unlocked with the synthetic passphrase. This review did not edit application files, commit, restart servers, or reset the fixture.

Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder, prefix `strict-d-`. Sidecar `.json` files, `strict-d-measure.json`, and `strict-d-capture-notes.json` hold live boxes. Dark recaptures of the screens that failed in `-c` use the suffix `-dark`. Cursor IDE browser cannot set the HttpOnly `finance_session` cookie. Measurement used Playwright with the named cookies.

A finding is a **confirmed defect** only when the live screen breaks a MASTERPLAN rule. Taste is not a defect. Incomplete evidence is a fail. Rejected without exception: clipped last rows, missing page headings, two filled verbs, cuts that do not point at a selection, phone dock covering last useful rows, fractured words.

**Several consuming screens still clip last rows, park the cut off a selection, or miss a visible cut. Page headings are present. Travel 1280 last action, Town 1280 buildings, Garage shop last readings, Pixels mint matrix, and Media spine word-splits hold. Finance Home 1280, Pixels phone Year, Login 1280 first viewport, and several phone docks do not.**

---

## Verdict

**Fail. Do not mark Hub phone last line, Finance Home 1280 last table, Town cut and shoreline, Pixels 1280 last fact, Pixels 390 Year, Garage index wrap and missing cut, Garage duplicate Tire rotation, Media Library last rows, Media Now empty cut, Media detail Save and phone dock, Settings cut, or Login cut and 1280 clip done.**

Live figures used below are only what the screens published: Finance net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, quote date none; Garage `2 vehicles`, `Synthetic wagon` last reading `12,453 mi` on `Saturday, Dec 26`; Health `No weight yet.`; Town `4 of 6` habits; Travel no upcoming trip and `Show all 21 past trips`; Media library `180` saved items and nothing in progress; Pixels `Active days 308`, `Longest run 302`, `Trip days 33`. No figures were invented.

`/api/auth/me` with the named cookies returned 200. The fixture was not reset. `/api/vault/status` reported `exists: true` at capture. Unlock used `#vault-passphrase` then the inner `Unlock` control.

---

## Capture notes

- Town `/api/town/summary` `today` is `2026-10-29`. Travel summary `today` is `2026-12-26`. Media library count is 180; `in_progress` is 0.
- Hub settled `h1` is `Thursday, October 29` at 40/44 serif desktop and 30/34 phone. Week ruler is 26 Mon–1 Sun. Yesterday’s `Open in Pixels` is present.
- Finance Home published net worth in 11 ms after unlock. Home opens on `Dec 26` / `December`, matching the browser civil day.
- Phone dock top is y=787 on 390×844. Dock labels are Hub, Apps, Add, Find, Sections.
- Login was captured without session cookies.
- Media detail is `/media/item/180` (`Synthetic book 179`).
- Garage `/garage` opens the two-vehicle index. The shop is `/garage?v=gar_gV8QORxjg8Ys5a1tcFOSDA` after choosing `Synthetic wagon`. An earlier Garage wait that accepted `No vehicles yet` was discarded; the recapture waited for decrypt.
- Dark recapture used `suite-theme=dark`. Live `data-theme` is `dark` and ground is `rgb(16, 25, 31)`.

---

## Previous D1–D16

### D1. Hub 390 dock shears Plan a trip
**Held.**  
`strict-d-hub-390.png`. Live `Plan a trip` top 709 bottom 753, dock top 787. The named Plan a trip shear is gone. The last useful line under it is scored as N1.

### D2. Travel 1280 clips Show all 21 past trips
**Held.**  
`strict-d-travel-1280.png`. `Show all 21 past trips` top 580 bottom 624 on an 800 px frame. Travel 390 holds: `Show all 21 past trips` top 623 bottom 667, dock 787.

### D3. Travel has no cut
**Held.**  
Live Travel 1280 and 390: `.soundings-cut.trip-cut` 10×11 on the selected card `Synthetic journey 0`. Parent class `trip-card trip-postcard trip-card--selected`. Page heading `Trips` is visible at 26/32.

### D4. Town cut sits on Buildings, not a selected building
**Still confirmed.**  
`strict-d-town-1280.png`, `strict-d-town-390.png`. No building is selected. Desktop `.soundings-cut.today-cut` box is 0×0 at the origin, parent `Today4 of 6 checkedNext: Synthetic habit 1`. Phone cut is 10×11 at top 166, parent `Today 4 of 6 checked Next: Synthetic habit 1`. MASTERPLAN: the cut points from a selected date, stop, or ledger column; Town keeps direct selection. A missing desktop cut and a phone cut on the Today summary do not point at a selected building.  
Selector: Town `.soundings-cut`.

### D5. Town 1280 clips Music bar and Arcade
**Held.**  
Live Town 1280: `Music bar Artists` top 543 bottom 588. Arcade sits on the same row. Library and Theater above them are whole. Last habit rows are whole in the 800 px frame.

### D6. Town drawing does not share Hub shoreline silhouettes
**Still confirmed.**  
Hub 1280 shoreline is `/hub/shoreline-night.svg` at 1200×64 (window, sawtooth roofs, paired arms, launch). Town 1280 map is an 856×148 isometric night district. Town 390 crop is 366×64. MASTERPLAN: public Signal House, Hub, and Town share these silhouettes.  
Selector: Town exterior SVG; Hub `.shoreline` / `img` shoreline.

### D7. Pixels 1280 clips the last selected-day action
**Still confirmed.**  
`strict-d-pixels-1280.png`. Selected day `Thu, Oct 29, 2026`. Last fact `Town check-in · Synthetic habit 2` top 686 bottom 804. `Open Town check-in` top 751 bottom 795. Legend `Less More` top 737 bottom 758. Frame 800. The fact row still crosses the frame.  
Selector: Pixels selected-day column `article.fact`.  
Cut sits on the selected year cell (`.l2.pixel.selected`) at top 407. That cut placement holds.

### D8. Pixels Year is not the mint night matrix
**Held.**  
Live year cells compute `rgb(78, 201, 164)`. Token `--pixel-2` is `#4ec9a4`. That fill is mint. Dark Year uses the night mint ramp.  
Selector: `.l2.pixel`, `--pixel-*`.

### D9. Garage 1280 clips the last reading row
**Held.**  
`strict-d-garage-vehicle-1280.png`. Reading `12,453 mi Saturday, Dec 26` top 646 bottom 699. Reading `12,452 mi Saturday, Dec 12` top 699 bottom 752. Both rows are whole on an 800 px frame. `Show all 3 readings` is visible below them.  
Selector: Garage Readings list.

### D10. Garage 390 dock shears Coming up
**Held.**  
`strict-d-garage-vehicle-390.png`. `Coming up` heading top 658 bottom 686. First `Tire rotation` row top 686 bottom 751, dock top 787. The due line clears the dock.  
Selector: Garage Coming up list.

### D11. Garage repeats Tire rotation
**Still confirmed.**  
Live Garage shop body lists `Tire rotation: due Sunday, Feb 28, 2027, at 42,000 mi, 29,547 mi remaining, 64 days remaining.` under Coming up and again under Schedule, then an archived Tire rotation restore row. `Tire rotation` occurs 7 times. MASTERPLAN §5: a readable shop; show both thresholds. Duplicate identical upcoming rows fail that shop.  
Selector: Garage Coming up / Schedule.  
Cut sits under the selected vehicle name `Synthetic wagon` (1280 top 229; 390 top 195). One filled verb `Update reading`. Overview / Schedule / History are present. Those checks hold.

### D12. Media Library cover titles fracture
**Held.**  
`strict-d-media-library-1280.png`, `strict-d-library-cover-crop-1280.png`. Absent artwork uses a cloth-spine fallback. Cover inner text is `S Synthetic book 179`. The spine wraps `Synthetic book` / `179` on word boundaries. MASTERPLAN acceptance rejects fractured words. The previous mid-word splits are gone.  
Selector: Library cover fallback `.art-title`.

### D13. Media detail field order and missing cut
**Held.**  
`strict-d-media-detail-1280.png`, `strict-d-media-detail-390.png`. Live detail leads with `Note (optional)` beside artwork (label top 282), then Progress (top 507), then Rating. Cut 10×11 at top 220, parent `Book Read Note (optional)`. Title `Synthetic book 179` is serif 40/44 desktop. The named order and missing-cut defects are gone. Save visibility is scored as N5.  
Selector: Media detail form; `.soundings-cut.detail-cut`.

### D14. Media Now and Library have no cut
**Still confirmed.**  
Now 1280 and 390: cut 10×11 on `section.now-selected` whose text is `In progress Nothing in progress. Pick something from your library.` Nothing is in progress. MASTERPLAN: the cut points from a selected date, stop, or ledger column. An empty Now section is not a selection. Library 1280 cut sits on selected filter `All items` (10×11 at top 201). Library 390 cut box is 0×11 at left 70 — no visible pointer.  
Selector: `.soundings-cut` on `/media` and `/media/library`.

### D15. Settings has no cut
**Still confirmed.**  
`strict-d-settings-1280.png`, `strict-d-settings-390.png`. Cut 11×10 on `Account Synthetic User · synthetic` (1280 top 294; 390 top 238). `selectedAncestor` is null. No register row is selected. MASTERPLAN: the cut points at a selection.  
Selector: `.soundings-cut.settings-cut` on `/settings`.  
Settings 390 last row `Notes Not connected` top 725 bottom 774, dock 787. Dock clearance holds. Page heading `Settings` holds.

### D16. Login cut sits on the form card, not a field selection
**Still confirmed.**  
`strict-d-login-1280.png`, `strict-d-login-390.png`. Cut 10×11 at the top of `form.login-form`, above Username (1280 cut top 612, Username top 663; 390 cut top 273, Username top 324). MASTERPLAN: the cut points from a selected date, stop, or ledger column. The first field is not a selection. One filled verb `Sign in` on phone. Heading `Sign in` 26/32. Required copy states the account, why the passphrase is needed, and that nobody can reset it. Desktop first-viewport clip is scored as N9.  
Selector: login `.soundings-cut`.

---

## New confirmed defects

### N1. Hub 390 dock shears the free-day line
**Severity:** high. **Confirmed defect.**  
`strict-d-hub-390.png`. `Nothing scheduled through Friday` (`p.free-day`) top 769 bottom 793, dock top 787. MASTERPLAN acceptance: phone dock must not cover last useful rows.  
Selector: Hub `p.free-day`.

### N2. Finance Home 1280 clips the daily amounts header
**Severity:** high. **Confirmed defect.**  
`strict-d-finance-1280.png`. Table header `Date Posted in Posted spent Scheduled` top 780 bottom 820 on an 800 px frame. Balance sheet, equation, quote date none, Refresh prices, December plot, and cut on selected day 26 hold. Phone Home last useful rows clear the dock.  
Selector: Finance Home daily amounts table header row.

### N3. Media Library 1280 clips Synthetic book 177
**Severity:** high. **Confirmed defect.**  
`strict-d-media-library-1280.png`. Last card `Synthetic book 177` top 696 bottom 821. Cover top 704 bottom 812. Frame 800.  
Selector: Library `article.media-card`.

### N4. Media Library 390 dock covers Synthetic book 177
**Severity:** high. **Confirmed defect.**  
`strict-d-media-library-390.png`. Card `Synthetic book 177` top 694 bottom 819. Cover top 702 bottom 810. Dock top 787. `Completed` is under the dock.  
Selector: Library last visible `article.media-card`.

### N5. Media detail hides Save and clips Clear rating
**Severity:** high. **Confirmed defect.**  
`strict-d-media-detail-1280.png`. MASTERPLAN §7: Keep Save visible. Live `Save changes` top 1225 bottom 1269, below the 800 px frame. `Clear rating` top 764 bottom 808. Tags label top 816.  
Selector: Media detail `Save changes`; `Clear rating`.

### N6. Media detail 390 dock covers Rating
**Severity:** high. **Confirmed defect.**  
`strict-d-media-detail-390.png`. Rating label is the last visible line. Rating `0` top 800 bottom 844, dock top 787.  
Selector: Media detail rating options.

### N7. Town 390 dock covers habit rows
**Severity:** high. **Confirmed defect.**  
`strict-d-town-390.png`. `Synthetic habit 4` and `Synthetic habit 5` top 791 bottom 837, dock top 787. Today count and next Check in sit above the fold.  
Selector: Town Buildings list habit buttons.

### N8. Pixels 390 Year omits the month and the cut
**Severity:** high. **Confirmed defect.**  
`strict-d-pixels-390.png`. Year orientation 355×139 at top 159. Then a `Month view` select. No seven-column month. No selected date. Cut count 0. URL is `/pixels?year=2026&day=2026-10-29`. MASTERPLAN §9: on phone show the whole year as orientation, then a seven-column month with full targets and the same selected date.  
Selector: Pixels phone Year; `.soundings-cut`.

### N9. Login 1280 clips the passphrase and Sign in
**Severity:** high. **Confirmed defect.**  
`strict-d-login-1280.png`. Username top 663 bottom 713. Passphrase top 785 bottom 835. `Show password` top 788 bottom 832. `Sign in` top 903 bottom 947. Frame 800. Phone login keeps Username, passphrase, Show, and Sign in in the first viewport.  
Selector: login passphrase `input.ui-field__control`; `Sign in`.

### N10. Garage index fractures America/Los_Angeles and has no cut
**Severity:** medium. **Confirmed defect.**  
`strict-d-garage-1280.png`, `strict-d-garage-390.png`. Index rows wrap `Miles · USD · America/Los_Angeles · Tire rotation` with `overflow-wrap: anywhere` inside a 184 px copy column. Live 1280 paint breaks `America/Los_Angeles` as `America/Los_Angel` / `es`. Cut count 0. No vehicle is selected. MASTERPLAN acceptance: reject fractured words. MASTERPLAN: use the cut once per view.  
Selector: Garage vehicle index meta span; `.soundings-cut` on `/garage`.

---

## Rows that held

| Check | Live evidence |
|---|---|
| Page headings visible | Every requested screen has a visible `h1`. |
| Hub 1280 daily edition | Date `Thursday, October 29`, 64 px shoreline, cut on `29 Thu`, habits with Check in / Undo, `Open in Pixels`. |
| Hub 390 first task | Habits and Check in sit above the fold. Cut on `29 Thu`. Shoreline 358×64. `Plan a trip` clears the dock. |
| Finance Home 390 | Balance sheet, `$0.00`, equation, quote date none, Refresh prices, week plot, cut on selected day 26. Last Home action clears the dock. |
| Finance / Travel civil day | December 26 matches the browser date named for those apps. |
| Travel 1280 / 390 | Heading `Trips`. One filled `Plan a trip`. Cut on selected `Synthetic journey 0`. Show all clears the frame and the dock. |
| Clinic 1280 / 390 | `h1` Clinic 26/32. Add weight, native date `10/29/2026`, resolved `Thursday, 29 October 2026`, Save. Cut on the resolved day. Phone Explore room / Clinic records top 738 bottom 782, dock 787. |
| Pixels 1280 matrix and cut | Mint cells. Cut on the selected year cell. |
| Town 1280 buildings | Music bar and Arcade whole. Today list whole. |
| Garage shop verbs and tabs | One filled `Update reading`. Add vehicle outlined on the open shop. Phone stacks vehicle, gauge, Overview / Schedule / History. Last readings whole. Coming up clears the dock. |
| Settings 390 dock | Notes row clears the dock. Masthead reads Settings. |
| Media Now empty | Honest empty. Heading Now. Dock clear. |
| Media Library titles | Spine titles wrap on words. List titles `Synthetic book 179` and following are whole. |
| Media detail order | Note beside artwork, then progress, then rating. Cut present. |
| Login phone task | Username, passphrase, Show, Sign in reachable. |
| Dark recapture | Failed `-c` screens recaptured at both viewports. Ground `rgb(16, 25, 31)`. Same clip, cut, and Year-phone defects remain. |

---

## Taste, not scored as defects

- Finance phone sections wrap onto two rows. All nine labels are whole.
- Media Now lower page is empty ground. The empty sources are honest.
- Travel cards typeset dates and `No destination saved.` Coordinates are absent; invented geography is not present.
- Settings Appearance preview lives on the Appearance page, not on the index. The index shows current values.
- Login 1280 uses a two-column lockup. Phone keeps the required passphrase sentences.
- Town `Lv 10 · Max` is game chrome.
- Pixels selected-day serif `Thu, Oct 29, 2026` holds the compact date role.
- Hub two filled Check in buttons belong to two open habits.
- Clinic filled `Clinic` chip is the selected room beside filled `Save`.
- Garage 390 `Record meter replacement` wraps onto two lines inside the button.

---

## Screen verdicts

| Screen | 1280 | 390 | Verdict |
|---|---|---|---|
| Hub | `strict-d-hub-1280.png` | `strict-d-hub-390.png` | **FAIL** phone dock on the free-day line. Desktop holds. Plan a trip holds. |
| Finance Home | `strict-d-finance-1280.png` | `strict-d-finance-390.png` | **FAIL** 1280 daily table header clip. Phone holds. |
| Travel trips | `strict-d-travel-1280.png` | `strict-d-travel-390.png` | **PASS** named visual checks |
| Media Now | `strict-d-media-now-1280.png` | `strict-d-media-now-390.png` | **FAIL** cut on empty In progress |
| Media Library | `strict-d-media-library-1280.png` | `strict-d-media-library-390.png` | **FAIL** last card clip; phone dock; phone cut width 0 |
| Media detail | `strict-d-media-detail-1280.png` | `strict-d-media-detail-390.png` | **FAIL** Save below the fold; Clear rating clip; phone dock on Rating |
| Town | `strict-d-town-1280.png` | `strict-d-town-390.png` | **FAIL** cut not on a building; shoreline kinship; phone dock on habits |
| Clinic | `strict-d-clinic-1280.png` | `strict-d-clinic-390.png` | **PASS** named visual checks |
| Pixels Year | `strict-d-pixels-1280.png` | `strict-d-pixels-390.png` | **FAIL** 1280 last fact clip; phone month and cut missing. Mint matrix holds. |
| Garage | `strict-d-garage-1280.png` | `strict-d-garage-390.png` | **FAIL** index wrap and missing cut; shop still repeats Tire rotation. Last readings and Coming up hold. |
| Settings | `strict-d-settings-1280.png` | `strict-d-settings-390.png` | **FAIL** cut on an unselected Account row. Dock and headings hold. |
| Login | `strict-d-login-1280.png` | `strict-d-login-390.png` | **FAIL** cut does not point at a selection; 1280 clips passphrase and Sign in. Phone task holds. |

---

## What must not be marked done

Hub phone last line, Finance Home 1280 last table, Town cut and shoreline kinship, Pixels 1280 selected-day column, Pixels phone Year month, Garage index wrap and duplicate upcoming work, Media Library last rows, Media Now cut on empty, Media detail Save, Settings cut, Login cut and 1280 first viewport, and any phone dock that covers the last useful row.
