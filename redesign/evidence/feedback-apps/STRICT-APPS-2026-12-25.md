# Strict consuming-screen review — 25 December 2026

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `:4210` and `:8000`. Town fixture `today` is `2026-10-29`. Vault unlocked with the disposable passphrase. Finance Home waited until net worth published.

Live figures used below are only what the screens published: net worth `$4,200.00`, other assets `$4,200.00`, holdings `$0.00`, December spend `$18.40` at Harbor Ferry on Dec 25, Health last weight `168.4 lb` on `2026-12-25`, 21 past Travel trips with no destination, 180 saved Media items, Town `4 of 6` habits on `2026-10-29`.

`:8000` dropped during the first capture and returned with `seed=town-rich`. The vault was then absent and was created on the live setup screen. Later Home published `$4,200.00`. No figures were invented.

Judgement rule: fail if the masterplan first task cannot be done from the live UI, if native `.btn` remains where `ui-button` was required, if phone 390 clips primary actions, or if the screen is only a token swap.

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

No consuming app passed.

## Shared remaining native controls

Every private screen still paints masthead `Add`, `Search`, `Lock`, and the account toggle as `class="btn btn-ghost …"`. Those are native `.btn` where `ui-button` was required.

| Surface | Remaining native / local control |
| --- | --- |
| Private shell | `Add`, `Search`, `Lock`, account menu `.btn` |
| Finance user menu | Guide, Lock Finance, price toggle, Clear data `.btn` |
| Finance Treasury return | `Return to Town` and room links `.btn` when opened from Town |
| Health locked / setup / review gates | Unlock / Set up Finance `.btn btn-primary` |
| Settings Game | `Color theme` `class="btn"` |
| Town / Clinic / Library / Gym rooms | local `button.action` / `a.action` (Town exterior counted 40) |
| Public Signal House | native `<button>` Send dispatch / Interrupt East / Switch banks / Previous / Next / Reset |
| Public theme | native System / Light / Dark buttons |

Travel, Media, Hub, Pixels, Holdings, Activity, and Settings Appearance page actions themselves are mostly `ui-button`. That does not clear the shell or the leftovers above.

## Finance Home — FAIL

Evidence: `finance-home-1280.png`, `finance-home-390.png`, `finance-home-plot-1280.png`.

First task: read today’s balance sheet and where the month went.

Live 1280 publishes `$4,200.00` and the equation `$0.00 holdings + $4,200.00 other assets − $0.00 debts = $4,200.00`. December is `−$18.40`. After scroll, the plot, scheduled track, Harbor Ferry merchant row, and daily table are present. That is more than a token swap.

Fails:

- Price-check banner still leads Home.
- 1280 first viewport cuts the plot after the Dec 25 readout. Scheduled track, range fields, and merchant explanation sit below 800px.
- 390 clips the week plot under Hub / Apps / Add / Find / Sections. Previous week / Next week remain, the plot does not.
- First steps still occupy Home after 2 of 4 done.
- Refresh prices is absent. Holdings are `$0.00`.
- No matched-pair staple is visible. Live data has no scheduled bill.

Required fixes: keep the plot and selected-day inspector inside the first 1280 and 390 viewports; stop the dock covering the week plot; put Refresh prices and quote date on the balance sheet; hide leftover First steps once Home has balances and activity.

## Finance Holdings — FAIL

Evidence: `finance-holdings-1280.png`, `finance-holdings-390.png`.

First task: align value, quantity, gain, and price, with freshness on a reserved second line.

Live Holdings is an empty Positions card: “No holdings yet.” Add holding and Holdings actions are reachable at 1280 and 390. The instrument table is absent, so the first task cannot be done. Empty is honest for `$0.00` holdings. The screen still fails the Holdings work-surface requirement.

Required fixes: keep Add holding; when positions exist, show the aligned table with freshness. Recapture a populated Holdings row before any pass.

## Finance Activity — FAIL

Evidence: `finance-activity-1280.png`, `finance-activity-390.png`.

First task: find the posted row and the month totals.

Live 1280 shows Spent `$18.40`, Harbor Ferry, Food, Edit, Delete. That task can be done on desktop.

Fails:

- 390 first viewport stops at Search descriptions. Filters, Export CSV, and the Harbor Ferry row sit under the dock.
- Activity inspect marked Filters clipped at 390.
- Finance section tabs wrap onto two rows and eat the phone measure.

Required fixes: keep the first Activity row and Filters above the phone dock; keep Add transaction, Import, and the month totals without covering History.

## Finance Close month — FAIL

Evidence: `finance-close-1280.png`, `finance-close-390.png`.

First task: walk unresolved classifications, duplicates, unmatched commitments, and stale balances.

Live 1280 shows Close month, window `2026-12-01` through `2026-12-25`, snapshot deferral, and “Nothing left to review for this window.” Desktop walk can be finished.

Fails:

- 390 first viewport shows the Close month heading and snapshot sentence. “Nothing left to review…” is below the fold, under the dock in the captured frame.
- Close month still sits under Home chrome, price banner, and the full balance sheet. The walk is not the page.
- Dated snapshot remains unavailable.

Required fixes: open Close month as the walk, with the first unresolved item or the empty-walk result above the phone dock; keep Back to Home; do not bury the walk under Home tiles.

## Travel — FAIL

Evidence: `travel-trips-1280.png`, `travel-trips-390.png`, `travel-plan-1280.png`, `travel-plan-manual-1280.png`, `travel-plan-manual-390.png`, `travel-trip-1280.png`, `travel-trip-mapwait-1280.png`, `travel-trip-390.png`, `travel-pto-1280.png`, `travel-pto-390.png`, `travel-memories-1280.png`, `travel-calendar-1280.png`.

First task: open Trips on the current or next journey; Plan opens with destination and dates ready to type; Trip pairs strip and map.

Live Travel home `today` is `2026-12-25`. Fixture has 0 upcoming, 0 in progress, 21 past trips, destination `null`. Trips correctly says “No upcoming trips.” Plan a trip is reachable.

Fails:

- Plan a trip opens on Flight/date · Calendar booking · Manual with zero inputs. Destination and dates are not ready to type.
- After Manual, Departure and Return dates appear. Destination city is below the 1280 and 390 first viewports. Phone Save trip is visible; destination is not.
- Past cards typeset “No destination saved.” They do not become a route print. Acceptable only because geography was not saved.
- Trip 21 Places map is a grey Leaflet pane. Probe found `.leaflet-container` and `0` tiles. The journey-in-section task cannot be done.
- Phone trip leads with title and List / Map. There is no next address or copy action. Live trip has no saved destination.
- PTO 1280 setup clips before Save. Phone Save / Cancel are visible.
- Memories year slider and return postcard work on saved facts. Compare sits on the 390 dock.
- Travel `.btn` page actions were not visible. Shell `.btn` remains.

Required fixes: open Plan on destination and dates; keep Destination city in the first viewport; load map tiles or an honest unavailable state; keep PTO Save on the 1280 first screen; keep Memories compare above the dock.

## Media — FAIL

Evidence: `media-now-1280.png`, `media-now-390.png`, `media-library-1280.png`, `media-library-390.png`, `media-discover-1280.png`, `media-discover-390.png`, `media-detail-1280.png`, `media-detail-390.png`, `media-calendar-1280.png`.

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

Required fixes: keep Save on the first detail viewport at 1280 and 390; stop dock clip on Library and detail; keep Discover titles intact; align Calendar today with the shown month; prove Now on a continuing work without inventing one.

## Town — FAIL

Evidence: `town-1280.png`, `town-390.png`, `town-library-1280.png`.

First task: select a building; phone shows next unchecked habit and Today count.

Live Town is Terraria-on-Sea, `today` habits, Check in / Undo, Buildings list, Library cutaway. First task can be started.

Fails:

- 40 local `.action` controls remain on the exterior. ui-button was required for generic Town actions.
- 1280 Buildings clips Clinic and Gym at the frame bottom.
- 390 Today and Check in are above the fold. Clinic and Gym rows are cut by the dock.
- Map still uses pick marks. District chips wrap to two rows on phone.
- Library Zoom in / Zoom out / Reset view sit on the 1280 bottom edge. Those room controls are local `.action`.

Required fixes: migrate Town `.action` to `ui-button`; keep Clinic and Gym reachable at 1280 and 390; keep Library zoom controls inside the frame.

## Health — FAIL

Evidence: `health-clinic-1280.png`, `health-clinic-390.png`, `health-weight-dialog-1280.png`, `health-weight-dialog-390.png`, `health-gym-1280.png`, `health-gym-390.png`.

First task: Add weight, editable date, unit, last observation.

Live Clinic shows Add weight, Measured on `12/25/2026`, resolved Friday 25 December 2026, Pounds / Kilograms, last observation `168.4 lb` on `2026-12-25`. Add weight opens Weight (lb) with Save and Cancel. Phone Save and Cancel stay visible. Gym Start workout is on the first screen. The capture task can be done.

Fails:

- Locked, setup, and weekly-review gates still use `a.btn.btn-primary` Unlock / Set up Finance.
- Clinic and Gym room zoom / station picks remain local `.action`.
- Clinic date follows the browser day `2026-12-25`, not Town `2026-10-29`.
- 1280 Clinic illustration and records start below the fold. 390 Explore room sits on the dock.
- Duplicate weight rows `168.4 lb · 2026-12-25` appear in Clinic records. Live data, not invented.

Required fixes: replace Health gate `.btn` with `ui-button`; replace room `.action` picks; keep Explore room above the phone dock; show one latest observation.

## Pixels — FAIL

Evidence: `pixels-year-1280.png`, `pixels-year-390.png`, `pixels-day-1280.png`, `pixels-day-390.png`, `pixels-life-1280.png`, `pixels-photos-1280.png`.

First task: Year field beside a selected day; phone shows the whole year, then a seven-column month; Day opens with a serif date.

Live Year 1280 shows 2026, mint cells, selected-day column, Find a date on the control row, December visible. Day `2026-10-29` uses a serif date and Town check-in links. Photos asks to Connect Immich. Life asks for a birthday. Year and Day are not token swaps.

Fails:

- 390 Year shows the orientation grid. The seven-column month is not on the first phone screen. Helper text is cut by the dock.
- Day 1280 clips the third Town check-in. Day 390 clips Synthetic habit 5 under the dock.
- Life cannot unfold a week until a birthday is saved. The empty state is honest. The Life task cannot be done on this fixture.
- Year Find a date defaults to `12/25/2026` while Day evidence uses Town `2026-10-29`.

Required fixes: put the phone month grid with full targets under the year orientation, above the dock; keep Day records above the dock; keep Life’s birthday action as the next step.

## Hub — FAIL

Evidence: `hub-1280.png`, `hub-390.png`.

First task: in five seconds see the date, next commitment, and check a habit.

Live Hub date is Thursday, October 29, matching Town `today`. Shoreline, seven-day ruler, and cut on today are present. Check in and Undo are visible. Phone shows two open habits, then Up next.

Fails:

- Next commitment is “No Travel or Media events in the next 14 days.” Live Travel has no current or next trip. The five-second departure cannot be seen.
- 1280 clips the Terraria-on-Sea teaser at the frame bottom.
- Phone shoreline is a thin strip. Lock and Search leave the phone header.
- Masthead Add / Search / Lock remain `.btn`.
- Hub Check in and Town checkboxes still present the same habits with different controls.

Required fixes: keep a real next commitment or the honest empty state without losing habit check-in; stop clipping the Town teaser; replace shell `.btn`; keep phone Lock reachable.

Hub is not a token swap. It still fails the next-departure half of the first task on this live fixture, the clipped teaser, and remaining shell `.btn`.

## Settings — FAIL

Evidence: `settings-1280.png`, `settings-390.png`, `settings-appearance-1280.png`, `settings-appearance-390.png`, `settings-game-1280.png`, `settings-game-390.png`.

First task: Settings opens as an indexed register; Appearance previews a real table, field, and Town crop.

Live Settings index shows current values. Appearance shows Town season, Town crop, sample field, and sample ledger. Apply appearance is present. That first task can be done.

Fails:

- Game `Color theme` remains `class="btn"`.
- Settings index has no `ui-button` page actions.
- 390 index clips Connections under the dock.
- 390 Appearance stacks the Town crop and sample table below the first screen. Dark theme sits on the dock.
- 390 Game clips Reduce motion under the dock.
- Masthead omits a current-section label on the index.

Required fixes: replace Game `Color theme` `.btn` with `ui-button`; keep Connections, Dark, and Reduce motion above the phone dock; keep Appearance preview reachable on phone.

## Public site — FAIL

Evidence: `public-home-1280.png`, `public-home-390.png`, `public-home-dispatch-1280.png`, `public-home-dispatch-390.png`, `public-about-1280.png`, `public-work-1280.png`, `public-secrets-1280.png`, `public-secrets-390.png`.

First task: prerender name, role, contact, Signal House, and the first Work entry; phone puts contact before a shallow elevation; Secrets shows input, ciphertext, recovered message, Clear.

Live home shows Vivek Panchagnula, role, contact, Signal House, and Selected work. Send dispatch moved Dispatch to `01` and the brass wheel one tooth. Phone contact sits above the elevation. Send dispatch stays in the 390 first viewport. Secrets two-column demo and Clear are present. About and Work keep the public header and cut.

Fails:

- Signal House actions are native buttons, not `ui-button`. Secrets already uses `ui-button`.
- Theme System / Light / Dark are native buttons.
- Optional 3D ratchet is unbuilt. The 2D demonstration still runs.
- Home is a working demonstration, not a token swap. Native controls still fail the control rule.

Required fixes: move Signal House and theme actions onto `ui-button`; keep Send dispatch in the phone first viewport.

## Passes

None.

## Evidence

All captures live in `redesign/evidence/feedback-apps/`. Key frames are the `*-1280.png` and `*-390.png` files named above, plus `travel-plan-manual-*.png`, `travel-trip-mapwait-1280.png`, `finance-home-plot-1280.png`, `health-weight-dialog-*.png`, `settings-game-*.png`, and `public-home-dispatch-*.png`.
