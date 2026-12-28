# Strict visual critique — 25 December 2026

Independent review of the live Soundings redesign. Judged against `redesign/MASTERPLAN.md`, `DESIGN-SYSTEM.md`, `MOTION-SYSTEM.md`, and `MOBILE-SYSTEM.md`. Prior notes: `CRITIQUE-2026-12-25.md`, `critique-coord-2026-12-25.md`.

Worktree `/home/vivek/Deployments/vivek-visual-redesign` on `feat/visual-redesign`. Live UI `:4210`. Town fixture today `2026-10-29`. Vault unlocked with the synthetic passphrase. Captures are first-viewport PNGs at 1280×800 and 390×844 in this folder. Sidecar `.json` files hold measurements. This review did not edit application files, commit, restart servers, or reset the fixture.

A screen fails if any of these is true: first-viewport task cannot be completed; last useful row or action clipped by dock or frame; cut missing or vermilion spent on decoration; shoreline unreadable; type roles collapsed; empty decorative fields instead of evidence; phone dock covering content; toast covering actions; invented geography, playback, maintenance, or sample life; token-swap only with no consuming-screen craft.

**Every inspected consuming screen fails at least one of those rules.**

---

## Verdict

**Fail. Do not mark the redesign, Hub, Finance Home, Garage, Town, Clinic, Pixels Year, Travel trips, Media Now, Settings, login, or public home done.**

The cream ground, Source Sans 3 / Source Serif 4 pairing, Hub serif date, 64px desktop shoreline, Hub cut on today, phone dock labels, Garage gauge-first vehicle, Town map, and public Signal House are visible. That is not the contract. The cut is absent from Finance, Garage, Town, Clinic, Pixels, Travel, Media, and Settings. Vermilion is spent on Hub signal-arm flags. Phone Hub crushes the shoreline into an unreadable stripe. Finance Home, after unlock, never publishes net worth: starter state replaces the balance sheet with First steps, and the wait for a net-worth figure never succeeds because the figure is not on the page. Clinic still has no weight value on the landing. Phone docks clip Town Clinic/Gym, Garage readings, Travel’s second trip, Settings Connections, and Pixels Year’s last instruction line. Most apps remain token-swapped shells with empty fields.

Finance Home was judged only after waiting for a published net-worth figure. On the current unlocked starter vault that figure never appeared. `finance-1280.png` and `finance-390.png` are the Home screens as rendered. Hub used Town `today` (`Thursday, October 29`). Garage vehicle and reading form were captured after unlock.

---

## Capture notes

- Unlock landed on `/finance/vault/unlock`, then Home. Current Home is starter state: `First steps` `0 of 4 done`. No `$` net-worth figure is in the Home text.
- Hub date is Town today. Empty Up next is honest for this fixture: no Travel or Media events in 14 days. That empty is not invented life. It still leaves the five-second Hub task without a next commitment.
- Garage `/garage` first painted `No odometer reading yet` (`garage-1280.png`). Later vehicle frames show `Synthetic wagon` and a last reading (`12,450 mi` on desktop, `12,453 mi` on phone). Judge the vehicle and reading frames, and do not treat the empty first paint as the finished vehicle screen.
- Travel trips have `No destination saved.` Typeset dates without invented geography is correct. Route prints are absent because coordinates are absent.
- Media Now is empty: nothing in progress. That empty is honest. The page still fails craft, cut, type, and density.
- Login and public home were captured without session cookies.

---

## Blocking defects, ranked

1. **Finance Home hides the balance sheet.**  
   Files: `finance-1280.png`, `finance-390.png`, `finance-unlock-ready-1280.png`.  
   Masterplan §4: put today’s balance sheet across the first 144px; set net worth beside the exact equation. Current starter branch in `apps/finance/frontend/src/app/dashboard/dashboard.component.html` renders First steps and skips the overview. First viewport cannot read net worth, missing valuations, quote date, or where the month went. Price-check banner leads. Phone Finance still wraps nine sections onto two rows.  
   **Required fix:** Keep First steps available. Do not replace the balance sheet. Show zero net worth, the equation, and the month desk on first use. Owner: Finance dashboard (`dashboard.component.html` / `.ts` / `.css`).

2. **The cut is missing on almost every consuming view, and vermilion is spent on Hub signal arms.**  
   Cut count is 0 on Finance, Garage, Town, Clinic, Pixels, Travel, Media, Settings. Hub has one 10×11 cut under `29 Thu`. Login has a decorative cut under the title that points at no selected date, stop, or ledger column. Public home uses the double-V. Hub shoreline SVGs fill signal-arm flags with `#a34221` / `#ff9b71` (`apps/web/public/hub/shoreline-midday.svg` and siblings). The tiny red launch is specified; the arm flags are extra vermilion.  
   **Required fix:** One cut per view, pointing from the selected date, stop, or ledger column. Recolor signal arms to ink. Keep vermilion on the 2px mark and the specified launch. Owners: Hub shoreline SVGs; each app’s selected-state owner; `packages/ui/layout.css`.

3. **Phone shoreline is unreadable.**  
   `hub-390.png`. CSS height is 64px, width 358px, `object-fit: fill` on a 1280×64 drawing. Window, signal arms, and launch collapse into a smear. Desktop `hub-1280.png` shoreline is readable as a thin elevation. Town, Hub, and Signal House still do not share one elevation language.  
   **Required fix:** A phone shoreline LOD that keeps the tall window, paired arms, sawtooth roofs, and launch readable at 390. Do not stretch the desktop strip. Owner: Hub (`hub.component.css`, shoreline assets).

4. **Phone dock covers last useful rows.**  
   `town-390.png`: Clinic and Gym sit at y=791 under the dock (dock top 787). `garage-vehicle-390.png` / `garage-390.png`: reading row Edit/Remove clipped at y=830. `travel-390.png`: second past trip clipped by the dock. `settings-390.png`: Connections / Flight schedules meet the dock. `pixels-390.png`: last instruction line meets the dock.  
   **Required fix:** Last useful row and action fully above `--phone-nav-h` plus safe area, with padding that actually clears the dock. Owners: Town, Garage, Travel, Settings, Pixels, private layout.

5. **Last useful content clipped by the 1280×800 frame.**  
   `hub-1280.png`: Terraria-on-Sea teaser cut mid-building. `town-1280.png`: Music bar and Arcade at y=776–828. `travel-1280.png`: Oct 12–20 card at y=719–874. `clinic-1280.png`: illustrated room cut at the frame. `public-home-1280.png`: first Work `Explore` at y=779–823.  
   **Required fix:** First viewport must not shear the last useful row. Owners: Hub, Town, Travel, Health, public home.

6. **Clinic cannot record a weight on the landing.**  
   `clinic-1280.png`, `clinic-390.png`. Add weight, date, unit, and last observation `168.4 lb` are present. There is no weight value field. The illustrated room is clipped on desktop and mostly off the phone first viewport. Right half of the 1280 Clinic is empty ground.  
   **Required fix:** Put the weight value with Add weight, date, unit, and last observation. Keep Save reachable. Let the room sit underneath without clipping the capture task. Owner: `apps/web/src/app/town/health/`.

7. **Type roles collapsed.**  
   Serif title appears on Hub date and public name. Finance `Home`, Garage, Clinic, Pixels, Travel `Trips`, Media `Now`, Settings, and login `Sign in` are sans 26/32. Travel trip titles and Media continuing-work titles are not on screen as serif. Principal quantity never appears on current Finance Home.  
   **Required fix:** One sans page heading per view; serif for dates, trip titles, journal, public byline; quantity role for net worth. Owners: each page header consumer.

8. **Empty decorative fields instead of evidence.**  
   Garage lower half empty. Clinic right 500px empty. Media Now ends near mid-page. Settings 1280 register is a quiet list with unused ground and no Appearance table/field/Town crop on the index. Travel past cards are wide empty shells. Hub Up next is two sentences over a void, then a clipped Town teaser.  
   **Required fix:** Fill with the evidence the overview claims to open. Owners: Garage, Health, Media, Settings, Travel, Hub.

9. **Pixels Year phone omits the seven-column month.**  
   `pixels-390.png`. Year orientation is present. Masterplan: whole year, then a seven-column month with full targets and the same selected date. Current phone shows a `Month view` select. Mint night matrix is a teal day grid. Cut missing. Selected day on desktop still says `Choose a day to see its records.`  
   **Required fix:** Phone month grid with 44px targets. Restore mint night matrix. Cut on the selected day. Owner: `apps/web/src/app/pixels/`.

10. **Token-swap without consuming-screen craft.**  
    Shared tokens and controls are on the shell. Garage is still a metadata form with no vehicle object. Travel has no route print or section. Media Now has no 160px cover, ruled next rows, or two-ink fallback because nothing is in progress and the empty page has no collection craft. Settings index has no appearance preview. Login is a  form card in a large empty field.  
    **Required fix:** Craft on the consuming screens named in the masterplan. A restyle of buttons does not pass. Owners: Garage, Travel, Media, Settings, auth.

11. **Toast / notice covering or crowding actions.**  
    Current login capture does not show a toast. Finance Home price notice occupies the first band above First steps and contains the only actions in that band. During this review, with `:8000` briefly down, login showed `Something went wrong. Reload the page if this keeps happening.` over the Username field. That toast-over-field failure is live whenever the API errors. Garage reading frames in this set did not show a covering toast; phone Save/Cancel were visible. Recapture after any toast regression. Owners: `packages/ui` toast host; Finance price notice; login error placement.

12. **Garage phone reading form still fails the shop contract even when Save is visible.**  
    `garage-reading-390.png`, `garage-reading-focus-390.png`. Cancel and Save reading are visible; dock is replaced. `(required)` sits on its own line. Dates fracture: `2026-12-25` vs `12/25/2026`. Vehicle name is off the first form viewport. No cut. Focus capture still shows the same form.  
    **Required fix:** Keep vehicle identity in view. Put required on the label line. One civil-date language. Sticky Cancel/Save must remain 44px and clear of keyboard and dock. Owner: Garage page.

---

## Per-screen findings

Scores are 1–10. Mobile usability is scored on the 390 frame; desktop rows use `—` where the criterion is phone-only.

### Hub — desktop `hub-1280.png` · FAIL

Task: date, next commitment, check a habit. Date yes. Habit check yes. Next commitment is `Nothing scheduled through Thursday` plus `Plan a trip`. Shoreline 64px at y=153–217. Cut 10×11 at today. Town teaser clipped at the frame. Signal-arm vermilion. Up next is an empty eight-column field.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 6 | Serif date and shoreline help. Lower page is a clipped teaser. |
| Originality | 5 | Almanac idea present. Still a dashboard with a banner. |
| Hierarchy | 6 | Date leads. Empty Up next still occupies the large column. |
| Composition | 5 | 40px margins hold. Last teaser sheared. |
| Typography | 7 | Date is 40/44 serif 550. Greeting is small caps. |
| Alignment | 6 | Ruler and masthead line up. Plan a trip sits in empty copy. |
| Density | 4 | Six habit rows, then void, then clip. |
| Interaction clarity | 6 | Check in / Undo distinct. Travel/Media chips look like idle toggles. |
| Mobile usability | — | See phone. |
| Graphic quality | 5 | Shoreline readable. Arms in vermilion. Cut present but tiny. |
| Cohesion | 5 | Town teaser is a different drawing language. |
| Accessibility | 6 | Habit actions look 44px. Open in Pixels is a text link. |

### Hub — phone `hub-390.png` · FAIL

Date and two Check in buttons are above the fold. Shoreline is a 358×64 smear. Cut is a speck under 29 Thu. Up next sits above the dock. Next commitment is still empty.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | Date survives. Shoreline does not. |
| Originality | 3 | Desktop stack, compressed. |
| Hierarchy | 5 | Habits lead, as phone Hub asks. Commitment follows. |
| Composition | 4 | Pins, Quick add, shoreline, ruler, habits. |
| Typography | 6 | Serif date 30/34. |
| Alignment | 4 | Week labels cramped. Open in Pixels on its own line. |
| Density | 5 | Two habits usable. |
| Interaction clarity | 6 | Check in 44px. Dock labelled. |
| Mobile usability | 5 | Habit check works. Shoreline unreadable. |
| Graphic quality | 2 | Window, arms, launch cannot be read. |
| Cohesion | 4 | Dock matches suite. Drawing does not. |
| Accessibility | 5 | Day targets on the ruler look short. |

### Finance Home — desktop `finance-1280.png` · FAIL

Task: read net worth and where the month went. Neither is on screen. Banner, then First steps 0 of 4. No balance sheet, no plot, no cut, no quantity.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | Banner and checklist. |
| Originality | 2 | Instrument desk absent. |
| Hierarchy | 3 | Price notice leads. Net worth absent. |
| Composition | 4 | 40px start. First steps fill the width. |
| Typography | 4 | Page title sans `Home`. No quantity. |
| Alignment | 5 | Step rows share edges. |
| Density | 3 | Four starter rows, then ground. |
| Interaction clarity | 5 | Add a balance is the filled verb. |
| Mobile usability | — | See phone. |
| Graphic quality | 2 | No plot, staple, or day inspector. |
| Cohesion | 4 | Tokens only. |
| Accessibility | 4 | Task cannot be completed from this view. |

### Finance Home — phone `finance-390.png` · FAIL

Same missing net worth. Nine sections wrap. Banner stacks. Dock present. First steps fill the rest.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 2 | |
| Hierarchy | 3 | |
| Composition | 3 | Two-row section wrap. |
| Typography | 4 | |
| Alignment | 4 | |
| Density | 4 | |
| Interaction clarity | 4 | Starter actions visible. Month task absent. |
| Mobile usability | 3 | Wrap tabs. No net worth. |
| Graphic quality | 2 | |
| Cohesion | 4 | |
| Accessibility | 3 | |

### Garage vehicle — desktop `garage-vehicle-1280.png` · FAIL

Name, last reading `12,450 mi`, Update reading visible. No cut. No silhouette. Index row omits last reading. Lower field empty. `garage-1280.png` first paint had no reading.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | Gauge first is clearer than the old metadata dump. |
| Originality | 3 | Still a form card. |
| Hierarchy | 6 | Odometer leads. Identity facts sit under the actions. |
| Composition | 4 | 208px-class index, inspector, then void. |
| Typography | 4 | Sans `Garage`. Quantity is large enough. Dates ISO. |
| Alignment | 5 | Index and card share a top edge. |
| Density | 4 | One vehicle, one reading. |
| Interaction clarity | 6 | Update reading is the filled verb. |
| Mobile usability | — | See phone. |
| Graphic quality | 2 | No body family. |
| Cohesion | 4 | |
| Accessibility | 5 | Hidden VIN/plate not on this frame; reading is labelled. |

### Garage reading — desktop `garage-reading-1280.png` · FAIL

Form can be saved. `(required)` on its own line. Date `12/25/2026` against context `2026-12-25`. No cut. Vehicle list still visible.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 3 | |
| Hierarchy | 5 | Add reading, last reading, fields, Save. |
| Composition | 5 | Form in the inspector. |
| Typography | 4 | Required markers fracture the label rhythm. |
| Alignment | 5 | |
| Density | 5 | |
| Interaction clarity | 5 | Cancel outlined, Save filled. |
| Mobile usability | — | See phone. |
| Graphic quality | 3 | Native date and select. |
| Cohesion | 4 | |
| Accessibility | 5 | Labels present. Required placement noisy. |

### Garage vehicle — phone `garage-vehicle-390.png` · FAIL

Odometer `12,453 mi` and Update reading visible. Last reading row Edit/Remove clipped by the dock at y=830. No Overview / Schedule / History in this frame. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 3 | |
| Hierarchy | 6 | Gauge first. |
| Composition | 4 | Last row under dock. |
| Typography | 4 | |
| Alignment | 5 | |
| Density | 5 | |
| Interaction clarity | 5 | Update reading clear. History actions clipped. |
| Mobile usability | 3 | Dock covers Edit/Remove. |
| Graphic quality | 2 | |
| Cohesion | 4 | |
| Accessibility | 3 | Clipped 44px actions. |

### Garage reading — phone `garage-reading-390.png` and `garage-reading-focus-390.png` · FAIL

Save and Cancel visible. Dock replaced. Vehicle name gone. `(required)` lines. Focus frame matches the unfocused form. Contract still fails cut, type, date language, and identity in view.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 3 | |
| Hierarchy | 5 | |
| Composition | 5 | Actions above former dock zone. |
| Typography | 4 | |
| Alignment | 5 | |
| Density | 5 | |
| Interaction clarity | 6 | Save/Cancel reachable in this capture. |
| Mobile usability | 5 | 44px commit row. Identity lost. |
| Graphic quality | 3 | |
| Cohesion | 4 | |
| Accessibility | 5 | Focus frame did not restore the dock. |

### Town — desktop `town-1280.png` · FAIL

Map and Today habits work. Buildings last row Music bar / Arcade clipped at y=776–828. No cut. No shoreline. Game chrome `Lv 10 · Max`. Town drawing does not share Hub silhouettes.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 6 | Strongest private drawing. |
| Originality | 6 | Place-like. Still game chrome. |
| Hierarchy | 5 | Map leads. Buildings footer clipped. |
| Composition | 5 | 320px-class Today panel. Last buildings sheared. |
| Typography | 5 | Sans town name. |
| Alignment | 5 | District chips share a row. |
| Density | 6 | Map full. Buildings cut. |
| Interaction clarity | 5 | Check in / Undo labelled. |
| Mobile usability | — | See phone. |
| Graphic quality | 6 | Roofs and paths read. Different palette from Hub. |
| Cohesion | 4 | |
| Accessibility | 4 | Clipped building names. |

### Town — phone `town-390.png` · FAIL

Today count, next habit, Check in above the fold. Map crop readable. Music bar and Arcade visible. Clinic and Gym at y=791 under the dock. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 5 | |
| Originality | 5 | |
| Hierarchy | 6 | Today first. |
| Composition | 4 | Chips wrap. Last buildings covered. |
| Typography | 4 | |
| Alignment | 4 | Reset view on a second chip row. |
| Density | 5 | |
| Interaction clarity | 5 | Next habit explicit. |
| Mobile usability | 4 | Dock covers Clinic/Gym. |
| Graphic quality | 5 | |
| Cohesion | 4 | |
| Accessibility | 4 | |

### Clinic — desktop `clinic-1280.png` · FAIL

Add weight, date, resolved civil day, unit, last observation present. No weight value. Room illustration clipped. Right field empty. No cut. Sans `Clinic`.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | Narrow card, leftover drawing. |
| Originality | 3 | |
| Hierarchy | 4 | Add weight leads. Quantity missing. |
| Composition | 3 | Empty right field. Drawing cut at y=800. |
| Typography | 4 | |
| Alignment | 4 | |
| Density | 3 | |
| Interaction clarity | 3 | Cannot enter a weight on this screen. |
| Mobile usability | — | See phone. |
| Graphic quality | 3 | Cropped room. |
| Cohesion | 3 | Third illustration language. |
| Accessibility | 3 | Primary quantity absent. |

### Clinic — phone `clinic-390.png` · FAIL

Same missing weight value. Explore room / Clinic records above the dock. Room stations sit under the dock in the layout tree. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 3 | |
| Hierarchy | 4 | |
| Composition | 4 | |
| Typography | 4 | |
| Alignment | 4 | |
| Density | 4 | |
| Interaction clarity | 3 | Weight value still absent. |
| Mobile usability | 3 | Record task incomplete. Dock covers room picks. |
| Graphic quality | 2 | Room not in first viewport. |
| Cohesion | 3 | |
| Accessibility | 3 | |

### Pixels Year — desktop `pixels-1280.png` · FAIL

Full 2026 field including December is on screen. Selected-day column present and empty. Find a date sits in the control row. No cut. Teal grid, not mint night. Sans `Pixels`. Masthead says `Year`.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 5 | Grid is orderly. Palette is generic teal. |
| Originality | 4 | Year matrix remains. Night mint gone. |
| Hierarchy | 5 | Title, controls, stats, grid, selected day. |
| Composition | 6 | Year fits 1280×800. |
| Typography | 4 | Sans page title. |
| Alignment | 6 | Months and days line up. |
| Density | 6 | |
| Interaction clarity | 5 | Show day is a second step. |
| Mobile usability | — | See phone. |
| Graphic quality | 4 | Four intensities readable. Mint contract missed. |
| Cohesion | 4 | |
| Accessibility | 5 | Keyboard hint present. Cells still small. |

### Pixels Year — phone `pixels-390.png` · FAIL

Year orientation present. Seven-column month with full targets absent; `Month view` select instead. Instruction line meets the dock. No cut. No selected-day records.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 4 | |
| Hierarchy | 4 | |
| Composition | 4 | Year crushed. Month deferred to a select. |
| Typography | 4 | |
| Alignment | 4 | Day numbers tight. |
| Density | 5 | |
| Interaction clarity | 4 | |
| Mobile usability | 3 | Full-target month missing. Dock on last line. |
| Graphic quality | 3 | |
| Cohesion | 4 | |
| Accessibility | 3 | Year cells are not 44px. |

### Travel trips — desktop `travel-1280.png` · FAIL

No upcoming trips. Past cards typeset dates and `No destination saved.` Last card clipped. No route print, which is correct without coordinates, but the cards are empty shells. Trip titles are sans, not serif. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 2 | Journey in section absent. |
| Hierarchy | 4 | Plan a trip is the filled verb. |
| Composition | 3 | Wide cards, last sheared. |
| Typography | 4 | Titles not serif. |
| Alignment | 5 | |
| Density | 3 | |
| Interaction clarity | 5 | Open this trip is a text link. |
| Mobile usability | — | See phone. |
| Graphic quality | 2 | No print, no map crop. |
| Cohesion | 4 | |
| Accessibility | 5 | |

### Travel trips — phone `travel-390.png` · FAIL

Plan a trip visible. First past trip readable. Second trip clipped by the dock. Dates repeat. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 2 | |
| Hierarchy | 4 | |
| Composition | 3 | Dock covers the next card. |
| Typography | 4 | |
| Alignment | 4 | Date block, then Past chip, then title. |
| Density | 3 | |
| Interaction clarity | 5 | |
| Mobile usability | 3 | Last useful card covered. |
| Graphic quality | 2 | |
| Cohesion | 4 | |
| Accessibility | 3 | |

### Media Now — desktop `media-1280.png` · FAIL

Four destinations: Now, Library, Discover, Calendar. Empty in progress is honest. No continuing work, no 160px cover, no ruled next rows, no cut. Lower page empty. Sans `Now`.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 2 | Collection with a memory not on screen. |
| Hierarchy | 4 | Empty copy after two actions. |
| Composition | 2 | Content ends mid-page. |
| Typography | 4 | |
| Alignment | 5 | |
| Density | 2 | |
| Interaction clarity | 5 | Find something new filled. Library link present. |
| Mobile usability | — | See phone. |
| Graphic quality | 2 | No artwork, no two-ink fallback. |
| Cohesion | 4 | Sibling count now matches the five-or-fewer rule. |
| Accessibility | 5 | |

### Media Now — phone `media-390.png` · FAIL

Same empty Now. Dock present. No craft. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 3 | |
| Originality | 2 | |
| Hierarchy | 4 | |
| Composition | 3 | Empty field above dock. |
| Typography | 4 | |
| Alignment | 5 | |
| Density | 2 | |
| Interaction clarity | 5 | |
| Mobile usability | 4 | Empty task reachable. No continuing work. |
| Graphic quality | 2 | |
| Cohesion | 4 | |
| Accessibility | 5 | |

### Settings — desktop `settings-1280.png` · FAIL

Indexed register with current values and trailing marks. Appearance is a value, not a preview of a table, field, and Town crop. No cut. Masthead has no current-section label. Lower page empty.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 5 | Quiet register. |
| Originality | 3 | |
| Hierarchy | 6 | Groups and values readable. |
| Composition | 5 | Two columns used. Preview absent. |
| Typography | 5 | |
| Alignment | 6 | |
| Density | 5 | |
| Interaction clarity | 5 | Rows look openable. Change is not on this frame. |
| Mobile usability | — | See phone. |
| Graphic quality | 3 | No preview. |
| Cohesion | 5 | |
| Accessibility | 5 | |

### Settings — phone `settings-390.png` · FAIL

Appearance row visible. Connections heading sits on the dock. Flight schedules covered. Masthead reads `Apps`. No cut.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 3 | |
| Hierarchy | 5 | |
| Composition | 4 | Last group meets the dock. |
| Typography | 5 | |
| Alignment | 5 | |
| Density | 5 | |
| Interaction clarity | 4 | |
| Mobile usability | 3 | Dock covers Connections rows. |
| Graphic quality | 3 | |
| Cohesion | 4 | Place label wrong. |
| Accessibility | 3 | |

### Login — desktop `login-1280.png` · FAIL

Sign-in task can be completed. Reason copy present. Cut is a 10×11 ornament under the title, pointing at nothing. Title sans, not the 400px reading-column contract as a single composed lockup. Large empty lower field. Current capture has no toast; API failure previously covered Username.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 5 | Two-column restyle. Empty ground below. |
| Originality | 3 | |
| Hierarchy | 6 | Title, warning, fields, verb. |
| Composition | 4 | Lower half unused. |
| Typography | 5 | Sans Sign in. |
| Alignment | 6 | |
| Density | 4 | |
| Interaction clarity | 6 | Labels, Show, one filled verb. |
| Mobile usability | — | See phone. |
| Graphic quality | 3 | Cut unused as a pointer. |
| Cohesion | 4 | |
| Accessibility | 5 | Permanent labels. Show inside the field. |

### Login — phone `login-390.png` · FAIL

Form stacks. Task completable. Cut ornament. Account/Session/Recovery facts drop off. Empty lower field.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 4 | |
| Originality | 3 | |
| Hierarchy | 6 | |
| Composition | 4 | |
| Typography | 5 | |
| Alignment | 5 | |
| Density | 5 | |
| Interaction clarity | 6 | |
| Mobile usability | 6 | Fields and Sign in reachable. |
| Graphic quality | 3 | |
| Cohesion | 4 | |
| Accessibility | 5 | |

### Public home — desktop `public-home-1280.png` · FAIL

Name, role, statement, contact, Signal House, first Work entry present. Double-V cut. Vermilion on semaphore arms and launch. First Work `Explore` clipped at y=779–823. Signal House is a diagram, not the Hub/Town elevation.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 6 | Name and Signal House carry the page. |
| Originality | 6 | Dispatch demonstration is specific. |
| Hierarchy | 6 | Five/seven opening holds. |
| Composition | 5 | First Work action sheared. |
| Typography | 8 | Public name 56/56 serif 600. |
| Alignment | 6 | |
| Density | 6 | |
| Interaction clarity | 6 | Send dispatch filled. |
| Mobile usability | — | See phone. |
| Graphic quality | 5 | Cutaway readable. Shared shoreline missing. Vermilion on arms. |
| Cohesion | 5 | |
| Accessibility | 5 | Clipped Explore. |

### Public home — phone `public-home-390.png` · FAIL

Contact before a shallow Signal House. Dispatch controls in the first viewport. Work below the fold. Cut present. Vermilion on arms. Shoreline still a different drawing from Hub/Town.

| Criterion | Score | Notes |
|---|---|---|
| Beauty | 5 | |
| Originality | 5 | |
| Hierarchy | 6 | Contact first. |
| Composition | 5 | |
| Typography | 7 | Name 38/40. |
| Alignment | 5 | |
| Density | 6 | |
| Interaction clarity | 6 | |
| Mobile usability | 6 | Controls reachable. |
| Graphic quality | 4 | Shallow elevation. |
| Cohesion | 5 | |
| Accessibility | 5 | |

---

## Exact required fixes

1. **Finance Home** — `apps/finance/frontend/src/app/dashboard/dashboard.component.html`: stop replacing the overview with First steps when `isStarterState`. Publish today’s balance sheet, zero net worth, equation, and month desk. Keep First steps beside or below that evidence. Recapture only after a real net-worth figure is on screen.
2. **Cut** — add `.soundings-cut` once on Finance selected day/column, Garage selected vehicle or reading, Town selected building, Clinic selected station, Pixels selected day, Travel selected trip/stop, Media selected work, Settings selected row. Login cut must point at the active field or account, or come off.
3. **Vermilion** — `apps/web/public/hub/shoreline-*.svg`: signal-arm flags use ink. Launch may stay the specified red. Public Signal House arms follow the same rule.
4. **Phone shoreline** — Hub: separate 390 drawing or crop that keeps window, arms, roofs, launch readable. Stop `object-fit: fill` crush of the 1280 strip.
5. **Dock clearance** — Town, Garage, Travel, Settings, Pixels, Clinic: last useful row fully above the dock. Phone workspace padding is not enough while Clinic/Gym, Garage Edit/Remove, Travel’s second card, and Settings Connections still meet y=787.
6. **1280 clip** — Hub Town teaser, Town buildings, Travel last card, Clinic room, public Work Explore: first viewport must show the last useful row whole, or move it fully below the fold with no shear.
7. **Clinic** — `health-room.component.html`: weight value on the landing with date, unit, last observation. Room art below, unclipped on 1280.
8. **Pixels phone** — seven-column month with full targets under the year orientation. Restore mint night matrix. Cut on the selected day.
9. **Type** — serif trip titles and Media continuing titles; Finance quantity on Home; stop using sans page titles as the only voice.
10. **Craft** — Garage vehicle object; Travel route print when coordinates exist, typeset dates when they do not; Media Now cover and next rows when a work exists, two-ink fallback when art is absent; Settings Appearance preview of table, field, and Town crop.
11. **Garage form** — keep vehicle name in the reading viewport; `(required)` on the label line; one civil date language; phone Cancel/Save remain 44px with dock replaced.
12. **Toasts** — error toasts must not cover Username, Save, or primary actions. Finance price notice must not be the first Home band above a missing balance sheet.

---

## What must NOT be marked done

- The Soundings redesign as a whole.
- Hub desktop or phone. Date and habit check are not enough while the shoreline fails on phone, vermilion sits on the arms, and the Town teaser is clipped.
- Finance Home, Close month, or “waited for net worth.” Current Home never published net worth.
- Garage G03 visual acceptance, phone reading, or vehicle screen. Gauge-first is not the shop. Dock still clips readings. Inspection bay stays blocked on G07, and G03 is not visually closed.
- Town desktop or phone. Map quality does not excuse clipped buildings or missing cut/shoreline kinship.
- Clinic / Health capture. Add weight without a value field is not a 15-second log.
- Pixels Year, especially phone. Full December on desktop does not pass the mint matrix, cut, or phone month.
- Travel trips. Honest empty destinations do not pass clipped cards or missing section craft.
- Media Now. Four destinations are not a collection with a memory.
- Settings index. Values without Appearance preview fail the masterplan.
- Login and public home. Completable forms and a Signal House diagram do not pass clipped Work, decorative cut, or vermilion arms.
- `coverage.json` done/verified. Token and control restyle is still unproven on consuming screens.
- I1, I2, I18, I24, I30, I31, I32, I33, I34. Phone dock, Finance Home, shoreline, toast placement, Settings/login composition, and consuming-screen craft remain open.
- Any claim that prior critique defects are closed because Karma passed or a token landed.

A token swap passes no journey.
