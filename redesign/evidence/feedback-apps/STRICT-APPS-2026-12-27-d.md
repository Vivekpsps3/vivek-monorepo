# Strict consuming-screen review — 27 December 2026 (d)

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `http://127.0.0.1:4210`. API `http://127.0.0.1:8000`. Browser timezone UTC. Browser civil day `2026-12-27`. Town fixture `today` is `2026-10-29`, habits `4 of 6`. `/api/auth/me` returned 200. The fixture was not reset. Hub was judged only after the edition settled on `Thursday, October 29`. Finance Home was judged only after net worth published `$0.00`. Vault opened from `/finance/vault/unlock` with `#vault-passphrase` and the Unlock submit.

Live figures used below are only what the screens published: net worth `$0.00`, holdings `$0.00`, other assets `$0.00`, debts `$0.00`, Health `No weight yet.`, Travel no upcoming trip, Media 180 saved items, Town `4 of 6` on `2026-10-29`, Pixels Active days `308`, Longest run `302`, Trip days `33`. No figures were invented.

Judgement: MASTERPLAN sections 3–11, confirmed only from live measurement. Finance and Travel civil days follow the browser date `2026-12-27`. That split from Town today was recorded and not scored.

## Verdict

**FAIL.**

## Previous defects 1–15

1. **Held. Not scored.** After unlock, Finance Home publishes `$0.00`, then `December`, `Dec 27`, From `2026-12-01`, Through `2026-12-31`, and `Spending rose $0.00 vs Nov 1–27.` Hub, Clinic, and Pixels publish 29 October. Evidence: `strict-d-finance-1280.png`, `strict-d-finance-390.png`, `strict-d.json`.

2. **Held.** From shows `Tuesday, 1 December 2026`. Through shows `Thursday, 31 December 2026`. Evidence: `strict-d-finance-1280.png`, `strict-d.json`.

3. **Held.** Before Check in on named `Synthetic habit 1`: `4 of 6 habits done today` and `Longest streak: 4-day streak`. After Check in: `5 of 6` and `5-day streak`. After `Undo Synthetic habit 1`: `4 of 6` and `Longest streak: 4-day streak`. `/api/town/summary` then reports `today_done` 4 and `longest_streak` 4. Evidence: `strict-d-hub-checkin-1280.png`, `strict-d-hub-after-undo-1280.png`, `strict-d.json`.

4. **Held.** Hub 1280 `Terraria-on-Sea` sits at y=673 bottom=702. `Lv 10 · Max` sits at y=718 bottom=742. `Longest streak: 4-day streak` sits at y=766 bottom=790 on the 800px frame. Evidence: `strict-d-hub-1280.png`, `strict-d.json`.

5. **Held.** Hub 390 `Plan a trip` sits at y=709 bottom=753. Dock top is 787. Evidence: `strict-d-hub-390.png`, `strict-d-probe.json`.

6. **Held.** Travel 1280 `Show all 21 past trips` sits at y=580 bottom=624. Evidence: `strict-d-travel-1280.png`, `strict-d.json`.

7. **Held.** Travel 1280 and Travel 390 both open Past on `Jan 1 – 6, 2023`. Evidence: `strict-d-travel-1280.png`, `strict-d-travel-390.png`.

8. **Held. Not scored.** Cards print `1456 days ago`, `1381 days ago`, `1306 days ago`, and `1231 days ago`. Those ages follow the browser civil day `2026-12-27`. Evidence: `strict-d-travel-1280.png`, `strict-d-travel-390.png`.

9. **Held.** After Manual, Travel Plan 390 Return date input sits at y=539 bottom=591. Save trip, Save draft, and Cancel sit at y=780. Evidence: `strict-d-plan-manual-390.png`, `strict-d.json`.

10. **Held.** Town 1280 Music bar and Arcade sit at y=548 bottom=568. Last habit rows sit at y=744 bottom=764. Evidence: `strict-d-town-1280.png`, `strict-d.json`.

11. **Held.** Town 390 Clinic and Gym sit at y=655 bottom=675. Dock top is 787. Evidence: `strict-d-town-390.png`, `strict-d-probe.json`.

12. **Held.** Pixels Year 1280 `Open Town check-in` sits at y=751 bottom=795. `Less` / `More` / `Trip day` sit at y=737 bottom=758. Evidence: `strict-d-pixels-1280.png`, `strict-d.json`, `strict-d-probe.json`.

13. **Held.** Cover `.art-title` for `Synthetic book 179` is 67×21 at 8px and wraps as `Synthetic book` / `179`. Zoom shows the same two lines. Evidence: `strict-d-media-cover-1280.png`, `strict-d-media-cover-390.png`, `strict-d-media-library-1280.png`.

14. **Held.** First Tab focuses `Skip to content` with href `/auth/login#login-main`. Enter stays on `http://127.0.0.1:4210/auth/login`, heading `Sign in`, focus `#login-main`. Phone Enter does the same. Evidence: `strict-d-login-skip-1280.png`, `strict-d-login-skip-enter-1280.png`, `strict-d-login-skip-enter-390.png`, `strict-d.json`.

15. **Held.** Login 1280 `.auth-layout` is 400px wide. `.login-panel` is 400px. The sign-in view is one reading column. Evidence: `strict-d-login-1280.png`, `strict-d.json`.

## New confirmed defects

1. **Travel Plan opens without destination and dates ready to type.** On open at 1280 and 390, Flight/date, Calendar booking, and Manual are all unchecked. `#city-0`, Departure date, and Return date are absent. The help line reads `Choose a flight and date, a calendar booking, or dates you already know.` Evidence: `strict-d-plan-open-1280.png`, `strict-d-plan-open-390.png`, `strict-d.json`.

2. **Pixels Year 390 does not show the October month.** The first phone view shows the year orientation and a `Month view` placeholder. October day targets are absent. After October is chosen, day targets measure 49×52 and day 29 is selected. Evidence: `strict-d-pixels-390.png`, `strict-d-pixels-390-october.png`, `strict-d-probe.json`.

3. **Media Library 390 shears the last visible row under the dock.** `Synthetic book 177` row sits at y=694 bottom=819. Dock top is 787. Evidence: `strict-d-media-library-390.png`, `strict-d-probe.json`.

4. **Media detail 390 shears Rating under the dock.** `Rating` sits at y=773 bottom=794. Ratings `0` through `2.5` sit at y=800 bottom=844. Dock top is 787. Evidence: `strict-d-media-detail-390.png`, `strict-d-probe.json`.

5. **Media detail does not keep Save changes in the first viewport.** At 1280, Save changes sits at y=1225 bottom=1269. At 390, it sits at y=1450 bottom=1494. Selecting `0.5` marks `0.5 out of 10` and shows unsaved state; Save remains at y=1225. Evidence: `strict-d-media-detail-1280.png`, `strict-d-media-detail-half-1280.png`, `strict-d-probe.json`.

6. **Hub 390 dock shears the free-day line.** `Nothing scheduled through Saturday` sits at y=769 bottom=793. Dock top is 787. Evidence: `strict-d-hub-390.png`, `strict-d-probe.json`.

7. **Pixels Year 1280 shears the last selected-day card.** The card `Town check-in · Synthetic habit 2` sits at y=686 bottom=804 on the 800px frame. Evidence: `strict-d-pixels-1280.png`, `strict-d-probe.json`.

## Held rows

- Hub settled on `Thursday, October 29` in 343ms at 1280. Phone settled in 214ms. Shoreline height 64px. Cut 10×11. `Open in Pixels` href `/pixels/day?date=2026-10-28`.
- Hub Check in posted on named `Synthetic habit 1` and showed `Undo Synthetic habit 1`. Phone habits sit above Up next.
- Finance Home published `$0.00` and `$0.00 holdings + $0.00 other assets − $0.00 debts = $0.00 net worth.` Quote date none. Refresh prices present. 390 Previous day / Next day / `No posted rows on this day.` sit above dock top 787. 390 tabs occupy two rows; Calendar is fully on canvas.
- Travel Plan, after Manual, opens with Destination city, Departure date, and Return date ready to type. After Lisbon and `2026-10-29`–`2026-11-02`, the form shows `Thu, Oct 29`, `Mon, Nov 2`, and `Oct 29 – Nov 2 · 4 nights`.
- Media Now shows a visible `Now` heading. `Nothing in progress` is honest for this fixture.
- Media Library heading is visible. Cover titles wrap on a second line.
- Media detail offers half-point ratings from 0 to 10.
- Town map is a readable district. Phone shows `4 of 6 checked` and `Next: Synthetic habit 1`.
- Clinic leads with Add weight, Measured on `10/29/2026`, `Thursday, 29 October 2026`, Pounds / Kilograms, and `No weight yet.` The weight dialog accepts `168.4` without saving. Phone Save and Cancel stay visible. Explore room and Clinic records clear the dock.
- Pixels Year 1280 places the year field beside `Thu, Oct 29, 2026`.
- Settings index shows current values. 390 Notes bottom 774 clears dock top 787.
- Login first Tab reveals Skip to content. Phone account menu includes Lock.
- Native `.btn` count on the measured private screens and login was 0.

## Evidence

JSON: `strict-d.json`, `strict-d-probe.json`, `strict-d-summary.json`.

PNG frames use the `strict-d-` prefix in this folder, including Hub, Finance, Travel, Plan, Media, Town, Clinic, Pixels, Settings, and login skip captures named in the defects and held rows.
