# Visual design audit

Agent 3 — visual design audit of the Vivek suite. Observations come from a live local run with synthetic data. No production code was changed.

## Method and environment

- Repository served from the production bundle at `dist/web/browser`.
- Isolated e2e harness: `PYTHONPATH` set, `tests/e2e/server.py --suite town --port 8873`.
- Origin: `http://127.0.0.1:8873`. Frontend and API share this port.
- Synthetic identity: `synthetic` / Synthetic User. The town harness auto-issues a session cookie on HTML responses.
- Seeds: `town-rich` (six habits, 180 completed books, 21 trips, 60 concepts, plus Dune, Synthetic Pier Series, Harbor Film, Tide Game, Quay Quartet), `town-empty`, `pixels-empty`, `pixels-facts`.
- Finance unlock used the Playwright helper `syntheticVault` with synthetic balances, holdings, bills, pay, and December 2026 activity. The town harness itself has no vault, so `/finance` without the helper lands on vault setup.
- Browser automation: Playwright Chromium. Viewports: desktop **1280×800**, mobile **390×844**. Most captures are viewport shots in light theme; selected screens also in dark.
- Live inspection: dedicated browser tab on `http://127.0.0.1:8873` for public Home, Hub, Town map, Media Now, Finance vault setup, Travel trips, Pixels Year, Settings index, Library Study, and locked Clinic.
- Date of capture: 25 December 2026. Town clock in this harness is 29 October 2026, so some Media/Travel/Pixels “today” labels follow that clock while Finance and Hub follow the real December date.
- Previous set `visual-*.png` was left intact. This pass wrote a complete new set `visual2-*.png`.

### Reachable

Public Home, Work, About, encryption demo (`/secrets`); sign-in and signup; Hub, agenda, Quick add, help, account menu; Settings index and every settings section (Account, Profile, Finance, API keys, Appearance, Game, Travel time off, Flight schedules, Calendar subscriptions, Photos, Notes); Town map and rooms (Home living/study/bedroom/courtyard, Reading Hall, Hall, Hall journal, quests, residents, discoveries, workshop, keepsakes, Memory Shelves, Harbor Rhythm, clinic, gym, weekly review); Library Study at `/town/library/study`; Pixels Year, Life, Photos, Day; Travel trips, trip detail, Terminal, Memories, Calendar, PTO, Plan a trip; Media Now, Movies, Series, Books, Music, Games, All items, item detail, Search, Calendar, Add; Search dialog and results; mobile app switcher and Finance mobile nav; Finance vault setup, unlock form, empty Home, seeded Home, Accounts, Holdings, hall, gallery, study, Activity (December and October), Calendar, Imports, Bills, Pay, Planning and each planning tool; locked and unlocked Clinic/Gym; empty states for Town, Hub, Travel, Media Now, Pixels Year and Life.

### Not fully reachable

- `/hub/admin`: synthetic user is not admin. The capture redirected to the public Home (`visual2-hub-admin-*.png`).
- Standalone World: `/town/world` redirects to the Town map (`visual2-world-legacy-*.png`). Concepts live in Library Study.
- `/health` and `/clinic` return JSON 404. Clinic and Gym live at `/town/clinic` and `/town/gym`.
- `/town/study` and `/library/study` return JSON 404. Study lives at `/town/library/study`.
- `/workspace` and `/demo` return JSON 404. Workspace is `/hub`; Demo is `/secrets`.
- Live Immich photos, Obsidian notes, TMDB/RAWG artwork, and FlightAware lookups: provider keys are stripped in the e2e harness. Photos, Notes, Media Search, and Terminal show disconnected or empty provider states.
- Health Clinic/Gym interiors stay gated until a Finance vault exists. Locked captures: `visual2-town-clinic-*.png`, `visual2-town-gym-*.png`. Unlocked interiors: `visual2-town-clinic-vault-*.png`, `visual2-town-gym-vault-*.png`.
- Loading skeletons: not held long enough to capture as a dedicated state.
- Habit-check toast: recapture ran after habits were already checked, so `visual2-town-habit-toast-desktop.png` is the Town map with all habits checked. A level-up toast did appear on dark Town (`visual2-town-dark-desktop.png`).
- Plan a trip Manual form: the mode picker was captured (`visual2-travel-new-trip-*.png`). The Manual date form after choosing that mode was not photographed.
- `visual2-finance-vault-unlock-*.png` landed on Create vault because the town harness had no vault yet. The actual Unlock form is `visual2-finance-vault-unlock-form-*.png`.
- `visual2-finance-holdings-dark-desktop.png` stayed in light theme.
- `visual2-finance-activity-all-*.png` opened October, so a true All-months ledger was not photographed. December and October month views are captured.

## Visual identity summary

The suite has a real identity: warm ivory paper, navy ink, sea-glass teal actions, brass and coral accents, and a night palette of navy surfaces with ivory type. Public pages use a large editorial serif for the name and page titles. The private workspace uses a compact sans shell, teal underlines for the current app, and card stacks with rounded corners.

Town and Pixels carry the strongest illustration language: isometric harbor map, room cutaways, and a year of teal day-squares. Finance is the most typographically serious surface: tabular money, split net-worth figures, and dense tables. Travel and Media sit between those poles and often fall back to generic cards, placeholder covers, and repeated empty-state copy.

Public editorial pages, Finance ledgers, Town illustration, and Media utility chrome share tokens and differ sharply in craft. The suite reads as a related family of screens with uneven finish across domains.

## Per-screen observations

### Public site

**Home** — `visual2-public-home-desktop.png`, `visual2-public-home-mobile.png`, `visual2-public-home-dark-desktop.png`, `visual2-public-home-alias-*.png`

Strongest public composition. Large navy serif name, quiet role line, teal text links, hairline rules, and a two-column selected-work list. Mobile stacks the name onto two lines and keeps the theme control in the header. Dark mode keeps the same hierarchy with ivory type on navy. Live visit matched the capture. This page feels authored.

**Work / About** — `visual2-public-work-*.png`, `visual2-public-about-*.png`

Same editorial system. Work uses a three-column case layout that stays readable. About is a long résumé; hierarchy is clear, density is appropriate. Mobile About remains a single readable column. Work on mobile drops the three-column split and reads as stacked cases.

**Encryption demo** — `visual2-public-secrets-*.png`

Sparse and consistent with the public kit. Large empty field, one primary action. Fine as a demo; visually quiet.

**Skip to content** — `visual2-public-skip-focus-desktop.png`

Focus reveals a navy pill with a teal outline over the header. Clear and on-token.

**Unknown URL** — `visual2-public-404-desktop.png`, `visual2-public-404-mobile.png`

`/unknown-page` renders raw JSON `{"detail":"Not found"}` with the browser’s Pretty-print checkbox. No site chrome, no recovery link. This is the weakest public screen.

### Auth

**Sign in / Create account** — `visual2-auth-login-*.png`, `visual2-auth-signup-*.png`, `visual2-auth-login-show-desktop.png`

Centered ivory card on the paper background. Labels, helper text, Show control, and teal primary button are consistent. Desktop Sign in leaves a lot of empty canvas, which is acceptable for a gate. Mobile Sign in is well proportioned; the primary button goes full width. Signup is a longer form with the same card language. Show flips to Hide when the passphrase is revealed.

### Hub and shell

**Hub** — `visual2-hub-desktop.png`, `visual2-hub-mobile.png`, `visual2-hub-dark-*.png`, `visual2-hub-empty-*.png`

Greeting, date, Quick add, Up next, Shortcuts, and domain cards form a clear dashboard. Shortcuts sit on a pale mint panel that distinguishes them from ivory cards. Dark Hub is one of the best night screens: navy cards, mint filter chips, brass/coral card edges. Mobile stacks Up next above Shortcuts; the greeting wraps to two lines. Filter label “Filter” sits tight against the Travel/Media chips on desktop. Empty Hub keeps the same structure with locked Finance and no upcoming events. Live Hub matched the capture.

**Agenda** — `visual2-hub-agenda-*.png`

Month grid is sparse and readable. Empty December state plus Plan a trip is honest. Calendar day cells have little visual weight compared with Finance Calendar. Mobile stacks Previous month / Next month and leaves the grid readable.

**Search** — `visual2-search-dialog-*.png`, `visual2-search-results-desktop.png`

Dialog is a focused card with a teal focus ring. Results group under TRAVEL with dates on the right. Mobile search is a bottom sheet. Result rows are plain text; domain color beyond the group label is thin. The last visible row is clipped at the dialog edge.

**Account menu / app switcher** — `visual2-account-menu-desktop.png`, `visual2-app-switcher-mobile.png`

Account menu is a small two-item popover. Mobile switcher is a card of pill app buttons plus a section picker. Usable; visually plain.

**Quick add / keyboard help** — `visual2-hub-quick-add-desktop.png`, `visual2-hub-help-desktop.png`

Quick add is a small menu of underlined actions. “Record a measurement” and “Start or resume a workout” wrap onto two lines. Help is a compact dialog listing N, ?, and Ctrl/⌘ K.

**Mobile chrome** — `visual2-settings-mobile.png`, `visual2-settings-mobile-nav.png`

On Settings, the mobile header title is “Apps” with a chevron, so the current place is harder to read than on Hub or Finance.

### Settings

**Index** — `visual2-settings-desktop.png`, `visual2-settings-mobile.png`, `visual2-settings-dark-*.png`

Three grouped cards on a large empty canvas. Live visit matched. Dark Settings keeps the same grouping on navy.

**Account / Profile / API keys** — `visual2-settings-account-*.png`, `visual2-settings-profile-*.png`, `visual2-settings-keys-*.png`

Standard form cards. Account stacks name and username forms. Profile is a short birthday card. API keys is a longer form; desktop capture clips the Create a key card at the viewport bottom.

**Finance / Photos / Notes** — `visual2-settings-finance-*.png`, `visual2-settings-photos-*.png`, `visual2-settings-notes-*.png`

Locked Finance settings show a mint banner and Unlock. Photos and Notes, captured without a vault, say “Create a Finance vault before connecting…” and offer one primary button. Sparse and honest.

**Appearance / Game** — `visual2-settings-appearance-*.png`, `visual2-settings-game-*.png`

Appearance has Town season, a preview strip, and color-theme radios with small Aa chips. Game has Mute, a volume slider, and motion radios. The volume slider is default browser blue, which sits outside the teal/navy token set.

**Travel time off / Flight schedules / Calendars** — `visual2-settings-travel-*.png`, `visual2-settings-connections-*.png`, `visual2-settings-calendars-*.png`

Short forms. Save hours looks washed until the field is dirty. Flight schedules is one key field. Calendars is a compact subscribe form plus an empty list.

### Finance

**Vault setup / unlock** — `visual2-finance-vault-setup-*.png`, `visual2-finance-locked-*.png`, `visual2-finance-vault-unlock-form-*.png`

Create vault and Unlock share the auth card language. Live visit of vault setup matched. Unlock adds signed-in identity and a recovery warning. Mobile buttons go full width.

**Home** — `visual2-finance-home-*.png`, `visual2-finance-home-dark-*.png`, `visual2-finance-home-empty-*.png`

Tabular net worth `$25,536.00` and split figures are strong. Desktop Home then places a tall empty beige well with “Refresh prices” stranded in the middle, while December totals sit to the right. Mobile replaces that well with a compact Refresh prices button, which reads better. Dark Home keeps the empty well and, in that capture, showed a different vault snapshot (`$24,679.20`, December `−$22.40`). Empty Home is a First steps list with one filled primary action.

**Accounts** — `visual2-finance-have-*.png`

Net-worth banner, search, and asset table. Desktop is a clean ledger. Mobile stacks value labels and Edit/Delete under each row. Secondary links (Accounts hall, Treasury gallery, Planning study) wrap on mobile.

**Holdings** — `visual2-finance-holdings-*.png`, `visual2-finance-holdings-dark-desktop.png`

Desktop Price column collides with Unknown / No date badges and the Actions column. Shares values sit as lone digits. Mobile stacked rows are clearer: symbol, value, shares, gain, price, badges. Dark holdings capture stayed light.

**Hall / Gallery / Study** — `visual2-finance-hall-*.png`, `visual2-finance-gallery-*.png`, `visual2-finance-study-*.png`

Distinctive brass-bordered drawers and plaques with Hidden amounts. Hall is a short row of account cards on a taupe shelf. Gallery adds holdings plaques and a cashflow desk. Study is a bill calendar, pay drawer, and planning models. These rooms feel authored. Mobile stacks the drawers cleanly.

**Activity** — `visual2-finance-activity-*.png`, `visual2-finance-activity-december-*.png`, `visual2-finance-activity-october-*.png`

December is populated (Harbor Ferry `−$9.50`). October shows Boardwalk Market and a fuller month. Summary figures use coral for spent and teal for income. Category tools is an empty beige bar. Mobile stacks Add transaction / Import and pushes the ledger below the fold.

**Calendar** — `visual2-finance-calendar-*.png`

Strongest calendar in the suite. Day cells have weight, amounts sit in the cells, today is a teal disc. Mobile keeps the grid readable; amounts wrap inside small cells.

**Bills** — `visual2-finance-bills-*.png`, `visual2-finance-bills-hover-desktop.png`

Strong table: monthly/annual equivalents, Possibly overdue in amber, Autopay in mint, coral Delete. Hover capture looks the same as the resting table. Mobile turns rows into labeled cards.

**Pay** — `visual2-finance-pay-*.png`

Monthly income card, yearly pay strip, jobs table. Desktop Employer column wraps “Harbor Studio” and “Starting base”. Mobile stacks the income figures.

**Planning** — `visual2-finance-planning-*.png` and each tool

Index is a competent card grid plus current facts. Retirement, Debt, Projection, Simulation, Savings, and Stock research are form-and-result tools. Projection’s answer block is the clearest of the set. Simulation shows “Scenario ready”. Stock research titles a card “Command center”. Savings expected return displays `7.000000000000001`. Retirement and Savings repeat “Your current facts” under a second heading of the same name. Mobile stacks the planning cards into a single column.

**Imports** — `visual2-finance-imports-*.png`

Bank statements, empty receipt well, brokerage positions. The empty well is a large beige rectangle. Mobile wraps “Export activity CSV” onto two lines.

**Dialogs** — `visual2-finance-add-balance-desktop.png`, `visual2-finance-add-transaction-desktop.png`

Add asset is a clean modal with teal focus on Name. Add transaction is a denser two-column form. Trip select shows “Couldn’t load trips. You can save without a trip tag.”, which is a harness/vault artifact and still a visible error on the form.

### Travel

**Trips** — `visual2-travel-trips-*.png`, `visual2-travel-empty-*.png`, `visual2-travel-dark-*.png`

Past trips repeat one harbor drawing with a dashed Past stamp. Titles such as “Synthetic overlap or planned 2” and “No destination saved.” make the grid feel like a template. Live trips matched the capture. Empty Travel is a one-line prompt plus Plan a trip and Set up PTO. Dark trips keep the same cards on navy.

**Trip detail** — `visual2-travel-trip-detail-*.png`, `visual2-travel-trip-add-desktop.png`

Sparse: title, dates, Add, empty Destinations, itinerary day chips. Add opens a small menu: Transport, Activity, Destination, Parking, Reminder, Note, Cost.

**Plan a trip** — `visual2-travel-new-trip-*.png`

Three mode buttons and helper copy. The form stays hidden until a mode is chosen, so the first screen is mostly empty canvas. Mobile stacks Manual under the first two modes.

**Terminal** — `visual2-travel-terminal-*.png`

Room chips (Departure board, Booking desk, Itinerary table, Map room, Souvenir gallery) echo Town. Flight form is clear. “Plan as a new trip” looks disabled until a date is filled. Mobile wraps the chips onto three rows.

**Memories** — `visual2-travel-memories-*.png`

Labeled definition lists (DATES, PLACE, TOWN CREDIT) with a large Open button. Readable, visually plain. Mobile wraps titles and stacks the Open button.

**Calendar** — `visual2-travel-calendar-*.png`

Empty December with a centered “No trips this month” and New trip. Honest, sparse.

**PTO** — `visual2-travel-pto-*.png`

Long setup form: hours, date, earn cadence radios, credit radios, collapsed cap policy. Radio groups wrap on mobile. Competent form UI.

**Travel settings** — `visual2-travel-settings-*.png`

Same Travel time off form as Settings, without the Settings sidebar.

### Media

**Now** — `visual2-media-now-*.png`, `visual2-media-now-empty-*.png`, `visual2-media-dark-*.png`

In-progress cards are too narrow. “In progress” wraps as “In / progre / ss”. A stray vertical rule sits on the left of the content. Placeholder initials DU / SY stand in for covers. Live visit confirmed the wrap. Empty Now is a centered “Nothing saved yet” with a leftover vertical rule. Dark Now keeps the wrap.

**Library / All items** — `visual2-media-library-*.png`, `visual2-media-library-dark-*.png`

Card grid is more successful than Now. Cards still share identical “Synthetic book NNN” titles and SY initials. Dark library is a dense navy grid. Mobile stacks cards full width.

**Movies / Series / Books / Games / Music**

Movies poster corridor is a gray well with one wrapped poster (`visual2-media-movies-*.png`). Series uses a next-episode board and an empty seating diagram (`visual2-media-series-*.png`). Books “Covers and spines” still shows a thin spine strip beside a wide card (`visual2-media-books-*.png`). Games: “This cabinet is your Media library, not a Town minigame.” and a wrapped placeholder cover (`visual2-media-games-*.png`). Music empty Artist wall is gray and off-token, with a brown baseboard (`visual2-media-music-*.png`).

**Item detail** — `visual2-media-item-detail-*.png`

Cover shows a broken-image mark and a lone “D”. Metadata chips and rating 0–10 are usable. Mobile stacks the broken cover above the title.

**Search / Calendar / Add** — `visual2-media-search-*.png`, `visual2-media-calendar-*.png`, `visual2-media-add-*.png`, `visual2-media-add-validation-desktop.png`

Search: empty Popular movies, providers off. Calendar shows “Today in your timezone: 2026-10-29” while the month picker is December 2026, plus a coral vertical rule. Add is a short form. Validation shows “Enter a title” in coral.

### Town

**Map** — `visual2-town-desktop.png`, `visual2-town-mobile.png`, `visual2-town-dark-*.png`, `visual2-town-empty-*.png`

Strongest illustration in the product. Isometric harbor, district chips, Today habit list with teal checks. Empty Town still shows the map and “Choose a first habit”. Dark Town is a night map with a level-up toast. Mobile collapses Today and stacks district chips; the map stays readable. Live visit matched.

**Home rooms** — living, study, bedroom, courtyard (`visual2-town-home-*-*.png`)

Illustrated cutaways with Room objects chips. Courtyard adds garden lots. Mobile stacks the illustration above objects. These rooms feel finished.

**Reading Hall / Hall** — `visual2-town-library-*.png`, `visual2-town-hall-*.png`

Illustrated rooms with zoom controls. Both repeat the title as eyebrow and H1 (“Reading Hall” / “Reading Hall”, “Hall” / “Hall”). Hall’s rules panel is a long XP list beside the illustration.

**Study** — `visual2-town-study-*.png`, `visual2-town-study-facts-*.png`

Typographic underlined concept links, filter chips, disconnected notebook. Live Study snapshot confirmed the UI. `/town/study` is a JSON 404.

**Quests, Residents, Discoveries, Keepsakes, Journal, Memory, Rhythm, Workshop**

These drop the illustration and become lists of headings, helper copy, and beige buttons. Quests, Residents, and Discoveries feel unfinished next to the map. Keepsakes is a card grid with “Search covers the latest 50 of 181 records.” Memory Shelves and Harbor Rhythm are start screens with large empty canvas. Workshop is a single stool preview. Hall journal is a stacked rules list.

**Clinic / Gym** — locked `visual2-town-clinic-*.png`, `visual2-town-gym-*.png`; unlocked `visual2-town-clinic-vault-*.png`, `visual2-town-gym-vault-*.png`

Locked Clinic/Gym show a washed illustration and “Set up Finance before Clinic/Gym can open.” Live Clinic matched. Unlocked Clinic has the room, Add weight, and station chips. Unlocked Gym is form-heavy: unit toggles, empty workouts, Add exercise / Add routine. Gym’s room illustration is behind Explore room, so the default Gym screen is a control stack.

**Weekly review** — `visual2-town-review-*.png`, `visual2-town-review-vault-desktop.png`

Locked without a vault. Unlocked form is three Focus fields, a note, and an Obsidian link. Sparse.

**Habit check / Today disclosure** — `visual2-town-habit-check-desktop.png`, `visual2-town-today-disclosure-mobile.png`

Checked habits are teal squares with a check. Mobile Today disclosure lists habits and XP rows.

### Pixels

**Year** — `visual2-pixels-year-*.png`, `visual2-pixels-year-empty-*.png`, `visual2-pixels-year-facts-*.png`, `visual2-pixels-dark-*.png`

Strong year grid. Desktop is a month-by-day matrix; mobile is a day-of-month matrix. Live Year visit confirmed 308 / 302 / 33. Empty Year keeps the grid in pale squares. Facts seed shows a sparse teal set. Dark Year is mint-on-navy and one of the best night screens. “Finance locked · Unlock” sits as a small pill in the toolbar.

**Life** — `visual2-pixels-life-*.png`, `visual2-pixels-life-empty-*.png`, `visual2-pixels-life-filled-*.png`

Empty Life asks for a birthday. Filled Life is a decade grid with a Now marker and a day list. Mobile shrinks the decade squares.

**Day** — `visual2-pixels-day-*.png`

Check-in cards for the town clock date (Oct 29, 2026). Photos and Notes disconnected.

**Photos** — `visual2-pixels-photos-*.png`

Locked vault banner: “Unlock your Finance vault to read your saved Immich connection.” Large empty canvas below.

### Empty, error, locked

Empty Town, Hub, Travel, Media Now, Pixels Year/Life, Finance Home, and Imports are captured. Public 404 is JSON. Clinic/Gym/review/Photos/Settings Photos and Notes show locked or vault-gated states. Media Add validation is captured. Loading skeletons were not captured.

## Smallest-interaction notes

- Teal focus rings on search, vault fields, and Add asset Name are clear.
- Show/Hide on passphrase fields is a small text control inside the input.
- Habit checks are square teal buttons; checked state is obvious.
- Finance Calendar today is a teal disc; Hub agenda days are plain numbers.
- Bills Delete is a coral outline; Edit is a quiet outline. Hover on Bills did not change the visible row treatment in the capture.
- Media rating is a row of 0–10 squares.
- Town zoom in / zoom out / reset are small outline buttons under room illustrations.
- Mobile search is a bottom sheet with a full-width field.
- Quick add wraps long labels.
- Game volume slider is default blue.
- Appearance theme chips use tiny Aa samples.
- Skip-to-content is a navy pill.
- Account menu is two text rows.
- Trip Add menu is a short list of underlined items.
- Pixels Year mobile legend uses small swatches for Less/More, Trip day, Planned trip, Future.
- Finance mobile nav wraps section links onto two rows (Home…Calendar, then Bills…Imports).
- Settings mobile header says “Apps”.

## Highest-severity visual problems

1. **Public 404 is raw JSON** with no chrome or recovery (`visual2-public-404-*.png`).
2. **Media Now cards wrap “In progress”** into broken syllables and keep a stray vertical rule (`visual2-media-now-*.png`, live visit).
3. **Media detail cover is a broken-image mark** (`visual2-media-item-detail-*.png`).
4. **Holdings desktop Price column collides** with Unknown / No date badges (`visual2-finance-holdings-desktop.png`).
5. **Finance Home desktop leaves a tall empty beige well** with stranded “Refresh prices” (`visual2-finance-home-desktop.png`).
6. **Town list pages drop illustration** (quests, residents, discoveries, journal, memory, rhythm) and look unfinished next to the map.
7. **Travel trip cards repeat one harbor drawing** with generic titles and no destination (`visual2-travel-trips-*.png`).
8. **Media Calendar “today” is 2026-10-29** while the month is December 2026 (`visual2-media-calendar-*.png`).
9. **Savings expected return shows `7.000000000000001`** (`visual2-finance-planning-savings-*.png`).
10. **Placeholder covers and initials** (DU, SY, broken spines, gray poster corridor, gray Artist wall) make Media look unfinished when providers are off.
11. **Settings mobile header title is “Apps”**, which weakens place.
12. **Plan a trip first screen is almost empty** until a mode is chosen.

## What already looks distinctive

- Public Home, Work, and About: editorial serif, ivory paper, teal links, hairline rules. Dark Home keeps the same hierarchy.
- Town map: isometric harbor, district chips, night map, empty-state map that still feels like a place.
- Town rooms and Reading Hall / Hall illustrations.
- Pixels Year grid, including dark mint-on-navy and the mobile day-of-month layout.
- Finance tabular money, Bills table, Finance Calendar day cells, and Treasury hall/gallery/study brass drawers.
- Dark Hub, Town, Pixels, Media library, Travel trips, and Settings.
- Auth and vault cards: quiet, consistent, full-width mobile actions.
- Search dialog teal focus ring and mobile bottom sheet.
- Skip-to-content focus pill.

## Screenshot index

**245 files** under `redesign/screenshots/`. Prefix `visual2-`. Desktop is 1280×800 unless noted; mobile is 390×844. `visual2-settings-mobile-nav.png` is a mobile Settings index capture without a `-mobile` suffix.

### public (15)

- `visual2-public-404-desktop.png`
- `visual2-public-404-mobile.png`
- `visual2-public-about-desktop.png`
- `visual2-public-about-mobile.png`
- `visual2-public-home-alias-desktop.png`
- `visual2-public-home-alias-mobile.png`
- `visual2-public-home-dark-desktop.png`
- `visual2-public-home-dark-mobile.png`
- `visual2-public-home-desktop.png`
- `visual2-public-home-mobile.png`
- `visual2-public-secrets-desktop.png`
- `visual2-public-secrets-mobile.png`
- `visual2-public-skip-focus-desktop.png`
- `visual2-public-work-desktop.png`
- `visual2-public-work-mobile.png`

### auth (5)

- `visual2-auth-login-desktop.png`
- `visual2-auth-login-mobile.png`
- `visual2-auth-login-show-desktop.png`
- `visual2-auth-signup-desktop.png`
- `visual2-auth-signup-mobile.png`

### hub (12)

- `visual2-hub-admin-desktop.png`
- `visual2-hub-admin-mobile.png`
- `visual2-hub-agenda-desktop.png`
- `visual2-hub-agenda-mobile.png`
- `visual2-hub-dark-desktop.png`
- `visual2-hub-dark-mobile.png`
- `visual2-hub-desktop.png`
- `visual2-hub-empty-desktop.png`
- `visual2-hub-empty-mobile.png`
- `visual2-hub-help-desktop.png`
- `visual2-hub-mobile.png`
- `visual2-hub-quick-add-desktop.png`

### search (3)

- `visual2-search-dialog-desktop.png`
- `visual2-search-dialog-mobile.png`
- `visual2-search-results-desktop.png`

### account (1)

- `visual2-account-menu-desktop.png`

### app (1)

- `visual2-app-switcher-mobile.png`

### settings (27)

- `visual2-settings-account-desktop.png`
- `visual2-settings-account-mobile.png`
- `visual2-settings-appearance-desktop.png`
- `visual2-settings-appearance-mobile.png`
- `visual2-settings-calendars-desktop.png`
- `visual2-settings-calendars-mobile.png`
- `visual2-settings-connections-desktop.png`
- `visual2-settings-connections-mobile.png`
- `visual2-settings-dark-desktop.png`
- `visual2-settings-dark-mobile.png`
- `visual2-settings-desktop.png`
- `visual2-settings-finance-desktop.png`
- `visual2-settings-finance-mobile.png`
- `visual2-settings-game-desktop.png`
- `visual2-settings-game-mobile.png`
- `visual2-settings-keys-desktop.png`
- `visual2-settings-keys-mobile.png`
- `visual2-settings-mobile-nav.png`
- `visual2-settings-mobile.png`
- `visual2-settings-notes-desktop.png`
- `visual2-settings-notes-mobile.png`
- `visual2-settings-photos-desktop.png`
- `visual2-settings-photos-mobile.png`
- `visual2-settings-profile-desktop.png`
- `visual2-settings-profile-mobile.png`
- `visual2-settings-travel-desktop.png`
- `visual2-settings-travel-mobile.png`

### finance (59)

- `visual2-finance-activity-all-desktop.png`
- `visual2-finance-activity-all-mobile.png`
- `visual2-finance-activity-december-desktop.png`
- `visual2-finance-activity-december-mobile.png`
- `visual2-finance-activity-desktop.png`
- `visual2-finance-activity-mobile.png`
- `visual2-finance-activity-october-desktop.png`
- `visual2-finance-activity-october-mobile.png`
- `visual2-finance-add-balance-desktop.png`
- `visual2-finance-add-transaction-desktop.png`
- `visual2-finance-bills-desktop.png`
- `visual2-finance-bills-hover-desktop.png`
- `visual2-finance-bills-mobile.png`
- `visual2-finance-calendar-desktop.png`
- `visual2-finance-calendar-mobile.png`
- `visual2-finance-gallery-desktop.png`
- `visual2-finance-gallery-mobile.png`
- `visual2-finance-hall-desktop.png`
- `visual2-finance-hall-mobile.png`
- `visual2-finance-have-desktop.png`
- `visual2-finance-have-mobile.png`
- `visual2-finance-holdings-dark-desktop.png`
- `visual2-finance-holdings-desktop.png`
- `visual2-finance-holdings-mobile.png`
- `visual2-finance-home-dark-desktop.png`
- `visual2-finance-home-dark-mobile.png`
- `visual2-finance-home-desktop.png`
- `visual2-finance-home-empty-desktop.png`
- `visual2-finance-home-empty-mobile.png`
- `visual2-finance-home-mobile.png`
- `visual2-finance-imports-desktop.png`
- `visual2-finance-imports-mobile.png`
- `visual2-finance-locked-desktop.png`
- `visual2-finance-locked-mobile.png`
- `visual2-finance-mobile-nav-mobile.png`
- `visual2-finance-pay-desktop.png`
- `visual2-finance-pay-mobile.png`
- `visual2-finance-planning-debt-desktop.png`
- `visual2-finance-planning-debt-mobile.png`
- `visual2-finance-planning-desktop.png`
- `visual2-finance-planning-mobile.png`
- `visual2-finance-planning-projection-desktop.png`
- `visual2-finance-planning-projection-mobile.png`
- `visual2-finance-planning-research-desktop.png`
- `visual2-finance-planning-research-mobile.png`
- `visual2-finance-planning-retirement-desktop.png`
- `visual2-finance-planning-retirement-mobile.png`
- `visual2-finance-planning-savings-desktop.png`
- `visual2-finance-planning-savings-mobile.png`
- `visual2-finance-planning-simulation-desktop.png`
- `visual2-finance-planning-simulation-mobile.png`
- `visual2-finance-study-desktop.png`
- `visual2-finance-study-mobile.png`
- `visual2-finance-vault-setup-desktop.png`
- `visual2-finance-vault-setup-mobile.png`
- `visual2-finance-vault-unlock-desktop.png`
- `visual2-finance-vault-unlock-form-desktop.png`
- `visual2-finance-vault-unlock-form-mobile.png`
- `visual2-finance-vault-unlock-mobile.png`

### travel (21)

- `visual2-travel-calendar-desktop.png`
- `visual2-travel-calendar-mobile.png`
- `visual2-travel-dark-desktop.png`
- `visual2-travel-dark-mobile.png`
- `visual2-travel-empty-desktop.png`
- `visual2-travel-empty-mobile.png`
- `visual2-travel-memories-desktop.png`
- `visual2-travel-memories-mobile.png`
- `visual2-travel-new-trip-desktop.png`
- `visual2-travel-new-trip-mobile.png`
- `visual2-travel-pto-desktop.png`
- `visual2-travel-pto-mobile.png`
- `visual2-travel-settings-desktop.png`
- `visual2-travel-settings-mobile.png`
- `visual2-travel-terminal-desktop.png`
- `visual2-travel-terminal-mobile.png`
- `visual2-travel-trip-add-desktop.png`
- `visual2-travel-trip-detail-desktop.png`
- `visual2-travel-trip-detail-mobile.png`
- `visual2-travel-trips-desktop.png`
- `visual2-travel-trips-mobile.png`

### media (29)

- `visual2-media-add-desktop.png`
- `visual2-media-add-mobile.png`
- `visual2-media-add-validation-desktop.png`
- `visual2-media-books-desktop.png`
- `visual2-media-books-mobile.png`
- `visual2-media-calendar-desktop.png`
- `visual2-media-calendar-mobile.png`
- `visual2-media-dark-desktop.png`
- `visual2-media-dark-mobile.png`
- `visual2-media-games-desktop.png`
- `visual2-media-games-mobile.png`
- `visual2-media-item-detail-desktop.png`
- `visual2-media-item-detail-mobile.png`
- `visual2-media-library-dark-desktop.png`
- `visual2-media-library-dark-mobile.png`
- `visual2-media-library-desktop.png`
- `visual2-media-library-mobile.png`
- `visual2-media-movies-desktop.png`
- `visual2-media-movies-mobile.png`
- `visual2-media-music-desktop.png`
- `visual2-media-music-mobile.png`
- `visual2-media-now-desktop.png`
- `visual2-media-now-empty-desktop.png`
- `visual2-media-now-empty-mobile.png`
- `visual2-media-now-mobile.png`
- `visual2-media-search-desktop.png`
- `visual2-media-search-mobile.png`
- `visual2-media-series-desktop.png`
- `visual2-media-series-mobile.png`

### town (52)

- `visual2-town-clinic-desktop.png`
- `visual2-town-clinic-mobile.png`
- `visual2-town-clinic-vault-desktop.png`
- `visual2-town-clinic-vault-mobile.png`
- `visual2-town-dark-desktop.png`
- `visual2-town-dark-mobile.png`
- `visual2-town-desktop.png`
- `visual2-town-discoveries-desktop.png`
- `visual2-town-discoveries-mobile.png`
- `visual2-town-empty-desktop.png`
- `visual2-town-empty-mobile.png`
- `visual2-town-gym-desktop.png`
- `visual2-town-gym-mobile.png`
- `visual2-town-gym-vault-desktop.png`
- `visual2-town-gym-vault-mobile.png`
- `visual2-town-habit-check-desktop.png`
- `visual2-town-habit-toast-desktop.png`
- `visual2-town-hall-desktop.png`
- `visual2-town-hall-journal-desktop.png`
- `visual2-town-hall-journal-mobile.png`
- `visual2-town-hall-mobile.png`
- `visual2-town-home-bedroom-desktop.png`
- `visual2-town-home-bedroom-mobile.png`
- `visual2-town-home-courtyard-desktop.png`
- `visual2-town-home-courtyard-mobile.png`
- `visual2-town-home-living-desktop.png`
- `visual2-town-home-living-mobile.png`
- `visual2-town-home-study-desktop.png`
- `visual2-town-home-study-mobile.png`
- `visual2-town-keepsakes-desktop.png`
- `visual2-town-keepsakes-mobile.png`
- `visual2-town-library-desktop.png`
- `visual2-town-library-mobile.png`
- `visual2-town-memory-desktop.png`
- `visual2-town-memory-mobile.png`
- `visual2-town-mobile.png`
- `visual2-town-quests-desktop.png`
- `visual2-town-quests-mobile.png`
- `visual2-town-residents-desktop.png`
- `visual2-town-residents-mobile.png`
- `visual2-town-review-desktop.png`
- `visual2-town-review-mobile.png`
- `visual2-town-review-vault-desktop.png`
- `visual2-town-rhythm-desktop.png`
- `visual2-town-rhythm-mobile.png`
- `visual2-town-study-desktop.png`
- `visual2-town-study-facts-desktop.png`
- `visual2-town-study-facts-mobile.png`
- `visual2-town-study-mobile.png`
- `visual2-town-today-disclosure-mobile.png`
- `visual2-town-workshop-desktop.png`
- `visual2-town-workshop-mobile.png`

### pixels (18)

- `visual2-pixels-dark-desktop.png`
- `visual2-pixels-dark-mobile.png`
- `visual2-pixels-day-desktop.png`
- `visual2-pixels-day-mobile.png`
- `visual2-pixels-life-desktop.png`
- `visual2-pixels-life-empty-desktop.png`
- `visual2-pixels-life-empty-mobile.png`
- `visual2-pixels-life-filled-desktop.png`
- `visual2-pixels-life-filled-mobile.png`
- `visual2-pixels-life-mobile.png`
- `visual2-pixels-photos-desktop.png`
- `visual2-pixels-photos-mobile.png`
- `visual2-pixels-year-desktop.png`
- `visual2-pixels-year-empty-desktop.png`
- `visual2-pixels-year-empty-mobile.png`
- `visual2-pixels-year-facts-desktop.png`
- `visual2-pixels-year-facts-mobile.png`
- `visual2-pixels-year-mobile.png`

### world (2)

- `visual2-world-legacy-desktop.png`
- `visual2-world-legacy-mobile.png`
