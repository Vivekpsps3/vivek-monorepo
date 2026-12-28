# Strict consuming-screen review — 26 December 2026

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `:4210` and `:8000`. Town fixture `today` is `2026-10-29`. Vault unlocked with the disposable passphrase. Finance Home waited until net worth published.

Live figures used below are only what the screens published: net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, no posted December activity, Health `No weight yet.`, Travel has no upcoming trip and trip 21 is `Synthetic overlap or planned 2`, Media has 180 saved items and nothing in progress, Town `4 of 6` habits on `2026-10-29`. `/api/vault/records` listed one `garage_books` record and no Finance or Health collections. No figures were invented. The fixture was not reset.

Judgement rule: fail if the masterplan first task cannot be done from the live UI, if native `.btn` remains where `ui-button` was required, if phone 390 clips primary actions, or if the screen is only a token swap.

## Verdict

**FAIL.** No consuming app passed.

## Fail list

1. Finance Home
2. Finance Holdings
3. Finance Activity
4. Finance Close month
5. Travel
6. Media
7. Town
8. Health
9. Pixels
10. Hub
11. Settings
12. Public site

## Shared remaining native controls

Every private screen still paints masthead `Add`, `Search`, `Lock`, and the account toggle as `class="btn btn-ghost …"`. Those are native `.btn` where `ui-button` was required.

| Surface | Remaining native / local control |
| --- | --- |
| Private shell | `Add`, `Search`, `Lock`, account menu `.btn` |
| Finance user menu | Guide, Lock Finance, price toggle, Clear data `.btn` |
| Health locked / setup / review gates | Unlock / Set up Finance `.btn btn-primary` |
| Settings Game | `Color theme` `class="btn"` |
| Town / Clinic rooms | local `button.action` / `a.action` (Town exterior counted 40) |
| Public Signal House | native Send dispatch / Interrupt East / Switch banks / Previous / Next / Reset |
| Public theme | native System / Light / Dark buttons |

Travel, Media, Hub, Pixels, Holdings, Activity, and Settings Appearance page actions themselves are mostly `ui-button`. That does not clear the shell or the leftovers above.

During the first 1280 capture, Town, Clinic, Gym, Library, and Pixels Year were covered by the live Angular overlay `TS2551: Property 'saveClinicWeight' does not exist on type 'HealthRoomComponent'`. Later recapture of those routes was clear. Overlay frames remain as live evidence of a broken first paint.

## Finance Home — FAIL

Evidence: `rereview-finance-home-1280.png`, `rereview-finance-home-390.png`, `rereview-finance-home-plot-1280.png`.

First task: read today’s balance sheet and where the month went.

Live 1280 publishes `$0.00` and the equation `$0.00 holdings + $0.00 other assets − $0.00 debts = $0.00`. December has no posted activity. After scroll, the empty plot, scheduled track, and daily table are present. That is more than a token swap. The balance-sheet read can be done on the empty vault.

Fails:

- Price-check banner still leads Home.
- 390 clips the week plot under Hub / Apps / Add / Find / Sections. Previous week / Next week remain; the plot does not.
- First steps still occupy Home at `0 of 4 done`.
- Refresh prices is absent.
- Masthead Add / Search / Lock remain `.btn`.

## Finance Holdings — FAIL

Evidence: `rereview-finance-holdings-1280.png`, `rereview-finance-holdings-390.png`.

First task: align value, quantity, gain, and price, with freshness on a reserved second line.

Live Holdings is an empty Positions card: “No holdings yet.” Add holding is reachable at 1280 and 390. The instrument table is absent, so the first task cannot be done. Empty is honest for `$0.00` holdings. The screen still fails the Holdings work-surface requirement.

## Finance Activity — FAIL

Evidence: `rereview-finance-activity-1280.png`, `rereview-finance-activity-390.png`.

First task: find the posted row and the month totals.

Live Activity says “No transactions yet.” Add transaction and Import are reachable. There is no posted row and no month total, so the first task cannot be done. Empty is honest for this vault. The screen still fails the Activity work-surface requirement.

Fails:

- Finance section tabs wrap onto two rows and eat the phone measure.
- Masthead Add / Search / Lock remain `.btn`.

## Finance Close month — FAIL

Evidence: `rereview-finance-close-1280.png`, `rereview-finance-close-390.png`.

First task: walk unresolved classifications, duplicates, unmatched commitments, and stale balances.

Live 1280 shows Close month, window `2026-12-01` through `2026-12-25`, snapshot deferral, and “Nothing left to review for this window.” Desktop walk can be finished on the empty ledger.

Fails:

- 390 first viewport shows the Close month heading and snapshot sentence. “Nothing left to review…” is below the fold, under the dock in the captured frame.
- Close month still sits under Home chrome, price banner, and the full balance sheet. The walk is not the page.
- Dated snapshot remains unavailable.
- Masthead Add / Search / Lock remain `.btn`.

## Travel — FAIL

Evidence: `rereview-travel-trips-1280.png`, `rereview-travel-trips-390.png`, `rereview-travel-plan-1280.png`, `rereview-travel-plan-manual-1280.png`, `rereview-travel-plan-manual-390.png`, `rereview-travel-plan-manual-dates-1280.png`, `rereview-travel-plan-manual-dates-390.png`, `rereview-travel-trip-1280.png`, `rereview-travel-trip-mapwait-1280.png`, `rereview-travel-trip-390.png`, `rereview-travel-pto-1280.png`, `rereview-travel-pto-390.png`, `rereview-travel-memories-1280.png`, `rereview-travel-memories-390.png`, `rereview-travel-calendar-1280.png`.

First task: open Trips on the current or next journey; Plan opens with destination and dates ready to type; Trip pairs strip and map.

Live Trips correctly says “No upcoming trips.” Plan a trip is reachable. Memories year slider and return postcard work on saved facts.

Fails:

- Plan a trip opens on Flight/date · Calendar booking · Manual with zero inputs. Destination and dates are not ready to type.
- After Manual, Departure and Return dates appear. Destination city appears only after both dates are filled. Phone Destination city then sits under the sticky Cancel / Save trip bar.
- Trip 21 Places map is a grey Leaflet pane. Probe found `.leaflet-container` and `0` tiles. The journey-in-section task cannot be done.
- Phone trip leads with title and List / Map. There is no next address or copy action. Live trip has no saved destination.
- PTO 1280 setup clips before Save. Phone Save / Cancel are visible.
- Memories compare sits on the 390 dock.
- Travel calendar opens on December 2026 while Town today is `2026-10-29`.
- Masthead Add / Search / Lock remain `.btn`.

## Media — FAIL

Evidence: `rereview-media-now-1280.png`, `rereview-media-now-390.png`, `rereview-media-library-1280.png`, `rereview-media-library-390.png`, `rereview-media-discover-1280.png`, `rereview-media-discover-390.png`, `rereview-media-detail-1280.png`, `rereview-media-detail-390.png`, `rereview-media-calendar-1280.png`, `rereview-media-calendar-390.png`.

First task: Now gives one continuing work; Library filters kinds; detail keeps Save visible.

Live Now: “Nothing in progress.” Library has 180 completed synthetic books. Destinations are Now, Library, Discover, Calendar. Kinds sit in Library filters. Missing art uses typeset spines. That is more than a token swap.

Fails:

- Now cannot open a continuing work. Fixture has none. Empty copy is honest. The 160px cover and next-three rows are unproven on live data.
- Library 1280 and 390 clip the last visible row. Phone dock covers Synthetic book 177’s lower edge.
- Discover “Find something for tonight” has no unfinished works. Rediscover titles wrap as “Synthe tic book…”.
- Detail Save changes sits at y≈954 on 1280, below the 800px frame. Masterplan requires Save visible.
- Detail 390 clips rating 6–10, Favorite, and Save against the dock.
- Calendar month is December 2026 while the page says “Today in your timezone: 2026-10-29.”
- Rating is 0–10 integers. Half-point rating is absent.
- Masthead Add / Search / Lock remain `.btn`.

## Town — FAIL

Evidence: `rereview-town-1280.png`, `rereview-town-390.png`, `rereview-town-library-1280.png`.

First task: select a building; phone shows next unchecked habit and Today count.

Live Town is Terraria-on-Sea, `today` habits, Check in / Undo, Buildings list, Library cutaway. First task can be started after the overlay is gone.

Fails:

- 40 local `.action` controls remain on the exterior. ui-button was required for generic Town actions.
- 1280 Buildings clips Clinic and Gym at the frame bottom.
- 390 Today and Check in are above the fold. Clinic and Gym rows are cut by the dock.
- Map still uses pick marks. District chips wrap to two rows on phone.
- Library Zoom in / Zoom out / Reset view remain local `.action`.
- First 1280 capture was blocked by the `saveClinicWeight` overlay.
- Masthead Add / Search / Lock remain `.btn`.

## Health — FAIL

Evidence: `rereview-health-clinic-1280.png`, `rereview-health-clinic-390.png`, `rereview-health-weight-dialog-1280.png`, `rereview-health-weight-dialog-390.png`, `rereview-health-gym-1280.png`, `rereview-health-gym-390.png`.

First task: Add weight, editable date, unit, last observation.

Live Clinic shows Add weight, Weight (lb), Measured on `12/25/2026`, resolved Friday 25 December 2026, Pounds / Kilograms, last observation `No weight yet.` Add weight opens the weight dialog with Save and Cancel. Phone Save and Cancel stay visible. Gym Start workout is on the first screen. The capture task can be started.

Fails:

- Locked, setup, and weekly-review gates still use `a.btn.btn-primary` Unlock / Set up Finance.
- Clinic room zoom / station picks remain local `.action`.
- Clinic date follows the browser day `2026-12-25`, not Town `2026-10-29`.
- 390 Explore room sits on the dock.
- First 1280 Clinic and Gym captures were blocked by the `saveClinicWeight` overlay.
- Masthead Add / Search / Lock remain `.btn`.

## Pixels — FAIL

Evidence: `rereview-pixels-year-1280.png`, `rereview-pixels-year-390.png`, `rereview-pixels-day-1280.png`, `rereview-pixels-day-390.png`, `rereview-pixels-life-1280.png`, `rereview-pixels-life-390.png`, `rereview-pixels-photos-1280.png`.

First task: Year field beside a selected day; phone shows the whole year, then a seven-column month; Day opens with a serif date.

Live Year 1280 shows 2026, mint cells, selected-day column, Find a date on the control row, December visible. Day `2026-10-29` uses a serif date and Town check-in links. Photos asks to Connect Immich. Life asks for a birthday. Year and Day are not token swaps.

Fails:

- 390 Year now shows the orientation grid and a December month. Days 6–12 sit under the dock, so the month does not keep full targets above the phone dock.
- Day 1280 clips the third Town check-in. Day 390 clips Synthetic habit 5 under the dock.
- Life cannot unfold a week until a birthday is saved. The empty state is honest. The Life task cannot be done on this fixture.
- Year Find a date defaults to `12/25/2026` while Day evidence uses Town `2026-10-29`.
- First 1280 Year capture was blocked by the `saveClinicWeight` overlay.
- Masthead Add / Search / Lock remain `.btn`.

## Hub — FAIL

Evidence: `rereview-hub-1280.png`, `rereview-hub-390.png`.

First task: in five seconds see the date, next commitment, and check a habit.

Live Hub 1280 date is Thursday, October 29, matching Town `today`. Shoreline, seven-day ruler, and cut on today are present. Check in and Undo are visible. Next commitment is “No Travel or Media events in the next 14 days.”

Fails:

- Phone Hub stayed on Friday, December 25, with “Checking dates…” and skeleton habits after 45 seconds. Check in count was 0. The phone first task cannot be done.
- 1280 clips the Terraria-on-Sea teaser at the frame bottom.
- Phone shoreline is a thin strip. Lock and Search leave the phone header.
- Masthead Add / Search / Lock remain `.btn`.
- Hub 1280 Finance summary says “No accounts yet,” matching the empty vault.

Hub is not a token swap. It still fails the phone first task, the clipped teaser, and remaining shell `.btn`.

## Settings — FAIL

Evidence: `rereview-settings-1280.png`, `rereview-settings-390.png`, `rereview-settings-appearance-1280.png`, `rereview-settings-appearance-390.png`, `rereview-settings-game-1280.png`, `rereview-settings-game-390.png`, `rereview-settings-game-theme-1280.png`.

First task: Settings opens as an indexed register; Appearance previews a real table, field, and Town crop.

Live Settings index shows current values. Appearance shows Town season, Town crop, sample field, and sample ledger. Apply appearance is present. That first task can be done.

Fails:

- Game `Color theme` remains `class="btn"`.
- Settings index has no `ui-button` page actions.
- 390 index clips Connections under the dock.
- 390 Appearance stacks the Town crop and sample table below the first screen. Dark theme sits on the dock.
- 390 Game clips Reduce motion under the dock.
- Masthead omits a current-section label on the index.
- Masthead Add / Search / Lock remain `.btn`.

## Public site — FAIL

Evidence: `rereview-public-home-1280.png`, `rereview-public-home-390.png`, `rereview-public-home-dispatch-1280.png`, `rereview-public-home-dispatch-390.png`, `rereview-public-about-1280.png`, `rereview-public-work-1280.png`, `rereview-public-secrets-1280.png`, `rereview-public-secrets-390.png`.

First task: prerender name, role, contact, Signal House, and the first Work entry; phone puts contact before a shallow elevation; Secrets shows input, ciphertext, recovered message, Clear.

Live home shows Vivek Panchagnula, role, contact, Signal House, and Selected work. Send dispatch moved Dispatch to `01` and the brass wheel one tooth. Phone contact sits above the elevation. Send dispatch stays in the 390 first viewport. Secrets two-column demo and Clear are present. About and Work keep the public header and cut.

Fails:

- Signal House actions are native buttons, not `ui-button`. Secrets already uses `ui-button`.
- Theme System / Light / Dark are native buttons.
- Optional 3D ratchet is unbuilt. The 2D demonstration still runs.
- Home is a working demonstration, not a token swap. Native controls still fail the control rule.

## Passes

None.

## Evidence

All captures live in `redesign/evidence/feedback-apps/`. Key frames are the `rereview-*-1280.png` and `rereview-*-390.png` files named above, plus `rereview-travel-plan-manual-*.png`, `rereview-travel-plan-manual-dates-*.png`, `rereview-travel-trip-mapwait-1280.png`, `rereview-finance-home-plot-1280.png`, `rereview-health-weight-dialog-*.png`, `rereview-settings-game-*.png`, `rereview-settings-game-theme-1280.png`, and `rereview-public-home-dispatch-*.png`.
