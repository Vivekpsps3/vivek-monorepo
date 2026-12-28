# Strict consuming-screen review — 28 December 2026 (f)

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `http://127.0.0.1:4210`. API `http://127.0.0.1:8000`. Browser timezone UTC. Browser civil day `2026-12-28`. Town fixture `today` is `2026-10-29`, habits `4 of 6`. `/api/auth/me` returned 200. The fixture was not reset. Hub was judged only after the edition settled on `Thursday, October 29`. Finance Home was judged only after net worth published `$4,200.00`. Vault opened from `/finance/vault/unlock` with `#vault-passphrase` and the Unlock submit.

Live figures used below are only what the screens published: net worth `$4,200.00`, holdings `$0.00`, other assets `$4,200.00`, debts `$0.00`, Health `No weight yet.`, Travel no upcoming trip, Media 180 saved items, Town `4 of 6` on `2026-10-29`, Pixels Active days `308`, Longest run `302`, Trip days `33`. No figures were invented.

Judgement: MASTERPLAN sections 3–11, confirmed only from live measurement. Finance and Travel civil days follow the browser date `2026-12-28`. That split from Town today was recorded and not scored.

## Verdict

**FAIL.**

## Recheck of Apps -e Fail defects

1. **Fixed.** Town 390 Discoveries summary sits at y=803 bottom=847. Dock top is 787. The first-view crop ends on Library and Theater, then the dock. After scroll, Discoveries sits at y=403 bottom=447 and clears the dock. Evidence: `strict-f-town-390.png`, `strict-f-crop-town-390b.png`, `strict-f-town-390-midscroll.png`, `strict-f-probe.json`, `strict-f-probe2.json`.

2. **Fixed.** Media Library 390 `Synthetic book 177` ends at y=787. Dock top is 787. The next row `Synthetic book 176` starts at y=791 and sits fully below the dock. The crop shows Completed, then the dock, with no next-row sliver. Evidence: `strict-f-media-library-390.png`, `strict-f-crop-media-library-390b.png`, `strict-f-probe.json`.

3. **Changed.** Cover-only zoom no longer shows `Sy` / `Co` fragments. `.art-title` for `Synthetic book 179` is 1×1, font-size `0px`, colour transparent, clip-path `inset(50%)`. The cover paints the fallback pattern only. Evidence: `strict-f-media-cover-only-1280.png`, `strict-f-media-cover-zoom-1280.png`, `strict-f-media-library-1280.png`, `strict-f-probe.json`.

4. **Fixed.** Media detail 390 Progress is focused. The dock reads `Cancel` and `Save changes`. After typing `12`, the same editing dock remains. Evidence: `strict-f-media-detail-progress-focus-390.png`, `strict-f-media-detail-progress-typed-390.png`, `strict-f.json`.

5. **Fixed.** Clinic 390 Add weight dialog Weight field sits at y=573 bottom=623, 356×50. Save sits at y=667 bottom=711. The crop shows the full Weight field. Evidence: `strict-f-clinic-weight-390b.png`, `strict-f-crop-clinic-weight-390b.png`, `strict-f-probe.json`.

## Held rows

- **Finance civil dates. Held. Not scored.** After unlock, Finance Home publishes `$4,200.00`, then `December`, `Dec 28`, From `2026-12-01`, Through `2026-12-31`, and `Spending rose $18.40 vs Nov 1–28.` From shows `Tuesday, 1 December 2026`. Through shows `Thursday, 31 December 2026`. Hub, Clinic, and Pixels publish 29 October. Evidence: `strict-f-finance-1280.png`, `strict-f-finance-390.png`, `strict-f.json`.

- **Hub check-in / Undo. Held.** Before Check in on named `Synthetic habit 1`: `4 of 6 habits done today` and `Longest streak: 4-day streak`. After Check in: `5 of 6` and `5-day streak`. After `Undo Synthetic habit 1`: `4 of 6` and `Longest streak: 4-day streak`. `/api/town/summary` then reports `today` `2026-10-29`, `today_done` 4 and `longest_streak` 4. Evidence: `strict-f-hub-checkin-1280.png`, `strict-f-hub-after-undo-1280.png`, `strict-f.json`.

- **Travel Plan Manual. Held.** Plan opens at `/travel/trips/new` with Manual selected. Destination city, Departure date, and Return date are ready to type at 1280 and 390. After Lisbon and `2026-10-29`–`2026-11-02`, the form shows `Thu, Oct 29`, `Mon, Nov 2`, and `Oct 29 – Nov 2 · 4 nights`. Plan 390 Return date input sits at y=484 bottom=536. The editing dock reads Cancel, Save draft, Save trip. Evidence: `strict-f-plan-open-1280.png`, `strict-f-plan-open-390.png`, `strict-f-plan-filled-1280.png`, `strict-f.json`.

- **Pixels 390 month. Held.** Pixels Year 390 shows the year overview, then October. Month select is `October`. 31 day targets measure at least 48.84px. Day 29 is selected. Evidence: `strict-f-pixels-390.png`, `strict-f-pixels-390-october.png`, `strict-f.json`.

- **Login skip. Held.** First Tab focuses `Skip to content` with href `/auth/login#login-main`. Enter stays on `http://127.0.0.1:4210/auth/login`, heading `Sign in`, focus `#login-main`. Phone Enter does the same. Login 1280 `.auth-layout` is 400px wide. `.login-panel` is 400px. Evidence: `strict-f-login-skip-1280.png`, `strict-f-login-skip-enter-1280.png`, `strict-f-login-skip-enter-390.png`, `strict-f.json`.

## New confirmed defects

1. **Pixels Year 1280 shears the legend.** `Less`, `More`, and `Trip day` sit at y=798 bottom=819 on the 800px frame. Hit testing at y=800 returns those labels. October day cells end at y=739. The help line `Days across, months down` ends at y=776. The bottom crop shows the help line and a clipped strip at the frame edge. Evidence: `strict-f-pixels-1280b.png`, `strict-f-pixels-1280-bottom.png`, `strict-f-probe2.json`.

2. **Town 390 Buildings list clips Music bar.** Music bar and Arcade sit at y=761 bottom=805. The Buildings parent is `overflow: auto` with height 140. Hit testing at the Music bar centre returns `View controls`. After page scroll to 400, the Buildings list still ends on Library and Theater. Discoveries is reachable; Music bar, Arcade, Clinic, and Gym are not in that first list view. Evidence: `strict-f-town-390.png`, `strict-f-crop-town-390b.png`, `strict-f-town-390-midscroll.png`, `strict-f-probe2.json`.

3. **Media fallback covers do not typeset the title.** Cover-only crops at 1280, 390, and detail show the two-ink pattern and spine with no title. `.art-title` is 1×1. `.art-letter` `S` is 1×1. MASTERPLAN section 7 requires the absent-artwork fallback to typeset the title against the pattern. Evidence: `strict-f-media-cover-only-1280.png`, `strict-f-media-cover-only-390.png`, `strict-f-media-detail-cover-only-1280.png`, `strict-f-probe.json`, `strict-f-probe2.json`.

## Other held screens

- Hub settled on `Thursday, October 29`. Shoreline height 64px. Cut 10×11. `Open in Pixels` href `/pixels/day?date=2026-10-28`. Hub 1280 `Longest streak: 4-day streak` sits at y=766 bottom=790. Hub 390 habits sit above Up next. `Nothing scheduled through Sunday` sits at y=753 bottom=785. Dock top is 787.
- Finance Home published `$4,200.00` and `$0.00 holdings + $4,200.00 other assets − $0.00 debts = $4,200.00 net worth.` Quote date none. Refresh prices present. 390 Previous day / Next day sit at y=674 bottom=718. Dock top is 787.
- Travel 1280 `Show all 21 past trips` sits at y=580 bottom=624. Travel 1280 and 390 both open Past on `Jan 1 – 6, 2023`. Cards print `1457 days ago`, `1382 days ago`, `1307 days ago`, and `1232 days ago`. Those ages follow the browser civil day `2026-12-28` and were not scored.
- Media Now shows a visible `Now` heading. `Nothing in progress` is honest for this fixture.
- Media Library heading is visible. 1280 Synthetic book 177 Completed clears the 800px frame.
- Media detail 390 first view ends on Unit. Pages sits above dock top 787. Half-point ratings from 0 to 10 are present. Selecting 0.5 marks unsaved state.
- Town 1280 map is a readable district. Music bar sits at y=566 bottom=586. Synthetic habit 5 sits at y=749 bottom=794. Phone shows `4 of 6 checked` and `Next: Synthetic habit 1`. Today toggle copy starts with Today.
- Clinic leads with Add weight, Measured on `10/29/2026`, `Thursday, 29 October 2026`, Pounds / Kilograms, and `No weight yet.` The 1280 weight dialog accepts `168.4` without saving.
- Gym leads with Start workout. Routines publish `No routines yet.` Workouts publish `No workouts yet.`
- Pixels Year 1280 places the year field beside `Thu, Oct 29, 2026`. Selected-day card ends on `1 more named records`.
- Native `.btn` count on the measured private screens and login was 0.

## Evidence

JSON: `strict-f.json`, `strict-f-probe.json`, `strict-f-probe2.json`, `strict-f-summary.json`.

PNG frames use the `strict-f-` prefix in this folder, including Hub, Finance, Travel, Plan, Media, Town, Clinic, Gym, Pixels, and login skip captures named in the defects and held rows. Bottom crops use the `strict-f-crop-` prefix. Cover-only crops use `strict-f-media-cover-only-` and `strict-f-media-cover-zoom-`.
