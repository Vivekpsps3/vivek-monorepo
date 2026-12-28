# Strict consuming-screen review — 26 December 2026 (c)

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `http://127.0.0.1:4210`. API `http://127.0.0.1:8000`. Host clock is 26 December 2026 UTC. Town fixture `today` is `2026-10-29`, habits `4 of 6`. Hub was judged only after the edition settled on `Thursday, October 29`. Finance Home was judged only after net worth published `$0.00`.

During the review `/api/auth/me` returned 401 `Session expired`. The disposable fixture was restored with `POST /e2e/reset?seed=town-rich`. Later Hub, Town, Finance, and streak recaptures used that restored seed. Production was not touched.

Live figures used below are only what the screens published: net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, Health `No weight yet.`, Travel no upcoming trip, Media 180 saved items and nothing in progress, Town `4 of 6` on `2026-10-29`. No figures were invented.

Judgement: MASTERPLAN sections 3–11, confirmed only from live measurement.

## Verdict

**FAIL.**

## Confirmed defects

1. **Finance Home uses 26 December while Town today is 29 October.** After unlock, Home publishes `$0.00`, then `December`, `Dec 26`, week `Dec 22 – Dec 28`, and From/Through `2026-12-01`–`2026-12-31`. The comparison line reads `Spending rose $0.00 vs Nov 1–26.` Hub, Clinic, and Pixels publish 29 October. Evidence: `strict-c-finance-1280.png`, `strict-c-finance-390.png`, `strict-c-probe.json`.

2. **Finance From and Through omit the resolved civil day.** The range fields show only the native date controls. Evidence: `strict-c-finance-1280.png`, `strict-c-probe.json`.

3. **Hub Undo does not restore the longest streak.** Before Check in: `4 of 6` and `Longest streak: 4-day streak`. After Check in: `5 of 6` and `5-day streak`. After Undo: `4 of 6` and `Longest streak: 5-day streak`. `/api/town/summary` then reports `today_done` 4 and `longest_streak` 5. Evidence: `strict-c-hub-checkin-1280.png`, live Hub text after Undo, Town summary.

4. **Hub 1280 shears the Town teaser status line.** `Terraria-on-Sea` ends at y=788. `Lv 10 · Max` sits at y=796 bottom=820 on an 800px frame. Evidence: `strict-c-hub-1280.png`, `strict-c-hubtown.json`.

5. **Hub 390 dock shears Plan a trip.** The control sits at y=783 bottom=827. Dock top is 787. Evidence: `strict-c-hub-390.png`, `strict-c-recapture.json`.

6. **Travel 1280 shears Show all 21 past trips.** The control sits at y=772 bottom=816. Evidence: `strict-c-travel-1280.png`, `strict-c-live.json`.

7. **Travel 390 first view is not the chronological index.** Desktop opens on `Apr 15 – 20, 2026`. Phone opens on `Oct 12 – 20, 2026` and `Nov 5 – 10, 2026`. Evidence: `strict-c-travel-1280.png`, `strict-c-travel-390.png`.

8. **Travel relative ages follow 26 December.** Cards print `255 days ago`, `180 days ago`, `75 days ago`, `72 days ago`, and `51 days ago`. 15 April to 26 December is 255 days. Town today would not yield those ages. Evidence: `strict-c-travel-1280.png`, `strict-c-travel-390.png`.

9. **Travel Plan 390 covers Return date on open.** Return date sits under Save trip / Save draft / Cancel. Evidence: `strict-c-plan-open-390.png`.

10. **Town 1280 shears Music bar and Arcade.** Those building rows sit at y=787 bottom=832. Evidence: `strict-c-town-1280.png`, `strict-c-recapture.json`.

11. **Town 390 dock covers Clinic and Gym.** Those rows sit at y=787 bottom=831. Dock top is 787. Evidence: `strict-c-town-390.png`, `strict-c-hubtown.json`.

12. **Pixels Year 1280 shears the last selected-day action and the colour legend.** `Open Town check-in` sits at y=795 bottom=839. `Less` / `More` / `Trip day` sit at y=793. Evidence: `strict-c-pixels-1280.png`, `strict-c-finish.json`.

13. **Media Library cover spines fracture titles.** Live covers wrap `Synthetic book 179` as `Synthe` / `tic book`. The same wrap is measured at 43×44 with `scrollHeight` past the cover. Evidence: `strict-c-media-library-1280.png`, `strict-c-media-library-390.png`, `strict-c-hubtown.json`.

14. **Login skip Enter leaves Sign in.** First Tab focuses `Skip to content` (`#login-main`) and reveals it. Enter then opens `http://127.0.0.1:4210/#login-main` on the public home, heading `Vivek Panchagnula`. Evidence: `strict-c-login-skip-1280.png`, `strict-c-login-skip-enter-1280.png`, `strict-c-recapture.json`.

15. **Login 1280 is not a 400px reading column.** `.auth-layout` is 880px wide. `.login-panel` is 400px. The sign-in view is a two-column lockup. Evidence: `strict-c-login-1280.png`, `strict-c-finish.json`.

## Held rows

- Hub settled on `Thursday, October 29` in 346ms at 1280. Phone cold first paint showed `Checking dates…` at 144ms and settled at 330ms. Shoreline height 64px. Cut 10×11 under `29 Thu`. `Open in Pixels` href `/pixels/day?date=2026-10-28`.
- Hub Check in posted and showed Undo. Phone habits sit above Up next.
- Finance Home published `$0.00` and `$0.00 holdings + $0.00 other assets − $0.00 debts = $0.00`. Quote date none. Refresh prices present. 390 Previous day / Next day / `No posted rows on this day.` sit above dock top 787. 390 tabs occupy two rows; Calendar is fully on canvas.
- Travel Plan opens with Destination city, Departure date, and Return date ready to type. After Lisbon and `2026-10-29`–`2026-11-02`, the form shows `Thu, Oct 29`, `Mon, Nov 2`, and one range line `Oct 29 – Nov 2 · 4 nights`.
- Media Now shows a visible `Now` heading. `Nothing in progress` is honest for this fixture.
- Media Library heading is visible. 1280 Synthetic book 177 ends at y=774.
- Media detail offers half-point ratings from 0 to 10. Selecting 0.5 sets the radio checked and shows Unsaved changes. Save changes stays in the 1280 and 390 first viewports. 390 ratings 0–10 clear the dock.
- Town map is a readable district: 1280 856×300, 390 366×176. Phone shows `4 of 6 checked` and the next habit.
- Clinic leads with Add weight, Weight, Measured on `2026-10-29`, `Thursday, 29 October 2026`, Pounds / Kilograms, and `No weight yet.` The weight dialog accepts `168.4` without saving. Phone Save and Cancel stay visible. Explore room and Clinic records clear the dock.
- Pixels Year 1280 places the year field beside `Thu, Oct 29, 2026`. Phone shows the year orientation, then October with 49×52 day targets and day 29 selected.
- Settings index shows current values. 390 Notes ends at y=773, dock top 787.
- Login first Tab reveals Skip to content. Phone account menu includes Lock.
- Native `.btn` count on the measured private screens and login was 0.

## Evidence

JSON: `strict-c.json`, `strict-c-live.json`, `strict-c-recapture.json`, `strict-c-finish.json`, `strict-c-probe.json`, `strict-c-hubtown.json`.

PNG frames use the `strict-c-` prefix in this folder, including Hub, Finance, Travel, Plan, Media, Town, Clinic, Pixels, Settings, and login skip captures named in the defects and held rows.
