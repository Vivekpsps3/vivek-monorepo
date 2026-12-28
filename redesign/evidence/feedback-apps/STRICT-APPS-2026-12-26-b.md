# Strict consuming-screen review — 26 December 2026 (b)

Worktree `/home/vivek/Deployments/vivek-visual-redesign`. Live `http://127.0.0.1:4210`. Town fixture `today` is `2026-10-29`, habits `4 of 6`. No seed was applied. Vault unlocked with the disposable passphrase. Finance Home was judged only after net worth published `$0.00`.

Native `.btn` count on the recaptured private screens and login was `0`.

## Confirmed defects

1. **Hub 1280 stays on loading.** After 45s the page heading is still `Checking dates…`. There is no Check in, no civil date, and no week ruler. Evidence: `strict-b-live-hub-45s-1280.png`.

2. **Hub 1280 type role.** `Checking dates…` is set in Source Serif 4 40px / 550, the date-or-title role. Evidence: live computed style on `h1`.

3. **Finance Home uses December while Town today is 29 October.** After unlock, Home publishes `$0.00` and then December / Dec 25 / `12/01/2026`–`12/31/2026`. Hub, Clinic, and Pixels publish 29 October. Evidence: `strict-b-live-finance-1280.png`, `strict-b-live-finance-390.png`.

4. **Finance 390 tabs wrap onto three rows.** Home, Accounts, Holdings, Activity, Calendar, Bills, Pay, Planning, and Imports occupy three rows above the balance sheet. Evidence: `strict-b-live-finance-390.png`.

5. **Finance 390 dock covers the Dec 25 inspector.** Previous day, Next day, and `No posted rows on this day.` sit under Hub / Apps / Add / Find / Sections. Evidence: `strict-b-live-finance-390.png`.

6. **Town 1280 shears the last Buildings rows and Travel XP.** Hall, Terminal, and `Travel · +0/15 XP today` are cut at the frame. Evidence: `strict-b-live-town-1280.png`.

7. **Town 390 dock shears Library and Theater.** Those building rows sit on the dock. Evidence: `strict-b-live-town-390.png`.

8. **Clinic 390 dock shears Explore room and Clinic records.** Evidence: `strict-b-live-clinic-390.png`.

9. **Pixels 390 year crop is an unreadable strip.** Month labels are clipped. The day sheet covers the October month. Evidence: `strict-b-live-pixels-390.png`.

10. **Pixels 390 dock shears the selected-day habit row.** `Town check-in · Synthetic habit 3` sits on the dock. Evidence: `strict-b-live-pixels-390.png`.

11. **Pixels 1280 shears the last selected-day record.** `Checked in 2026-10-29` is cut at the frame. Evidence: `strict-b-live-pixels-1280.png`.

12. **Travel 1280 shears the next past trip.** `Oct 12–20, 2026` is cut at the frame. Evidence: `strict-b-live-travel-1280.png`.

13. **Travel 390 first view shows the tail of Past.** With scroll at 0, the phone list opens on `Oct 12–20, 2026` and `Nov 5–10, 2026`, then `Show all 21 past trips`. Desktop opens on `Jan 30–Feb 4, 2026`. Evidence: `strict-b-live3-travel-390.png`, `strict-b-live-travel-1280.png`.

14. **Travel Plan publishes the same range twice.** After destination Lisbon and dates `2026-10-29` to `2026-11-02`, both 1280 and 390 show `Oct 29 – Nov 2 · 4 nights` and `Oct 29 – Nov 2, 2026`. Evidence: `strict-b-live3-plan-filled-1280.png`, `strict-b-live3-plan-filled-scroll-390.png`.

15. **Travel Plan dates omit the resolved civil day.** Departure and Return show only the native `mm/dd/yyyy` control. After fill they still show no weekday civil line. Evidence: `strict-b-live3-plan-open-1280.png`, `strict-b-live3-plan-filled-1280.png`.

16. **Travel Plan 390 covers Return date.** On open, Return date sits under Save trip / Save draft / Cancel. Evidence: `strict-b-live3-plan-open-390.png`.

17. **Media Now has no visible page heading and ends in a large empty field.** The fixture has nothing in progress. The page shows two empty sentences, then unused ground to the frame. Evidence: `strict-b-live-media-now-1280.png`, `strict-b-live-media-now-390.png`.

18. **Media Library hides the page heading and shears the next row.** 1280 cuts the book after Synthetic book 177. 390 dock covers Synthetic book 176. Evidence: `strict-b-live-media-library-1280.png`, `strict-b-live-media-library-390.png`.

19. **Settings 390 dock covers Calendar subscriptions.** Flight schedules is the last fully visible row. Evidence: `strict-b-live-settings-390.png`.

20. **Settings Appearance 390 puts Dark on the dock.** Town crop, sample field, and sample table are below the first viewport. Evidence: `strict-b-live-settings-appearance-390.png`.

21. **Settings Appearance 1280 shears the sample ledger header.** Evidence: `strict-b-live-settings-appearance-1280.png`.

22. **Settings Notes Date is empty and has no resolved civil day.** Vault directory and Daily folder are also empty. Notes 390 dock shears Open date. Evidence: `strict-b-live-settings-notes-1280.png`, `strict-b-live-settings-notes-390.png`.

23. **Login 1280 is a two-column lockup with a large empty field below.** Sign in is visible. The composition is not a 400px reading column. Evidence: `strict-b-live-login-1280.png`.
