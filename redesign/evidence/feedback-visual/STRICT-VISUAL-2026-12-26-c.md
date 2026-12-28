# Strict visual critique — 26 December 2026 (c)

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`. Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Finance and Travel civil day follow the real browser date (`2026-12-25`). Vault unlocked with the synthetic passphrase. This review did not edit application files, commit, restart servers, or reset the fixture.

Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder, prefix `strict-c-`. Sidecar `.json` files and `strict-c-measure.json` / `strict-c-measure2.json` hold live boxes. Cursor IDE browser cannot set the HttpOnly `finance_session` cookie. Measurement used Playwright with the named cookies.

A finding is a **confirmed defect** only when the live screen breaks a MASTERPLAN rule. Taste is not a defect. Rejected without exception: clipped last rows, missing page headings, two filled verbs, cuts that do not point at a selection, phone dock covering last useful rows.

**Several consuming screens still clip last rows, spend the cut on a non-selection, or miss the cut. Page headings are present. Finance Home, Clinic capture, Pixels phone Year, Settings phone dock, and login hold the named reject checks.**

---

## Verdict

**Fail. Do not mark Hub phone, Travel 1280, Town, Pixels 1280 Year, Garage, Media Library/detail craft, or Settings cut done.**

Live figures used below are only what the screens published: Finance net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, quote date none; Garage `Synthetic wagon` last reading `12,453 mi` on `Friday, Dec 25`; Health `No weight yet.`; Town `4 of 6` habits; Travel no upcoming trip; Media library `180` saved items and nothing in progress. No figures were invented.

`/api/auth/me` with the named cookies returned 200. The fixture was not reset.

---

## Capture notes

- Town `/api/town/summary` `today` is `2026-10-29`. Travel summary `today` is `2026-12-25`. Media library count is 180; `in_progress` is 0.
- Hub settled `h1` is `Thursday, October 29` at 40/44 serif desktop and 30/34 phone. Week ruler is 26 Mon–1 Sun. Yesterday’s `Open in Pixels` is present.
- Finance Home published net worth in 16 ms after unlock. Home opens on `Dec 25` / `December`, matching the browser civil day.
- Phone dock top is y=787 on 390×844. Dock labels are Hub, Apps, Add, Find, Sections.
- Login was captured without session cookies. Unlock used `#vault-passphrase` then `button[type=submit]`.
- Media detail is `/media/item/180` (`Synthetic book 179`).

---

## Confirmed defects

### D1. Hub 390 dock shears Plan a trip
**Severity:** high. **Confirmed defect.**  
`strict-c-hub-390.png`. Live `Plan a trip` top 783 bottom 827, dock top 787. MASTERPLAN acceptance: reject clipped last rows; phone dock must not cover last useful rows.  
Selector: Hub Up next `Plan a trip`.

### D2. Travel 1280 clips Show all 21 past trips
**Severity:** high. **Confirmed defect.**  
`strict-c-travel-1280.png`. Last past card `Nov 5 – 10, 2026` is whole at y=670–772. `Show all 21 past trips` top 772 bottom 816 on an 800 px frame.  
Selector: Travel past-list overflow button.  
Travel 390 holds: two past cards, `Show all 21 past trips` y=648–692, dock 787.

### D3. Travel has no cut
**Severity:** medium. **Confirmed defect.**  
Live Travel 1280 and 390: `.soundings-cut` count 0. No trip is selected. MASTERPLAN: use the cut once per view to point from a selected date, stop, or ledger column toward its detail. A missing cut on Trips leaves the view without that pointer.  
Selector: `.soundings-cut` on `/travel`.  
Page heading `Trips` is visible at 26/32. Trip titles are Source Serif 4. Those heading checks hold. Title size 19/550 is below the 40/44 or compact 30/34 date-or-title role; scored here as the same Travel type miss.

### D4. Town cut sits on Buildings, not a selected building
**Severity:** medium. **Confirmed defect.**  
`strict-c-town-1280.png`, `strict-c-town-390.png`. Cut 10×11 parent text `Buildings`. No building is selected. MASTERPLAN: the cut points from a selected date, stop, or ledger column; Town keeps direct selection. A cut on the Buildings summary does not point at a selection.  
Selector: Town `.soundings-cut`.

### D5. Town 1280 clips Music bar and Arcade
**Severity:** high. **Confirmed defect.**  
Live Town 1280: `Music bar Artists` and `Arcade Games` top 787 bottom 832 on an 800 px frame. Library and Theater above them are whole.  
Selector: Town Buildings list.

### D6. Town drawing does not share Hub shoreline silhouettes
**Severity:** medium. **Confirmed defect.**  
Hub 1280 shoreline is the 64 px coastal elevation (window, sawtooth roofs, paired arms, launch). Town 1280 map is an 856×300 isometric night district. Town 390 crop is 366×176 and readable as a place. MASTERPLAN: public Signal House, Hub, and Town share these silhouettes.  
Selector: Town exterior SVG; Hub `.shoreline`.

### D7. Pixels 1280 clips the last selected-day action
**Severity:** high. **Confirmed defect.**  
`strict-c-pixels-1280.png`. Selected day `Thu, Oct 29, 2026`. Last fact `Town check-in · Synthetic habit 2` top 718 bottom 852. `Open Town check-in` top 795 bottom 839. Legend `Less More` top 793 bottom 814. Frame 800.  
Selector: Pixels selected-day column.  
Cut sits on the selected year cell (`.l2.pixel.selected`). That cut placement holds.

### D8. Pixels Year is not the mint night matrix
**Severity:** medium. **Confirmed defect.**  
MASTERPLAN §9: keep the mint night matrix. Live year cells compute `rgb(47, 128, 122)`. Token `--pixel-2` is `#2f807a`. That fill is teal.  
Selector: `.l2.pixel`, `--pixel-*` in `packages/ui/tokens.css`.

### D9. Garage 1280 clips the last reading row
**Severity:** high. **Confirmed defect.**  
`strict-c-garage-1280.png`. Reading `12,452 mi` is whole at y=727–788. Reading `12,450 mi Friday, Dec 25 Edit Remove` top 788 bottom 849.  
Selector: Garage Readings list.

### D10. Garage 390 dock shears Coming up
**Severity:** high. **Confirmed defect.**  
`strict-c-garage-390.png`. `Coming up` heading y=729–757. First `Tire rotation` row top 776 bottom 849, dock top 787. The due line is covered.  
Selector: Garage Coming up list.

### D11. Garage repeats Tire rotation
**Severity:** medium. **Confirmed defect.**  
Live Garage body lists `Tire rotation: due 2027-02-28, at 42,000 mi, 29,547 mi remaining, 65 days remaining.` under Coming up and again under Schedule, then two archived Tire rotation restore rows. MASTERPLAN §5: a readable shop; show both thresholds. Duplicate identical upcoming rows fail that shop.  
Selector: Garage Coming up / Schedule.  
Cut sits under the selected vehicle name `Synthetic wagon`. One filled verb `Update reading`. Overview / Schedule / History are present. Those checks hold.

### D12. Media Library cover titles fracture
**Severity:** medium. **Confirmed defect.**  
`strict-c-media-library-1280.png`, `strict-c-media-library-390.png`. Absent artwork uses a cloth-spine fallback. The spine typesets `Synthetic book 179` as broken fragments (`Synthe` / `tic` / `book`). MASTERPLAN acceptance: reject fractured words. Books keep cloth spines; the title on the spine must remain readable.  
Selector: Library cover fallback.  
Library 390 last whole row `Synthetic book 177` title y=714–758, dock 787. Dock clearance of that last whole row holds. Book 176 starts at y=799 under the dock.

### D13. Media detail field order and missing cut
**Severity:** medium. **Confirmed defect.**  
`strict-c-media-detail-1280.png`, `strict-c-media-detail-390.png`. MASTERPLAN §7: put the owner’s note beside artwork, then progress, half-point rating, tags and history. Live detail leads with `Save changes`, then Rating, then Progress, then Note. Cut count 0. Title `Synthetic book 179` is serif 40/44 desktop and 30/34 phone. Save is visible.  
Selector: Media detail form; `.soundings-cut`.

### D14. Media Now and Library have no cut
**Severity:** medium. **Confirmed defect.**  
Live Now and Library: cut count 0. Now is honestly empty (`Nothing in progress.`). Library has no selected work on the index. MASTERPLAN still requires the cut once per view, pointing at a selection. Empty Now cannot show a 160 px continuing cover; that empty is not scored as invented content. The missing cut is scored.  
Selector: `.soundings-cut` on `/media` and `/media/library`.

### D15. Settings has no cut
**Severity:** medium. **Confirmed defect.**  
`strict-c-settings-1280.png`, `strict-c-settings-390.png`. Indexed register with current values. Cut count 0. No register row is selected. MASTERPLAN: use the cut once per view.  
Selector: `.soundings-cut` on `/settings`.  
Settings 390 last row `Notes Not connected` y=725–773, dock 787. Dock clearance holds. Page heading `Settings` holds.

### D16. Login cut sits on the form card, not a field selection
**Severity:** low. **Confirmed defect.**  
`strict-c-login-1280.png`, `strict-c-login-390.png`. Cut 10×11 at the top of the sign-in card, above Username (cut bottom 108, Username top 148 desktop). MASTERPLAN: the cut points from a selected date, stop, or ledger column. The first field is not a selection. Sign-in remains completable. One filled verb `Sign in`. Heading `Sign in` 26/32. Required copy states the account, why the passphrase is needed, and that nobody can reset it.  
Selector: login `.soundings-cut`.

---

## Rows that held

| Check | Live evidence |
|---|---|
| Page headings visible | Every requested screen has a visible `h1`. Travel `Trips` is no longer concealed. |
| Hub 1280 daily edition | Date `Thursday, October 29`, 64 px shoreline, cut on `29 Thu`, habits with Check in / Undo, `Open in Pixels`. |
| Hub 390 first task | Habits and Check in sit above the fold. Cut on `29 Thu`. Shoreline 358×64. |
| Finance Home 1280 / 390 | Balance sheet, `$0.00` at 32 px desktop / 26 px phone, equation, quote date none, Refresh prices, December plot, cut on selected day 25. Phone Calendar is fully labelled. Last Home action clears the frame and the dock. |
| Finance / Travel civil day | December 25 matches the browser date named for those apps. |
| Travel 390 dock | Two past cards and Show all sit above the dock. |
| Clinic 1280 / 390 | `h1` Clinic 26/32. Add weight, native date `10/29/2026`, resolved `Thursday, 29 October 2026`, Save. Cut on the resolved day. Desktop room is in the first viewport. Phone Explore room / Clinic records y=738–782, dock 787. |
| Pixels 390 Year | Year orientation 355×139, October seven-column month, selected 29, cut on 29, month targets above the dock. |
| Town 390 dock | Music bar and Arcade y=735–779, dock 787. Today count and next Check in above the fold. Map crop 366×176. |
| Garage verbs and tabs | One filled `Update reading`. Add vehicle outlined. Phone stacks vehicle, gauge, Overview / Schedule / History. |
| Settings 390 dock | Notes row clears the dock. Masthead reads Settings. |
| Media Now empty | Honest empty. Heading Now. Dock clear. |
| Login task | Username, passphrase, Show, Sign in reachable at both viewports. |
| One filled verb on decision screens | Finance Home has no filled verb. Travel fills only Plan a trip. Clinic fills Save; the filled Clinic chip is the selected room. Garage fills only Update reading. Media detail fills only Save changes. Hub Check in buttons are separate habit decisions. |

---

## Taste, not scored as defects

- Finance phone sections wrap onto two rows. All nine labels are whole.
- Media Now lower page is empty ground. The empty sources are honest.
- Travel cards typeset dates and `No destination saved.` Coordinates are absent; invented geography is not present.
- Settings Appearance preview lives on the Appearance page, not on the index. The index shows current values.
- Login 1280 uses a two-column lockup. Phone keeps the required passphrase sentences and drops the Account / Session / Recovery column.
- Town `Lv 10 · Max` is game chrome.
- Pixels selected-day serif `Thu, Oct 29, 2026` at 30/34 holds the compact date role.
- Hub two filled Check in buttons belong to two open habits.

---

## Screen verdicts

| Screen | 1280 | 390 | Verdict |
|---|---|---|---|
| Hub | `strict-c-hub-1280.png` | `strict-c-hub-390.png` | **FAIL** phone dock on Plan a trip. Desktop holds. |
| Finance Home | `strict-c-finance-1280.png` | `strict-c-finance-390.png` | **PASS** named visual checks |
| Travel trips | `strict-c-travel-1280.png` | `strict-c-travel-390.png` | **FAIL** 1280 clip; missing cut both viewports |
| Media Now | `strict-c-media-now-1280.png` | `strict-c-media-now-390.png` | **FAIL** missing cut |
| Media Library | `strict-c-media-library-1280.png` | `strict-c-media-library-390.png` | **FAIL** fractured spine titles; missing cut |
| Media detail | `strict-c-media-detail-1280.png` | `strict-c-media-detail-390.png` | **FAIL** field order; missing cut |
| Town | `strict-c-town-1280.png` | `strict-c-town-390.png` | **FAIL** cut on Buildings; 1280 clip; shoreline kinship |
| Clinic | `strict-c-clinic-1280.png` | `strict-c-clinic-390.png` | **PASS** named visual checks |
| Pixels Year | `strict-c-pixels-1280.png` | `strict-c-pixels-390.png` | **FAIL** 1280 clip; teal matrix. Phone Year holds. |
| Garage | `strict-c-garage-1280.png` | `strict-c-garage-390.png` | **FAIL** clipped readings / Coming up; duplicate Tire rotation |
| Settings | `strict-c-settings-1280.png` | `strict-c-settings-390.png` | **FAIL** missing cut. Dock and headings hold. |
| Login | `strict-c-login-1280.png` | `strict-c-login-390.png` | **FAIL** cut does not point at a selection. Task holds. |

---

## What must not be marked done

Hub phone first viewport, Travel 1280 last action, Town cut and 1280 buildings, Pixels 1280 selected-day column, Garage last rows and duplicate upcoming work, Media Library spine titles, Media detail field order, and any view whose cut is missing or parked on a heading instead of a selection.
