# Strict visual critique — 28 December 2026 (e)

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`. Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Finance and Travel civil day follow the real browser date (`2026-12-27`). Vault unlocked with the synthetic passphrase. This review did not edit application files, commit, restart servers, or reset the fixture.

Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder, prefix `strict-e-`. Sidecar `.json` files, `strict-e-measure.json`, `strict-e-recheck.json`, `strict-e-paint-probe.json`, `strict-e-spine.json`, and `strict-e-capture-notes.json` hold live boxes. Dark recaptures of the screens that failed in `-d` use the suffix `-dark`. Cursor IDE browser cannot set the HttpOnly `finance_session` cookie. Measurement used Playwright with the named cookies.

A finding is a **confirmed defect** only when the live screen breaks a MASTERPLAN rule. Taste is not a defect. Incomplete evidence is a fail. Rejected without exception: clipped last rows, missing page headings, two filled verbs, cuts that do not point at a selection, phone dock covering last useful rows, fractured words.

**Several consuming screens still clip last rows, park the cut off a selection, fracture spine titles, or hide Save. Page headings are present. Hub phone last line, Finance Home 1280 last useful rows, Travel, Clinic, Pixels phone Year, Login first viewport, and Settings dock hold. Garage 390 Coming up, Media spines, Media detail Save, Pixels 1280 last help line, Garage index cut, Plan a trip phone Time off, and Town 390 later building lots do not.**

---

## Verdict

**Fail. Do not mark Garage 390 Coming up, Media Library spine titles, Media detail Save, Pixels 1280 last help line, Garage index cut, Plan a trip 390 Time off, or Town 390 later building lots done.**

Live figures used below are only what the screens published: Finance net worth `$4,200.00`, holdings `$0.00`, other assets `$4,200.00`, debts `$0.00`, quote date none, balances `Dec 25`; Garage later settled at `2 vehicles`, `Synthetic wagon` last reading `12,450 mi` on `Monday, Dec 28`; Health `No weight yet.`; Town `4 of 6` habits; Travel no upcoming trip and `Show all 21 past trips`; Media library `180` saved items and nothing in progress; Pixels `Active days 308`, `Longest run 302`, `Trip days 33`. No figures were invented.

`/api/auth/me` with the named cookies returned 200. The fixture was not reset. `/api/vault/status` reported `exists: true` at capture. Unlock used `#vault-passphrase` then `button[type=submit]`.

Garage `/garage` first opened one vehicle, then later opened a two-vehicle index with `Strict G03 hatch` and `Synthetic wagon`. The later live index and shop are the figures used for Garage D9–D11 and N10.

---

## Capture notes

- Town `/api/town/summary` `today` is `2026-10-29`. Travel summary `today` is `2026-12-27`. Media library count is 180; `in_progress` is 0.
- Hub settled `h1` is `Thursday, October 29` at 40/44 serif desktop and 30/34 phone. Week ruler is 26 Mon–1 Sun. Yesterday’s `Open in Pixels` is present.
- Finance Home published net worth in 17 ms after unlock. Home opens on `Dec 27` / `December`, matching the browser civil day. Balance sheet line reads `Balances Dec 25 · Quote date: none`.
- Phone dock top is y=787 on 390×844. Dock labels are Hub, Apps, Add, Find, Sections. Plan a trip phone uses the editing bar `Cancel` / `Save draft` / `Save trip` at top 771.
- Login was captured without session cookies.
- Media detail is `/media/item/180` (`Synthetic book 179`).
- Garage shop is `/garage?v=gar_94Vje5YRI7dwCxzOVPRC5g` after choosing `Synthetic wagon`.
- Dark recapture used `suite-theme=dark`. Live `data-theme` is `dark` and ground is `rgb(16, 25, 31)`.

---

## Previous D1–D16

### D1. Hub 390 dock shears Plan a trip
**Held.**  
`strict-e-hub-390.png`. Live `Plan a trip` top 693 bottom 737, dock top 787. The named Plan a trip shear is gone.

### D2. Travel 1280 clips Show all 21 past trips
**Held.**  
`strict-e-travel-1280.png`. `Show all 21 past trips` top 580 bottom 624 on an 800 px frame. Travel 390 holds: `Show all 21 past trips` top 623 bottom 667, dock 787.

### D3. Travel has no cut
**Held.**  
Live Travel 1280 and 390: `.soundings-cut` 10×11 on the selected card `Synthetic journey 0`. Page heading `Trips` is visible at 26/32.

### D4. Town cut sits on Buildings, not a selected building
**Held.**  
`strict-e-town-1280.png`, `strict-e-town-390.png`. No building is selected. Cut count 0 on both viewports. The misplaced Buildings / Today cut is gone. MASTERPLAN: the cut points from a selected date, stop, or ledger column. With no selected building, the view no longer spends the cut on a non-selection.

### D5. Town 1280 clips Music bar and Arcade
**Held.**  
Live Town 1280: `Music bar Artists` top 561 bottom 606. Arcade sits on the same row. Last painted habit rows `Synthetic habit 4` and `Synthetic habit 5` top 749 bottom 794. Frame 800.

### D6. Town drawing does not share Hub shoreline silhouettes
**Held.**  
Hub 1280 shoreline is `/hub/shoreline-evening.svg` at 1200×64. Town 1280 shoreline is `/hub/shoreline-night.svg` at 856×64, class `town-shoreline`, with the tall window, paired arms, and launch. Town 390 shoreline is 64 px tall and uses the same asset. MASTERPLAN: public Signal House, Hub, and Town share these silhouettes.

### D7. Pixels 1280 clips the last selected-day action
**Held.**  
`strict-e-pixels-1280.png`. Painted selected-day column ends with `1 more named records` top 632 bottom 653. `article.fact` `Town check-in · Synthetic habit 2` top 686 bottom 804 is not painted; `elementFromPoint` hits the legend. The named last selected-day action is no longer the painted last row. The clipped help line under the year is scored as N11. Cut sits on the selected year cell (`.l2.pixel.selected`) at top 407.

### D8. Pixels Year is not the mint night matrix
**Held.**  
Live year cells compute `rgb(78, 201, 164)`. Token `--pixel-2` is `#4ec9a4`. That fill is mint. Dark Year uses the night mint ramp.

### D9. Garage 1280 clips the last reading row
**Held.**  
`strict-e-garage-vehicle-1280.png`. Reading `12,450 mi Monday, Dec 28` top 646 bottom 699. Reading `12,449 mi Saturday, Dec 12` top 699 bottom 752. Both rows are whole on an 800 px frame. `Show all 3 readings` is visible below them.

### D10. Garage 390 dock shears Coming up
**Still confirmed.**  
`strict-e-garage-vehicle-390.png`. `Coming up` heading top 706 bottom 734. `Tire rotation` due line top 734 bottom 799, dock top 787. The due line `4,550 mi remaining, 62 days remaining` is sheared by the dock. MASTERPLAN acceptance: phone dock must not cover last useful rows.  
Selector: Garage Coming up list.

### D11. Garage repeats Tire rotation
**Held.**  
Live Overview lists one Coming up row: `Tire rotation: due Sunday, Feb 28, 2027, at 17,000 mi, 4,550 mi remaining, 62 days remaining.` Schedule lists that same active task once, then one archived `Tire rotation` restore row. The previous seven identical upcoming repeats are gone. Cut sits under the selected vehicle name `Synthetic wagon` (1280 top 229; 390 top 195). One filled verb `Update reading`. Overview / Schedule / History are present.

### D12. Media Library cover titles fracture
**Still confirmed.**  
`strict-e-media-library-1280.png`, `strict-e-library-spine-1280.png`, `strict-e-library-spine-390.png`. Absent artwork uses a cloth-spine fallback. `.art-title` is `Synthetic book 179` in a 51×21 box at 1280 and a 75×21 box at 390, `overflow: hidden`. Live spine paint breaks the title as `Synthetic b` / `ook 179`. MASTERPLAN acceptance: reject fractured words. List titles `Synthetic book 179` and following stay whole.  
Selector: Library cover fallback `.art-title`.

### D13. Media detail field order and missing cut
**Held.**  
`strict-e-media-detail-1280.png`, `strict-e-media-detail-390.png`. Live detail leads with `Note (optional)` beside artwork (label top 258), then Progress (top 439), then Rating. Cut 10×11 at top 196, parent `Book Read Note (optional)`. Title `Synthetic book 179` is serif. The named order and missing-cut defects are gone. Save visibility is scored as N5.

### D14. Media Now and Library have no cut
**Held.**  
Now 1280 and 390: cut count 0. Nothing is in progress, and the empty Now section no longer spends a cut. Library 1280 cut 10×11 at top 201 on selected filter `All items`. Library 390 cut 10×11 at top 196 on `All items`.

### D15. Settings has no cut
**Held.**  
`strict-e-settings-1280.png`, `strict-e-settings-390.png`. Cut count 0. No register row is selected. The previous cut on the unselected Account row is gone. Settings 390 last row `Notes Not connected` top 725 bottom 774, dock 787. Page heading `Settings` holds.

### D16. Login cut sits on the form card, not a field selection
**Held.**  
`strict-e-login-1280.png`, `strict-e-login-390.png`. Cut count 0. The previous cut on `form.login-form` is gone. One filled verb `Sign in`. Heading `Sign in` 26/32. Required copy states the account, why the passphrase is needed, and that nobody can reset it. Desktop first-viewport task is scored under N9.

---

## Previous N1–N10

### N1. Hub 390 dock shears the free-day line
**Held.**  
`strict-e-hub-390.png`. `Nothing scheduled through Saturday` top 753 bottom 785, dock top 787. `Plan a trip` top 693 bottom 737.

### N2. Finance Home 1280 clips the daily amounts header
**Held.**  
`strict-e-finance-1280.png`. Last painted Home rows: `Food` top 732 bottom 776; `Spending rose $18.40 vs Nov 1–27` top 778 bottom 796. Daily amounts header `Date Posted in Posted spent Scheduled` top 930 bottom 970, below the 800 px frame. Balance sheet, equation, quote date none, Refresh prices, December plot, and cut on selected day 27 hold. Phone Home last useful rows clear the dock.

### N3. Media Library 1280 clips Synthetic book 177
**Held.**  
`strict-e-media-library-1280.png`. Last painted card `Synthetic book 177` top 689 bottom 800. Cover top 693 bottom 777. Frame 800. Spine fracture is scored as D12.

### N4. Media Library 390 dock covers Synthetic book 177
**Held.**  
`strict-e-media-library-390.png`. Card `Synthetic book 177` top 676 bottom 787. Dock top 787. `Completed` clears the dock.

### N5. Media detail hides Save and clips Clear rating
**Still confirmed.**  
`strict-e-media-detail-1280.png`. MASTERPLAN §7: Keep Save visible. Live `Save changes` top 1125 bottom 1169, below the 800 px frame. `Clear rating` top 640 bottom 684 holds. Tags label top 708.  
Selector: Media detail `Save changes`.

### N6. Media detail 390 dock covers Rating
**Held.**  
`strict-e-media-detail-390.png`. Painted last useful rows are `Unit` top 627 and `Pages` top 659 bottom 709. Rating `0 out of 10` top 816 bottom 860 is not painted; `elementFromPoint` hits Hub. Dock top 787. The named dock-on-Rating shear is gone from the first viewport. Save remains below the fold.

### N7. Town 390 dock covers habit rows
**Held.**  
`strict-e-town-390.png`. Painted last useful row `Synthetic archived habit` top 712 bottom 758, dock 787. Today count and next Check in sit above the fold. Habit buttons at top 757 are not painted; `elementFromPoint` misses them. Later building lots that are not painted are scored as N14.

### N8. Pixels 390 Year omits the month and the cut
**Held.**  
`strict-e-pixels-390.png`. Year orientation 355×139 at top 159. Then a seven-column October month. Selected date `29`. Cut 10×11 at top 663 on button `29`. URL is `/pixels?year=2026&day=2026-10-29`.

### N9. Login 1280 clips the passphrase and Sign in
**Held.**  
`strict-e-login-1280.png`. Username top 273 bottom 323. Passphrase top 391 bottom 441. `Sign in` top 497 bottom 541. Frame 800. Phone login keeps Username, passphrase, Show, and Sign in in the first viewport.

### N10. Garage index fractures America/Los_Angeles and has no cut
**Held for the named wrap and missing cut.**  
`strict-e-garage-1280.png`, `strict-e-garage-390.png`. Index rows read `Miles · USD · UTC · Tire rotation` with `overflow-wrap: normal`. The `America/Los_Angeles` fracture is gone. Cut count 1. The cut now sits on an unselected first vehicle; that placement is scored as N12.

---

## New confirmed defects

### N11. Pixels 1280 clips How activity colors work
**Severity:** high. **Confirmed defect.**  
`strict-e-pixels-1280.png`. `How activity colors work` top 780 bottom 824 on an 800 px frame. `Days after today are ahead of the calendar. They are not a predicted end.` top 751 bottom 772 is whole. MASTERPLAN acceptance: reject clipped last rows.  
Selector: Pixels Year help line.

### N12. Garage index cut sits on an unselected vehicle
**Severity:** medium. **Confirmed defect.**  
`strict-e-garage-1280.png`, `strict-e-garage-390.png`. Page copy is `Choose a vehicle.` Cut 10×11 at top 232, parent `Strict G03 hatch Miles · USD · UTC · Tire rotation`. No vehicle is selected. MASTERPLAN: the cut points from a selected date, stop, or ledger column.  
Selector: Garage index `.soundings-cut`.

### N13. Plan a trip 390 editing bar covers Time off
**Severity:** high. **Confirmed defect.**  
`strict-e-plan-390.png`. Editing bar top 771. `Time off` top 756 bottom 780. `Count selected dates as PTO` top 786 bottom 830. Helper `Weekdays start as Full…` top 838 bottom 901. MASTERPLAN: phone dock must not cover last useful rows; editing replaces navigation with Cancel and the commit verb. Destination and dates remain ready to type.  
Selector: Plan a trip Time off fieldset.

### N14. Town 390 Buildings list hides later lots
**Severity:** high. **Confirmed defect.**  
`strict-e-town-390.png`, `strict-e-paint-probe.json`. Painted Buildings stop at `Library` and `Theater` top 613 bottom 657. `Music bar` and `Arcade` top 661 bottom 705 are not painted; `elementFromPoint` hits Discoveries. `Clinic` and `Gym` top 709 bottom 753 are not painted; hit target is `Synthetic archived habit`. MASTERPLAN §8: a named building list stays one tap away. MASTERPLAN acceptance: reject clipped last rows.  
Selector: Town 390 Buildings list.

---

## Rows that held

| Check | Live evidence |
|---|---|
| Page headings visible | Every requested screen has a visible `h1`. |
| Hub 1280 daily edition | Date `Thursday, October 29`, 64 px shoreline, cut on `29 Thu`, habits with Check in / Undo, `Open in Pixels`. |
| Hub 390 first task | Habits and Check in sit above the fold. Cut on `29 Thu`. Shoreline present. `Plan a trip` and the free-day line clear the dock. |
| Finance Home 390 | Balance sheet, `$4,200.00`, equation, quote date none, Refresh prices, week plot, cut on selected day 27. Last Home action clears the dock. |
| Finance / Travel civil day | December 27 matches the browser date named for those apps. |
| Travel 1280 / 390 | Heading `Trips`. One filled `Plan a trip`. Cut on selected `Synthetic journey 0`. Show all clears the frame and the dock. |
| Plan a trip 1280 | Heading `Plan a trip`. Destination and dates ready to type. Time off helper whole. |
| Clinic 1280 / 390 | `h1` Clinic 26/32. Add weight, native date `10/29/2026`, resolved `Thursday, 29 October 2026`, Save. Cut on the resolved day. Phone Explore room / Clinic records top 738 bottom 782, dock 787. |
| Pixels 1280 matrix and cut | Mint cells. Cut on the selected year cell. Painted selected-day list whole. |
| Pixels 390 Year | Year orientation, seven-column October, selected 29, cut on 29. |
| Town 1280 buildings | Music bar and Arcade whole. Today list whole. Shoreline kinship holds. |
| Garage shop verbs and tabs | One filled `Update reading`. Add vehicle outlined on the open shop. Phone stacks vehicle, gauge, Overview / Schedule / History. Last readings whole. |
| Settings 390 dock | Notes row clears the dock. Masthead reads Settings. |
| Media Now empty | Honest empty. Heading Now. No cut on the empty section. Dock clear. |
| Media Library last cards | 1280 `Synthetic book 177` whole. 390 `Synthetic book 177` clears the dock. Cut on `All items`. |
| Media detail order | Note beside artwork, then progress, then rating. Cut present. Clear rating whole. |
| Login 1280 / 390 | Username, passphrase, Show, Sign in reachable. No misplaced cut. |
| Dark recapture | Failed `-d` screens recaptured at both viewports. Ground `rgb(16, 25, 31)`. Same Coming up, spine, Save, help-line, index-cut, and Town 390 list defects remain. |

---

## Taste, not scored as defects

- Finance phone sections wrap onto two rows. All nine labels are whole.
- Finance balance sheet line `Balances Dec 25` sits beside a December 27 plot. The civil day on the plot matches the browser date.
- Media Now lower page is empty ground. The empty sources are honest.
- Travel cards typeset dates and `No destination saved.` Coordinates are absent; invented geography is not present.
- Settings Appearance preview lives on the Appearance page, not on the index. The index shows current values.
- Login 1280 uses a single-column lockup. Phone keeps the required passphrase sentences.
- Town `Lv 10 · Max` is game chrome.
- Pixels selected-day serif `Thu, Oct 29, 2026` holds the compact date role.
- Hub two filled Check in buttons belong to two open habits.
- Clinic filled `Clinic` chip is the selected room beside filled `Save`.
- Garage 390 `Record meter replacement` wraps onto two lines inside the button.
- Garage vehicle civil day `Monday, Dec 28` follows the vehicle home zone `UTC`.
- Plan a trip 1280 has no cut. Destination is focused; no date or stop is selected yet.

---

## Screen verdicts

| Screen | 1280 | 390 | Verdict |
|---|---|---|---|
| Hub | `strict-e-hub-1280.png` | `strict-e-hub-390.png` | **PASS** named visual checks |
| Finance Home | `strict-e-finance-1280.png` | `strict-e-finance-390.png` | **PASS** named visual checks |
| Travel trips | `strict-e-travel-1280.png` | `strict-e-travel-390.png` | **PASS** named visual checks |
| Plan a trip | `strict-e-plan-1280.png` | `strict-e-plan-390.png` | **FAIL** phone editing bar on Time off. Desktop holds. |
| Media Now | `strict-e-media-now-1280.png` | `strict-e-media-now-390.png` | **PASS** named visual checks |
| Media Library | `strict-e-media-library-1280.png` | `strict-e-media-library-390.png` | **FAIL** spine titles fracture. Last cards and cut hold. |
| Media detail | `strict-e-media-detail-1280.png` | `strict-e-media-detail-390.png` | **FAIL** Save below the fold. Order, cut, and phone Rating hold. |
| Town | `strict-e-town-1280.png` | `strict-e-town-390.png` | **FAIL** phone Buildings list hides later lots. Desktop buildings, shoreline, and missing unselected cut hold. |
| Clinic | `strict-e-clinic-1280.png` | `strict-e-clinic-390.png` | **PASS** named visual checks |
| Pixels Year | `strict-e-pixels-1280.png` | `strict-e-pixels-390.png` | **FAIL** 1280 last help line clip. Phone month and cut hold. Mint matrix holds. |
| Garage | `strict-e-garage-1280.png` | `strict-e-garage-390.png` | **FAIL** index cut on an unselected vehicle; shop 390 dock on Coming up. Last readings and duplicate upcoming work hold. |
| Settings | `strict-e-settings-1280.png` | `strict-e-settings-390.png` | **PASS** named visual checks |
| Login | `strict-e-login-1280.png` | `strict-e-login-390.png` | **PASS** named visual checks |

---

## What must not be marked done

Garage 390 Coming up, Media Library spine titles, Media detail Save, Pixels 1280 last help line, Garage index cut on an unselected vehicle, Plan a trip phone Time off, Town 390 later building lots, and any phone dock that covers the last useful row.
