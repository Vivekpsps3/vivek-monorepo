# Strict visual critique — 28 December 2026 (f)

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`. Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Finance and Travel civil day follow the real browser date (`2026-12-27`, America/New_York). Vault unlocked with the synthetic passphrase. This review did not edit application files, commit, restart servers, or reset the fixture.

Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder, prefix `strict-f-`. Sidecar `.json` files, `strict-f-measure.json`, `strict-f-recheck-live.json`, and `strict-f-capture-notes.json` hold live boxes. Cursor IDE browser cannot set the HttpOnly `finance_session` cookie. Measurement used Playwright with the named cookies.

A finding is a **confirmed defect** only when the live screen breaks a MASTERPLAN rule. Taste is not a defect. Incomplete evidence is a fail. Rejected without exception: clipped last rows, missing page headings, two filled verbs, cuts that do not point at a selection, phone dock covering last useful rows, fractured words.

**Prior `-e` phone and desktop Fail rows that this pass rechecked now hold on the named screens. Media detail still hides Save. Plan a trip 1280 clips Select weekdays. Hub and Town at 200% text still clip last rows, fracture a habit name, or let the phone dock cover the first habit.**

---

## Verdict

**Fail. Do not mark Media detail Save, Plan a trip 1280 last Time off actions, Hub 1280/390 at 200% text, or Town 1280 at 200% text done.**

Live figures used below are only what the screens published: Finance net worth `$4,200.00`, holdings `$0.00`, other assets `$4,200.00`, debts `$0.00`, quote date none, balances `Dec 25`; Garage `2 vehicles`, `Strict F wagon` last reading `42,180 mi` on `Saturday, Dec 12`; Health `No weight yet.`; Town `4 of 6` habits; Travel no upcoming trip and `Show all 21 past trips`; Media library `180` saved items and nothing in progress; Pixels `Active days 308`, `Longest run 302`, `Trip days 33`. No figures were invented.

`/api/auth/me` with the named cookies returned 200. The fixture was not reset. `/api/vault/status` reported `exists: true` at capture. Unlock used `#vault-passphrase` then `button[type=submit]`.

Garage `/garage` first painted `No vehicles yet` before decrypt finished. Later live Garage settled on `2 vehicles`: `Strict F wagon` and `Strict F hatch`. The settled index and shop are the figures used below. Shop is `/garage?v=gar_RU0WdWgaCBDZ49VT1JPaIw` after choosing `Strict F wagon`.

---

## Capture notes

- Town `/api/town/summary` `today` is `2026-10-29`. Travel summary `today` is `2026-12-27`. Media library count is 180; `in_progress` is 0.
- Hub settled `h1` is `Thursday, October 29` at 40/44 serif desktop and 30/34 phone. Week ruler is 26 Mon–1 Sun. Yesterday’s `Open in Pixels` is present.
- Finance Home published net worth in 12 ms after unlock. Home opens on `Dec 27` / `December`, matching the browser civil day. Balance sheet line reads `Balances Dec 25 · Quote date: none`.
- Phone dock top is y=787 on 390×844. Dock labels are Hub, Apps, Add, Find, Sections. Plan a trip phone uses the editing bar `Cancel` / `Save draft` / `Save trip` at top 771. At 200% text the phone dock top is y=755 and height 89.
- Login was captured without session cookies.
- Media detail is `/media/item/180` (`Synthetic book 179`).
- 200% text used `document.documentElement.style.fontSize = "200%"`.

---

## Previous `-e` Fail rows

### D10. Garage 390 dock shears Coming up
**Held.**  
`strict-f-garage-vehicle-390.png`, `strict-f-garage-vehicle-390-bottom.png`, `strict-f-garage-vehicle-390.json`. `Coming up` heading top 694 bottom 722. `Tire rotation` due line top 746 bottom 786, dock top 787. The due line `due Sunday, Feb 28, 2027, at 42,000 mi, 180 mi past your target, 62 days remaining.` is whole. `Cabin filter` starts at 787 and is not painted.

### D12. Media Library cover titles fracture
**Held.**  
`strict-f-media-library-1280.png`, `strict-f-media-library-390.png`, `strict-f-media-library-1280.json`. Absent artwork uses a cloth-spine fallback. `.art-title` for `Synthetic book 179` is 1×1, `font-size: 0px`, `overflow: hidden`. The spine paints no title fragments. List titles `Synthetic book 179` and following stay whole.

### N5. Media detail hides Save
**Still confirmed.**  
`strict-f-media-detail-1280.png`, `strict-f-measure.json`. MASTERPLAN §7: Keep Save visible. Live `Save changes` top 1189 bottom 1233, below the 800 px frame. `Clear rating` top 688 bottom 732 holds. Tags label top 772 bottom 792.  
Selector: Media detail `Save changes`.

### N11. Pixels 1280 clips How activity colors work
**Held.**  
`strict-f-pixels-1280.png`, `strict-f-pixels-1280-recheck.json`. Last painted help is `Days across, months down. Use arrow keys to move, then Enter or Space to select.` top 755 bottom 776. `How activity colors work` top 925 bottom 969 sits below the 800 px frame and is not painted. Selected day `Thursday, Oct 29, 2026, level 2` top 695 bottom 739 is whole. Cut 10×11 at top 739 on that cell.

### N12. Garage index cut sits on an unselected vehicle
**Held.**  
`strict-f-garage-1280.png`, `strict-f-garage-390.png`, `strict-f-garage-1280.json`. Page copy is `Choose a vehicle.` Cut count 0 on both viewports. The misplaced index cut is gone. Shop cut sits under the selected name `Strict F wagon` (1280 top 229; 390 top 195).

### N13. Plan a trip 390 editing bar covers Time off
**Held.**  
`strict-f-plan-390.png`, `strict-f-plan-390.json`. Editing bar top 771. `Time off` top 677 bottom 701. `Count selected dates as PTO` top 707 bottom 751. Both are painted and whole. Helper `Weekdays start as Full…` top 779 bottom 842 is not painted; `elementFromPoint` hits `Save draft`. Destination and dates remain ready to type.

### N14. Town 390 Buildings list hides later lots
**Held for the named dock shear.**  
`strict-f-town-390.png`, `strict-f-town-390-bottom.png`, `strict-f-recheck-live.json`. Painted Buildings stop at `Library` and `Theater` top 713 bottom 757. The Buildings scroller is overflow auto, clientH 140, bottom 757. `Discoveries` summary top 803 bottom 847 sits below dock top 787 and is not painted. Theater is the last whole building row.

---

## Apps `-e` repairs

### Town 390 Discoveries / Theater
**Held.**  
Same evidence as N14. Theater last whole. Discoveries fully below the dock.

### Media Library 390 next row
**Held.**  
`strict-f-media-library-390.png`, `strict-f-library-bottom-390.png`, `strict-f-recheck-live.json`. Card `Synthetic book 177` top 676 bottom 787. Dock top 787. Next card `Synthetic book 176` top 791 bottom 901 sits fully below the dock.

### Media spine titles
**Held.**  
Same evidence as D12. Cover titles are hidden. List titles stay whole.

### Media detail Progress focus owns Cancel / Save
**Held.**  
`strict-f-media-detail-progress-focus-390.png`. Progress is focused. Editing dock reads `Cancel` / `Save changes`.

### Clinic 390 Weight
**Held.**  
`strict-f-clinic-weight-390.png`, `strict-f-recheck-live.json`. Dialog Weight field `#health-weight` top 573 bottom 623. `Save` top 667 bottom 711. Dock top 787. Weight and Save are whole.

### Pixels 1280 selected day
**Held.**  
Same evidence as N11. Oct 29 is fully in the year field. Days through 29 are whole.

### Hub / Town 200%
**Town 390 held. Hub 1280, Hub 390, and Town 1280 fail.** See N15–N17.

---

## New confirmed defects

### N15. Plan a trip 1280 clips Select weekdays
**Severity:** high. **Confirmed defect.**  
`strict-f-plan-1280.png`, `strict-f-plan-1280-bottom.png`, `strict-f-measure.json`. Helper `Weekdays start as Full…` top 742 bottom 784 is whole. `Select weekdays` and `Clear PTO` top 796 bottom 840 on an 800 px frame. MASTERPLAN acceptance: reject clipped last rows.  
Selector: Plan a trip Time off actions.

### N16. Hub 1280 at 200% text clips Synthetic habit 3
**Severity:** high. **Confirmed defect.**  
`strict-f-hub-1280-text200.png`, `strict-f-recheck-live.json`. `Synthetic habit 3 Undo` top 763 bottom 812. `Undo` top 766 bottom 810. Frame 800. MASTERPLAN acceptance: review 200% text; reject clipped last rows.  
Selector: Hub Today’s habits.

### N17. Hub 390 at 200% text hides the first open habit
**Severity:** high. **Confirmed defect.**  
`strict-f-hub-390-text200.png`, `strict-f-recheck-live.json`. Dock top 755. `Today’s habits` top 647 bottom 761. `Synthetic habit 1 Check in` top 761 bottom 858 is not painted. MASTERPLAN §3: on phone put the first open habit above the fold. MASTERPLAN: phone dock must not cover last useful rows. Week labels `26 Mon` through `1 Sun` stay whole.  
Selector: Hub 390 Today’s habits.

### N18. Town 1280 at 200% text fractures Synthetic habit 1
**Severity:** high. **Confirmed defect.**  
`strict-f-town-1280-text200.png`, `strict-f-recheck-live.json`. Today column paints `Syntheti` / `habit 1`. The name box is 111 px wide, `scrollW` 127, `overflow: hidden`. Buildings last painted names `Library` and `Theater` are cut by the 800 px frame. MASTERPLAN acceptance: reject fractured words and clipped last rows. Town 390 at 200% keeps `Residential`, `Civic`, `Harbor`, `Culture`, `Wellness`, and `Garden` whole.  
Selector: Town Today habit name.

---

## Rows that held

| Check | Live evidence |
|---|---|
| Page headings visible | Every requested screen has a visible `h1`. |
| Hub 1280 daily edition | Date `Thursday, October 29`, 64 px shoreline, cut on `29 Thu`, habits with Check in / Undo, `Open in Pixels`. |
| Hub 390 first task | Habits and Check in sit above the fold. Cut on `29 Thu`. `Plan a trip` top 693 bottom 737. `Nothing scheduled through Saturday` top 753 bottom 785, dock 787. |
| Finance Home 1280 / 390 | Balance sheet, `$4,200.00`, equation, quote date none, Refresh prices, December plot, cut on selected day 27. Last Home rows `Food` top 732 bottom 776 and `Spending rose $18.40 vs Nov 1–27` top 778 bottom 796. Phone last useful rows clear the dock. |
| Finance / Travel civil day | December 27 matches the browser date named for those apps. |
| Travel 1280 / 390 | Heading `Trips`. One filled `Plan a trip`. Cut on selected `Synthetic journey 0`. `Show all 21 past trips` top 580 bottom 624 at 1280 and top 623 bottom 667 at 390. |
| Plan a trip 390 | Heading `Plan a trip`. Destination and dates ready to type. Time off and PTO checkbox clear the editing bar. |
| Clinic 1280 / 390 | `h1` Clinic 26/32. Add weight, native date `10/29/2026`, resolved `Thursday, 29 October 2026`, Save. Cut on the resolved day. Phone Explore room / Clinic records top 738 bottom 782, dock 787. |
| Pixels 1280 matrix and cut | Mint cells `rgb(78, 201, 164)`. Cut on the selected year cell. Painted selected-day list whole. |
| Pixels 390 Year | Year orientation, seven-column October, selected 29, cut on 29. |
| Town 1280 buildings | Music bar and Arcade top 561 bottom 606. Shoreline 856×64. No cut with no selected building. |
| Town 390 buildings | Theater last whole. Discoveries below the dock. Today count and next Check in sit above the fold. |
| Garage index and shop | Two-vehicle index, no cut, `Choose a vehicle.` One filled `Update reading` on the shop. Last readings whole at 1280. Coming up due line clears the phone dock. |
| Settings 390 dock | Notes row top 725 bottom 773, dock 787. Masthead reads Settings. |
| Media Now empty | Honest empty. Heading Now. No cut on the empty section. Dock clear. |
| Media Library last cards | 1280 `Synthetic book 177` top 689 bottom 800. 390 `Synthetic book 177` clears the dock. Cut on `All items`. |
| Media detail order | Note beside artwork, then progress, then rating. Cut present. Clear rating whole. Phone first view ends on Unit / Pages. |
| Login 1280 / 390 | Username, passphrase, Show, Sign in reachable. `Sign in` top 497 bottom 541 at 1280. No misplaced cut. |
| Town 390 at 200% | District labels whole. Garden top 707 bottom 751. |

---

## Taste, not scored as defects

- Finance phone sections wrap onto two rows. All nine labels are whole.
- Finance balance sheet line `Balances Dec 25` sits beside a December 27 plot. The civil day on the plot matches the browser date.
- Media Now lower page is empty ground. The empty sources are honest.
- Travel cards typeset dates and `No destination saved.` Coordinates are absent.
- Settings Appearance preview lives on the Appearance page, not on the index. The index shows current values.
- Login 1280 uses a single-column lockup. Phone keeps the required passphrase sentences.
- Town `Lv 10 · Max` is game chrome.
- Pixels selected-day serif `Thu, Oct 29, 2026` holds the compact date role.
- Hub two filled Check in buttons belong to two open habits.
- Clinic filled `Clinic` chip is the selected room beside filled `Save`.
- Garage 390 `Record meter replacement` wraps onto two lines inside the button.
- Garage vehicle civil day `Saturday, Dec 12` follows the vehicle home zone `UTC`.
- Plan a trip 1280 has no cut. Destination is focused; no date or stop is selected yet.
- Media Library 390 `All items` wraps onto two lines inside the filter chip.
- Hub and Town phone docks wrap onto two rows at 200% text. Labels stay whole.
- Town 1280 at 200% wraps `Synthetic habit 0` onto two whole words.

---

## Screen verdicts

| Screen | 1280 | 390 | Verdict |
|---|---|---|---|
| Hub | `strict-f-hub-1280.png` | `strict-f-hub-390.png` | **PASS** named visual checks at default text. **FAIL** at 200% (`strict-f-hub-1280-text200.png`, `strict-f-hub-390-text200.png`). |
| Finance Home | `strict-f-finance-1280.png` | `strict-f-finance-390.png` | **PASS** named visual checks |
| Travel trips | `strict-f-travel-1280.png` | `strict-f-travel-390.png` | **PASS** named visual checks |
| Plan a trip | `strict-f-plan-1280.png` | `strict-f-plan-390.png` | **FAIL** desktop last Time off actions clip. Phone Time off holds. |
| Media Now | `strict-f-media-now-1280.png` | `strict-f-media-now-390.png` | **PASS** named visual checks |
| Media Library | `strict-f-media-library-1280.png` | `strict-f-media-library-390.png` | **PASS** named visual checks. Spine titles hidden. Last cards and cut hold. |
| Media detail | `strict-f-media-detail-1280.png` | `strict-f-media-detail-390.png` | **FAIL** Save below the fold. Order, cut, phone Rating, and Progress editing dock hold. |
| Town | `strict-f-town-1280.png` | `strict-f-town-390.png` | **PASS** named visual checks at default text. **FAIL** at 1280 / 200% (`strict-f-town-1280-text200.png`). Town 390 / 200% holds. |
| Clinic | `strict-f-clinic-1280.png` | `strict-f-clinic-390.png` | **PASS** named visual checks. Weight dialog `strict-f-clinic-weight-390.png` holds. |
| Pixels Year | `strict-f-pixels-1280.png` | `strict-f-pixels-390.png` | **PASS** named visual checks. Selected Oct 29 and last painted help hold. Mint matrix holds. |
| Garage | `strict-f-garage-1280.png` | `strict-f-garage-390.png` | **PASS** named visual checks. Index cut gone. Shop Coming up clears the phone dock (`strict-f-garage-vehicle-390.png`). |
| Settings | `strict-f-settings-1280.png` | `strict-f-settings-390.png` | **PASS** named visual checks |
| Login | `strict-f-login-1280.png` | `strict-f-login-390.png` | **PASS** named visual checks |

---

## What must not be marked done

Media detail Save, Plan a trip 1280 Select weekdays / Clear PTO, Hub 1280 at 200% last habit row, Hub 390 at 200% first open habit, Town 1280 at 200% fractured `Synthetic habit 1` and clipped Buildings names, and any phone dock that covers the last useful row.
