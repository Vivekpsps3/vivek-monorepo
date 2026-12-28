# Strict consuming-screen review — 28 December 2026 (e)

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `http://127.0.0.1:4210`. API `http://127.0.0.1:8000`. Browser timezone UTC. Browser civil day `2026-12-28`. Town fixture `today` is `2026-10-29`, habits `4 of 6`. `/api/auth/me` returned 200. The fixture was not reset. Hub was judged only after the edition settled on `Thursday, October 29`. Finance Home was judged only after net worth published `$4,200.00`. Vault opened from `/finance/vault/unlock` with `#vault-passphrase` and the Unlock submit.

Live figures used below are only what the screens published: net worth `$4,200.00`, holdings `$0.00`, other assets `$4,200.00`, debts `$0.00`, Health `No weight yet.`, Travel no upcoming trip, Media 180 saved items, Town `4 of 6` on `2026-10-29`, Pixels Active days `308`, Longest run `302`, Trip days `33`. No figures were invented.

Judgement: MASTERPLAN sections 3–11, confirmed only from live measurement. Finance and Travel civil days follow the browser date `2026-12-28`. That split from Town today was recorded and not scored.

## Verdict

**FAIL.**

## Previous defects 1–15

1. **Held. Not scored.** After unlock, Finance Home publishes `$4,200.00`, then `December`, `Dec 28`, From `2026-12-01`, Through `2026-12-31`, and `Spending rose $18.40 vs Nov 1–28.` Hub, Clinic, and Pixels publish 29 October. Evidence: `strict-e-finance-1280.png`, `strict-e-finance-390.png`, `strict-e.json`.

2. **Held.** From shows `Tuesday, 1 December 2026`. Through shows `Thursday, 31 December 2026`. Evidence: `strict-e-finance-1280.png`, `strict-e.json`.

3. **Held.** Before Check in on named `Synthetic habit 1`: `4 of 6 habits done today` and `Longest streak: 4-day streak`. After Check in: `5 of 6` and `5-day streak`. After `Undo Synthetic habit 1`: `4 of 6` and `Longest streak: 4-day streak`. `/api/town/summary` then reports `today` `2026-10-29`, `today_done` 4 and `longest_streak` 4. Evidence: `strict-e-hub-checkin-1280.png`, `strict-e-hub-after-undo-1280.png`, `strict-e-probe.json`.

4. **Held.** Hub 1280 `Terraria-on-Sea` sits at y=673 bottom=702. `Lv 10 · Max` sits at y=718 bottom=742. `Longest streak: 4-day streak` sits at y=766 bottom=790 on the 800px frame. Evidence: `strict-e-hub-1280.png`, `strict-e.json`.

5. **Held.** Hub 390 `Plan a trip` sits at y=528 bottom=572. Dock top is 787. Evidence: `strict-e-hub-390.png`, `strict-e.json`.

6. **Held.** Travel 1280 `Show all 21 past trips` sits at y=580 bottom=624. Evidence: `strict-e-travel-1280.png`, `strict-e.json`.

7. **Held.** Travel 1280 and Travel 390 both open Past on `Jan 1 – 6, 2023`. Evidence: `strict-e-travel-1280.png`, `strict-e-travel-390.png`.

8. **Held. Not scored.** Cards print `1457 days ago`, `1382 days ago`, `1307 days ago`, and `1232 days ago`. Those ages follow the browser civil day `2026-12-28`. Evidence: `strict-e-travel-1280.png`, `strict-e-travel-390.png`.

9. **Held.** Travel Plan 390 Return date input sits at y=484 bottom=536. Save trip, Save draft, and Cancel sit at y=780. Evidence: `strict-e-plan-open-390.png`, `strict-e.json`.

10. **Held.** Town 1280 Music bar and Arcade sit at y=566 bottom=586. Last habit row `Synthetic habit 5` sits at y=754 bottom=774. Evidence: `strict-e-town-1280.png`, `strict-e.json`.

11. **Changed.** Town 390 Clinic and Gym no longer sit in the first view. The last visible row is `Discoveries` at y=759 bottom=803. Dock top is 787. Evidence: `strict-e-town-390.png`, `strict-e-crop-town-390.png`, `strict-e-probe.json`.

12. **Held.** Pixels Year 1280 `Open Town check-in · Synthetic habit 2` sits at y=747 bottom=791. `Less` / `More` / `Trip day` sit at y=681 bottom=702. Evidence: `strict-e-pixels-1280.png`, `strict-e.json`.

13. **Regressed.** Cover `.art-title` for `Synthetic book 179` is 1×1 with `scrollHeight` 72. Zoom shows clipped `Sy` and `Co` fragments on the cover. Evidence: `strict-e-media-cover-1280.png`, `strict-e-media-cover-390.png`, `strict-e-media-library-1280.png`.

14. **Held.** First Tab focuses `Skip to content` with href `/auth/login#login-main`. Enter stays on `http://127.0.0.1:4210/auth/login`, heading `Sign in`, focus `#login-main`. Phone Enter does the same. Evidence: `strict-e-login-skip-1280.png`, `strict-e-login-skip-enter-1280.png`, `strict-e-login-skip-enter-390.png`, `strict-e.json`.

15. **Held.** Login 1280 `.auth-layout` is 400px wide. `.login-panel` is 400px. The sign-in view is one reading column. Evidence: `strict-e-login-1280.png`, `strict-e.json`.

## Recheck of d new defects

1. **Fixed.** Travel Plan opens at `/travel/trips/new` with Manual selected. Destination city, Departure date, and Return date are ready to type at 1280 and 390. Evidence: `strict-e-plan-open-1280.png`, `strict-e-plan-open-390.png`, `strict-e.json`.

2. **Fixed.** Pixels Year 390 shows the year overview, then October. Month select is `October`. 31 day targets measure at least 48.84px. Day 29 is selected. Evidence: `strict-e-pixels-390.png`, `strict-e-pixels-390-october.png`, `strict-e.json`, `strict-e-probe.json`.

3. **Held.** Media Library 390 `Synthetic book 177` ends at y=779. The next row `Synthetic book 176` starts at y=779. Dock top is 787. The crop shows the next cover sliver under the dock. Evidence: `strict-e-media-library-390.png`, `strict-e-crop-media-library-390.png`, `strict-e-probe.json`.

4. **Fixed.** Media detail 390 first view ends on Unit. Rating sits at y=789, below dock top 787, and is not visible. Evidence: `strict-e-media-detail-390.png`, `strict-e-crop-media-detail-390.png`, `strict-e-probe.json`.

5. **Not scored as a first-viewport miss.** Save changes sits at y=1189 bottom=1233 at 1280 and y=1485 bottom=1529 at 390. Field order holds: note y=258, progress y=439, rating y=569, tags y=772, history y=922, Save y=1189. Evidence: `strict-e-media-detail-1280.png`, `strict-e-media-detail-scrolled-1280.png`, `strict-e.json`.

6. **Fixed.** Hub 390 `Nothing scheduled through Sunday` sits at y=588 bottom=620. Dock top is 787. Evidence: `strict-e-hub-390.png`, `strict-e.json`.

7. **Fixed.** Pixels Year 1280 selected-day card ends on `1 more named records`. Legend sits at y=681 bottom=702. Evidence: `strict-e-pixels-1280.png`, `strict-e.json`.

## New confirmed defects

1. **Town 390 dock shears Discoveries.** The summary sits at y=759 bottom=803. Dock top is 787. The crop shows the row meeting the dock. Evidence: `strict-e-town-390.png`, `strict-e-crop-town-390.png`, `strict-e-probe.json`.

2. **Media Library 390 shears the next row under the dock.** `Synthetic book 176` sits at y=779 bottom=889. Dock top is 787. Evidence: `strict-e-media-library-390.png`, `strict-e-crop-media-library-390.png`, `strict-e-probe.json`.

3. **Media Library cover titles are clipped.** Zoom shows `Sy` and `Co` fragments on the cover. `.art-title` measures 1×1 with `scrollHeight` 72. Evidence: `strict-e-media-cover-1280.png`, `strict-e-media-cover-390.png`, `strict-e-media-library-1280.png`.

4. **Media detail 390 editing dock does not own Save.** Progress is focused. The dock still reads Hub, Apps, Add, Find, Sections. Evidence: `strict-e-media-detail-progress-focus-390.png`, `strict-e-media-detail-progress-typed-390.png`, `strict-e-probe.json`.

5. **Clinic 390 Add weight clips the Weight field.** Weight sits at y=569 bottom=619. Save sits at y=603 bottom=647. The crop shows only the top edge of the field. Evidence: `strict-e-clinic-weight-390.png`, `strict-e-crop-clinic-weight-390.png`, `strict-e-probe.json`.

## Held rows

- Hub settled on `Thursday, October 29`. Shoreline height 64px. Cut 10×11. `Open in Pixels` href `/pixels/day?date=2026-10-28`.
- Hub Check in posted on named `Synthetic habit 1` and showed `Undo Synthetic habit 1`. Phone habits sit above Up next.
- Finance Home published `$4,200.00` and `$0.00 holdings + $4,200.00 other assets − $0.00 debts = $4,200.00 net worth.` Quote date none. Refresh prices present. 390 Previous day / Next day / `No posted rows on this day.` sit above dock top 787. 390 tabs occupy two rows; Calendar is fully on canvas.
- Travel Plan opens with Destination city, Departure date, and Return date ready to type. After Lisbon and `2026-10-29`–`2026-11-02`, the form shows `Thu, Oct 29`, `Mon, Nov 2`, and `Oct 29 – Nov 2 · 4 nights`.
- Media Now shows a visible `Now` heading. `Nothing in progress` is honest for this fixture.
- Media Library heading is visible. 1280 Synthetic book 177 Completed clears the 800px frame.
- Media detail keeps note, progress, rating, tags, history, Save. Half-point ratings from 0 to 10 are present. Selecting 0.5 marks unsaved state.
- Town map is a readable district. Phone shows `4 of 6 checked` and `Next: Synthetic habit 1`.
- Clinic leads with Add weight, Measured on `10/29/2026`, `Thursday, 29 October 2026`, Pounds / Kilograms, and `No weight yet.` The 1280 weight dialog accepts `168.4` without saving. Explore room and Clinic records clear the dock.
- Pixels Year 1280 places the year field beside `Thu, Oct 29, 2026`. Phone shows the year orientation, then October with day targets at least 48.84px and day 29 selected. Habit 2 on the phone day sheet clears dock top 787.
- Settings index shows current values. 390 Notes bottom 751 clears dock top 787.
- Login first Tab reveals Skip to content. Phone account menu includes Lock.
- Native `.btn` count on the measured private screens and login was 0.

## Evidence

JSON: `strict-e.json`, `strict-e-probe.json`, `strict-e-summary.json`.

PNG frames use the `strict-e-` prefix in this folder, including Hub, Finance, Travel, Plan, Media, Town, Clinic, Pixels, Settings, and login skip captures named in the defects and held rows. Bottom crops use the `strict-e-crop-` prefix.
