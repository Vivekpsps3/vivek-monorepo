# Strict visual critique — 26 December 2026

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`, `DESIGN-SYSTEM.md`, `MOTION-SYSTEM.md`, and `MOBILE-SYSTEM.md`. Prior visual notes: `STRICT-VISUAL-2026-12-25.md`.

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live UI `:4210`. API `:8000`. Town fixture today `2026-10-29`. Vault was present, locked, and unlocked with the synthetic passphrase. Finance Home was judged only after net worth published. Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder, prefix `rereview-`. This review did not edit application files, commit, restart servers, or reset the fixture.

A screen fails if any of these is true: first-viewport task cannot be completed; last useful row or action clipped by dock or frame; cut missing or vermilion spent on decoration; shoreline unreadable; type roles collapsed; empty decorative fields instead of evidence; phone dock covering content; toast covering actions; invented geography, playback, maintenance, or sample life; token-swap only with no consuming-screen craft. Incomplete evidence is FAIL.

**Every inspected consuming screen fails at least one of those rules.**

---

## Verdict

**Fail. Do not mark the redesign, Hub, Finance Home, Garage, Town, Clinic, Pixels Year, Travel, Media Now, Settings, login, or public home done.**

Finance Home now publishes today’s balance sheet and `$0.00` net worth after unlock. Clinic now has a weight field. Hub has a phone shoreline drawing. Pixels phone now shows a December month grid. Those repairs do not close the contract. Hub still cannot check a habit: after unlock, Travel, Media, Town summary, and habits all return 200, and the first viewport stays on `Checking dates…` with skeleton rows. The Hub edition date is `Friday, December 25` while Town today is `2026-10-29`. The cut is still absent from Finance, Garage, Town, Clinic, Travel, Media, and Settings. Phone docks still cover Finance plot days, Town Clinic/Gym, Clinic’s last line, Pixels month days, Travel’s second trip, and Settings Connections. Most apps remain token-swapped shells.

Live figures used below are only what the screens published: net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, quote date none, no December posted activity, Garage `Synthetic wagon` last reading `12,453 mi`, Health `No weight yet.`, Town `4 of 6` habits, Travel no upcoming trip, Media nothing in progress. No figures were invented.

---

## Capture notes

- Login and public home were captured without session cookies.
- Unlock landed on `/finance/vault/unlock`, then Home. Desktop Home published `TODAY’S BALANCE SHEET` and `$0.00`. Phone Home was recaptured after the same wait; the first phone capture was still skeleton and was discarded as incomplete.
- Hub was recaptured after unlock and after waits of 20s, 45s, and 8s. Every settled Hub frame still shows `Checking dates…` and empty habit placeholders. `GET /travel/api/summary`, `/media/api/summary`, `/api/town/summary`, and `/api/town/habits` returned 200 in under 150ms during this review.
- Town `/api/town` `today` is `2026-10-29`. Hub h1 is `Friday, December 25`. Travel summary `today` is `2026-12-25`. Media calendar `today` is `2026-10-29`.
- Garage first paint already showed `Synthetic wagon` and `12,453 mi`.
- Travel trips typeset dates and `No destination saved.` That empty geography is honest.
- Media Now is empty: nothing in progress. That empty is honest. The page still fails craft, cut, type, and density.
- Price-check notice is below the fold on current Finance Home. Current login captures show no toast.

---

## Screen verdicts

| Screen | 1280 | 390 | Verdict |
|---|---|---|---|
| Hub | `rereview-hub-1280.png` | `rereview-hub-390.png` | **FAIL** |
| Finance Home | `rereview-finance-1280.png` | `rereview-finance-390.png` | **FAIL** |
| Garage | `rereview-garage-1280.png` | `rereview-garage-390.png` | **FAIL** |
| Town | `rereview-town-1280.png` | `rereview-town-390.png` | **FAIL** |
| Clinic | `rereview-clinic-1280.png` | `rereview-clinic-390.png` | **FAIL** |
| Pixels Year | `rereview-pixels-1280.png` | `rereview-pixels-390.png` | **FAIL** |
| Travel | `rereview-travel-1280.png` | `rereview-travel-390.png` | **FAIL** |
| Media Now | `rereview-media-1280.png` | `rereview-media-390.png` | **FAIL** |
| Settings | `rereview-settings-1280.png` | `rereview-settings-390.png` | **FAIL** |
| Login | `rereview-login-1280.png` | `rereview-login-390.png` | **FAIL** |
| Public home | `rereview-public-home-1280.png` | `rereview-public-home-390.png` | **FAIL** |

No consuming screen passed.

---

## Blocking defects, ranked

1. **Hub first viewport cannot complete the daily task.**  
   Files: `rereview-hub-1280.png`, `rereview-hub-390.png`.  
   Masterplan §3: in five seconds see the next departure and check off a habit. After unlock, Hub still paints `Checking dates…`, empty Next trip, empty Today’s habits, and empty In progress. No Check in. No next commitment. Sources already answered. The five-second task cannot be done.  
   The edition date is `Friday, December 25`. Town today is `2026-10-29`. The week ruler is 22–28 December. Yesterday’s `Open in Pixels` therefore points at the viewer clock, not Town today.  
   **Required fix:** Publish habits, next trip, and Up next on first paint after sources answer. Align the Hub edition with Town today on this fixture. Owner: Hub load and date.

2. **The cut is missing on almost every consuming view.**  
   Cut count is 0 on Finance, Garage, Town, Clinic, Travel, Media, Settings. Hub has one 10×11 cut under `25 Fri`. Pixels has a cut, but Selected day still says `Choose a day to see its records.` Login cut is a 10×11 ornament under the title, pointing at no field. Public home uses the double-V. Finance’s December tick is not `.soundings-cut`.  
   **Required fix:** One cut per view, pointing from the selected date, stop, ledger column, vehicle, building, station, work, or settings row. Login cut must point at the active field or come off. Owners: each app’s selected-state owner; `packages/ui/layout.css`.

3. **Phone dock covers last useful rows.**  
   `rereview-finance-390.png`: week plot days Dec 22–28 sit at y=759–844 under dock top 787. `rereview-town-390.png`: Clinic and Gym shear at the dock. `rereview-clinic-390.png`: `Shown in pounds. Stored in kilograms.` meets the dock; Explore room / Clinic records sit under it. `rereview-pixels-390.png`: December days 6–12 sit at y=739–791 on dock top 787; days 13+ clip. `rereview-travel-390.png`: second past trip clipped by the dock. `rereview-settings-390.png`: Connections heading sits on the dock; Flight schedules covered.  
   **Required fix:** Last useful row and action fully above `--phone-nav-h` plus safe area. Owners: Finance, Town, Clinic, Pixels, Travel, Settings, private layout.

4. **Last useful content clipped by the 1280×800 frame.**  
   `rereview-finance-1280.png`: month day targets extend to y=812. `rereview-town-1280.png`: Clinic and Gym at y=776–828. `rereview-travel-1280.png`: Oct 12–20 card at y=719–874. `rereview-public-home-1280.png`: first Work `Explore` at y=779–823.  
   **Required fix:** First viewport must not shear the last useful row. Owners: Finance, Town, Travel, public home.

5. **Type roles collapsed.**  
   Serif title appears on Hub date and public name. Finance `Home`, Garage, Town, Clinic, Pixels, Travel `Trips`, Media `Now`, Settings, and login `Sign in` are sans 26/32. Travel trip titles are sans, not serif. Media has no continuing-work title on screen. Finance quantity `$0.00` is 32/36 sans 600, which is the quantity role; the page heading is still the only voice on Home.  
   **Required fix:** One sans page heading per view; serif for dates, trip titles, journal, public byline. Owners: each page header consumer.

6. **Empty decorative fields and token-swap craft.**  
   Garage is a metadata card with no vehicle object, no Overview / Schedule / History on the phone shop, no cut. Travel cards are wide empty shells with typeset dates and no section. Media Now ends mid-page with no 160px cover, ruled next rows, or two-ink fallback. Settings index has current values and no Appearance preview of a table, field, and Town crop. Clinic right half is empty ground; the illustrated room is below the fold. Hub lower page is skeleton then a two-house Town teaser that does not share the shoreline drawing. Login is a form card in a large empty field.  
   **Required fix:** Craft on the consuming screens named in the masterplan. A restyle of buttons does not pass. Owners: Garage, Travel, Media, Settings, Health, Hub, auth.

7. **Pixels Year still misses the night matrix, selected-day evidence, and phone dock clearance.**  
   `rereview-pixels-1280.png`: full 2026 field is on screen. Palette is teal, not mint night. Selected day is empty. Find a date is `12/25/2026`, not Town today. `rereview-pixels-390.png`: year orientation and a seven-column December month are present. Month targets meet the dock. Cut sits below the first viewport at y=922.  
   **Required fix:** Mint night matrix. Select a day and show its records. Keep phone month targets fully above the dock. Cut on the selected day in the first viewport. Owner: `apps/web/src/app/pixels/`.

8. **Finance Home still fails the instrument desk after net worth publishes.**  
   Files: `rereview-finance-1280.png`, `rereview-finance-390.png`, `rereview-finance-unlock-ready-1280.png`.  
   Net worth `$0.00` and the equation are on screen. The month plot is sheared at 1280 and covered by the dock at 390. Nine sections wrap onto two phone rows. No `.soundings-cut` on the selected day. Home opens on December while Town today is 29 October.  
   **Required fix:** Keep the balance sheet. Clear the plot above the frame and the dock. One cut on the selected day. Phone sections must not wrap into a second tab row that steals the first task. Owner: Finance dashboard.

9. **Clinic capture is possible and still fails the room contract.**  
   `rereview-clinic-1280.png`, `rereview-clinic-390.png`. Weight value, date, unit, Save, and Cancel are present. Last observation is `No weight yet.` Date is `12/25/2026` / Friday, 25 December 2026, not Town today. Desktop right field is empty; the room is not in the first viewport. Phone dock covers the unit line and room actions. No cut. Sans `Clinic`.  
   **Required fix:** Keep the weight task. Put last observation with the fields. Let the room sit underneath without clipping. Clear the dock. Owner: `apps/web/src/app/town/health/`.

10. **Public home clips Work and spends vermilion on Signal House arms.**  
    `rereview-public-home-1280.png`: first Work `Explore` sheared. Signal House semaphore arms use `--sh-mark` `#a34221`. The drawing is a dispatch cutaway, not the Hub/Town shoreline elevation. Phone puts contact before a shallow Signal House; dispatch controls are reachable.  
    **Required fix:** First Work action whole in the first viewport, or fully below the fold with no shear. Vermilion stays on the specified launch and cut mark. Public Signal House, Hub, and Town share silhouettes. Owner: public home / Signal House.

11. **Login remains a completable form with a decorative cut.**  
    `rereview-login-1280.png`, `rereview-login-390.png`. Username, passphrase, Show, and Sign in are reachable. Reason copy is present. Cut points at nothing. Title is sans. Lower field is empty. Phone drops Account / Session / Recovery facts.  
    **Required fix:** 400px reading column as a composed lockup. Cut points at the active field or comes off. Owner: auth login.

12. **Town still clips buildings and lacks cut and shoreline kinship.**  
    Map and Today habits work. Desktop Clinic/Gym shear at the frame. Phone Clinic/Gym shear at the dock. No cut. No shoreline. Game chrome `Lv 10 · Max`. Town drawing does not share Hub silhouettes.  
    **Required fix:** Last buildings whole above the frame and the dock. One cut on the selected building. Shared shoreline language. Owner: Town.

---

## Per-screen findings

### Hub — desktop `rereview-hub-1280.png` · FAIL

Task: date, next commitment, check a habit. Date is present and is the viewer clock, not Town today. Habit check is impossible: Today’s habits is a skeleton. Next trip and Up next stay on `Checking dates…`. Shoreline 64px evening drawing is readable. Cut 10×11 under 25 Fri. Town teaser is two houses, not the shoreline elevation.

### Hub — phone `rereview-hub-390.png` · FAIL

Same stuck sources. Phone shoreline uses `shoreline-evening-phone.svg` with `object-fit: contain`. Window, arms, roofs, and launch can be read. That does not make the first task possible. Dock labelled. Habits never appear.

### Finance Home — desktop `rereview-finance-1280.png` · FAIL

Wait succeeded. `$0.00` net worth, equation, quote date none, Refresh prices, Where did the month go. Month day row shears at the frame. No cut. Page title sans `Home`. December, not Town October.

### Finance Home — phone `rereview-finance-390.png` · FAIL

Net worth `$0.00` is in the first viewport. Nine sections wrap. Week plot days Dec 22–28 meet the dock. No cut.

### Garage — desktop `rereview-garage-1280.png` · FAIL

Name, last reading `12,453 mi`, Update reading, three readings with Edit/Remove. No cut. No silhouette. Index omits last reading. Still a form card.

### Garage — phone `rereview-garage-390.png` · FAIL

Gauge first. Two reading rows and Edit/Remove sit above the dock. Third reading is below the fold. No Overview / Schedule / History. No cut. No vehicle object.

### Town — desktop `rereview-town-1280.png` · FAIL

Map and Today habits work. Clinic and Gym clipped at y=776–828. No cut. No shoreline.

### Town — phone `rereview-town-390.png` · FAIL

Today count, next habit, Check in above the fold. Map crop readable. Clinic and Gym clipped by the dock. No cut.

### Clinic — desktop `rereview-clinic-1280.png` · FAIL

Weight field, date, unit, Save visible. Room not in first viewport. Right field empty. No cut. Date is 25 December 2026.

### Clinic — phone `rereview-clinic-390.png` · FAIL

Weight task can start. Dock covers the unit line. Explore room / Clinic records under the dock. No cut.

### Pixels Year — desktop `rereview-pixels-1280.png` · FAIL

Year field fits. Selected day empty. Teal grid. Cut present. Find a date `12/25/2026`. Sans `Pixels`.

### Pixels Year — phone `rereview-pixels-390.png` · FAIL

Year orientation and December month grid present. Days 6–12 meet the dock. Cut below the first viewport. No selected-day records.

### Travel — desktop `rereview-travel-1280.png` · FAIL

No upcoming trips. Past cards typeset dates and `No destination saved.` Last card clipped. Titles sans. No cut. No section.

### Travel — phone `rereview-travel-390.png` · FAIL

Plan a trip visible. First past trip readable. Second trip clipped by the dock. Dates repeat. No cut.

### Media Now — desktop `rereview-media-1280.png` · FAIL

Empty in progress is honest. No continuing work, no 160px cover, no ruled next rows, no cut. Lower page empty. Sans `Now`.

### Media Now — phone `rereview-media-390.png` · FAIL

Same empty Now. Dock present. No craft. No cut.

### Settings — desktop `rereview-settings-1280.png` · FAIL

Indexed register with current values. Appearance is a value, not a preview. No cut. Lower page empty.

### Settings — phone `rereview-settings-390.png` · FAIL

Appearance row visible. Connections heading sits on the dock. Masthead reads `Apps`. No cut.

### Login — desktop `rereview-login-1280.png` · FAIL

Sign-in task can be completed. Cut is ornament. Title sans. Large empty lower field.

### Login — phone `rereview-login-390.png` · FAIL

Form stacks. Task completable. Cut ornament. Account facts drop off. Empty lower field.

### Public home — desktop `rereview-public-home-1280.png` · FAIL

Name, role, statement, contact, Signal House, first Work entry present. Double-V cut. Vermilion on semaphore arms. First Work `Explore` clipped. Signal House is not the Hub/Town elevation.

### Public home — phone `rereview-public-home-390.png` · FAIL

Contact before a shallow Signal House. Dispatch controls in the first viewport. Work below the fold. Cut present. Vermilion on arms.

---

## What must NOT be marked done

- The Soundings redesign as a whole.
- Hub desktop or phone. Shoreline craft does not pass a Hub that never publishes habits or Up next, and whose date is 25 December against Town today 29 October.
- Finance Home. Published `$0.00` does not pass a sheared plot, missing cut, or phone dock on the week days.
- Garage vehicle screen. Gauge-first is not the shop.
- Town desktop or phone. Map quality does not excuse clipped buildings or missing cut/shoreline kinship.
- Clinic / Health capture. A weight field does not pass a missing room, missing cut, or phone dock on the last line.
- Pixels Year, especially phone. A December month grid does not pass dock collision, mint matrix, or selected-day evidence.
- Travel trips. Honest empty destinations do not pass clipped cards or missing section craft.
- Media Now. Four destinations are not a collection with a memory.
- Settings index. Values without Appearance preview fail the masterplan.
- Login and public home. Completable forms and a Signal House diagram do not pass clipped Work, decorative cut, or vermilion arms.
- Any claim that prior critique defects are closed because a token landed or a field appeared.

A token swap passes no journey.
