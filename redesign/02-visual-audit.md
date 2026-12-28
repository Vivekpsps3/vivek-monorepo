# Visual design audit

Agent 2 — visual design audit of the Vivek suite. Observations below are tied to screenshots captured from a local synthetic environment. No production code was changed.

## Method and environment

- Repository served from the existing production bundle at `dist/web/browser`.
- Isolated e2e harness: `tests/e2e/server.py --suite town --port 8871`.
- Origin: `http://127.0.0.1:8871`. Frontend and API share this port, so port 4301 was unused.
- Synthetic identity: `synthetic` / Synthetic User. Town harness auto-issues a session cookie on HTML responses.
- Seed: `POST /e2e/reset?seed=town-rich` (six habits, 180 completed books, 21 trips, 60 concepts). Extra in-progress Media items (`Dune`, `Synthetic Pier Series`) were added for Now.
- Finance unlock used the Playwright helper `syntheticVault` with synthetic balances, holdings, bills, pay, and October activity. The town harness itself has no vault, so `/finance` without the helper lands on vault setup.
- Browser automation: Playwright Chromium. Viewports: desktop **1280×800**, mobile **390×844**. Most captures are viewport shots in light theme; selected screens also in dark.
- Date of capture: 25 December 2026. Town clock in this harness is 29 October 2026, so some Media/Travel “today” labels follow that clock while Finance follows the real December date.

### Reachable

Public Home, Work, About, encryption demo; sign-in and signup; Hub and agenda; Settings index and every settings section; Town map and rooms (Home, Library, Study, Hall, quests, residents, discoveries, workshop, keepsakes, memory, rhythm, clinic, gym, weekly review); Pixels Year, Life, Photos, Day; Travel trips, trip detail, Terminal, Memories, Calendar, PTO, new trip; Media Now, library filters, item detail, search, calendar, add; Search dialog and results; account menu; mobile app switcher; Finance vault setup, unlock, empty Home, seeded Home, Accounts, Holdings, hall, gallery, study, Activity, Calendar, Imports, Bills, Pay, Planning and each planning tool.

### Not fully reachable

- `/hub/admin`: synthetic user is not admin. The capture redirected to the public Home (`visual-hub-admin-*.png`).
- Standalone World: `/town/world` redirects to Town. Concepts live in Library Study (`visual-town-study-*.png`, `visual-world-legacy-*.png`).
- Live Immich photos, Obsidian notes, TMDB/RAWG artwork, and FlightAware lookups: provider keys are stripped in the e2e harness. Photos, Notes, and Media Search show disconnected or empty provider states.
- Health Clinic/Gym interiors: gated until a Finance vault exists on the town server (`visual-town-clinic-*.png`, `visual-town-gym-*.png`).
- Loading skeletons: not held long enough to capture as a dedicated state.
- Finance Activity “All months” with October seed rows: the query still opened on December, so the populated ledger table was not photographed. Empty December Activity is in `visual-finance-activity-*.png`.

## Visual identity summary

The suite has a real identity: warm ivory paper (`#f7f1e5` / `#fff9ed`), navy ink, sea-glass teal actions, brass and coral accents, and a night palette of navy surfaces with ivory type. Public pages use a large editorial serif for the name and page titles. The private workspace uses a compact sans shell, teal underlines for the current app, and card stacks with 12–16px radii.

Town and Pixels carry the strongest illustration language: isometric harbor map, room cutaways, and a year of teal day-squares. Finance is the most typographically serious surface: tabular money, split net-worth figures, and dense tables. Travel and Media sit between those poles and often fall back to generic cards, placeholder covers, and repeated empty-state copy.

The product does not look like a default Bootstrap admin. It also does not yet look like one finished visual system. Public editorial pages, Finance ledgers, Town illustration, and Media utility chrome share tokens but not the same level of craft.

## Per-screen observations

### Public site

**Home** — `visual-public-home-desktop.png`, `visual-public-home-mobile.png`, `visual-public-home-dark-desktop.png`

Strongest public composition. Large navy serif name, quiet role line, teal text links, hairline rules, and a two-column selected-work list. Mobile stacks cleanly; the theme control stays in the header. Dark mode keeps the same hierarchy with ivory type on navy. This page feels authored.

**Work / About** — `visual-public-work-desktop.png`, `visual-public-about-desktop.png`, `visual-public-about-mobile.png`

Same editorial system. Work uses a three-column case layout that stays readable. About is a long résumé; hierarchy is clear, density is appropriate. Mobile About remains a single readable column.

**Encryption demo** — `visual-public-secrets-desktop.png`

Sparse and consistent with the public kit. Large empty field, one primary action. Fine as a demo; visually quiet.

**Unknown URL** — `visual-public-404-desktop.png`, `visual-public-404-mobile.png`

`/unknown-page` renders raw JSON `{"detail":"Not found"}` with the browser’s Pretty-print checkbox. No site chrome, no recovery link. This is the weakest public screen.

### Auth

**Sign in / Create account** — `visual-auth-login-desktop.png`, `visual-auth-login-mobile.png`, `visual-auth-signup-desktop.png`

Centered ivory card on the paper background. Labels, helper text, Show control, and teal primary button are consistent. Desktop Sign in leaves a lot of empty canvas, which is acceptable for a gate. Mobile Sign in is well proportioned; the primary button goes full width. Signup is a longer form with the same card language.

### Hub and shell

**Hub** — `visual-hub-desktop.png`, `visual-hub-mobile.png`, `visual-hub-dark-desktop.png`, `visual-hub-dark-mobile.png`

Greeting, date, Quick add, Up next, Shortcuts, and domain cards form a clear dashboard. Shortcuts sit on a pale mint panel that distinguishes them from ivory cards. Dark Hub is one of the best night screens: navy cards, mint filter chips, brass/coral card edges. Mobile stacks Up next above Shortcuts; the greeting wraps to two lines. Filter label “Filter” sits tight against the Travel/Media chips on desktop.

**Agenda** — `visual-hub-agenda-desktop.png`

Month grid is sparse and readable. Empty December state plus Plan a trip is honest. Calendar day cells have little visual weight compared with Finance Calendar.

**Search** — `visual-search-dialog-desktop.png`, `visual-search-dialog-mobile.png`, `visual-search-results-desktop.png`

Dialog is a focused card with a teal focus ring. Results group under TRAVEL with dates on the right. Mobile search is a bottom sheet, which matches the documented phone pattern. Result rows are plain text; there is little type or domain color beyond the group label.

**Account menu / app switcher** — `visual-account-menu-desktop.png`, `visual-app-switcher-mobile.png`

Account menu is a small two-item popover. Mobile switcher is a card of pill app buttons plus a section picker. Usable; visually plain.

**Admin** — `visual-hub-admin-desktop.png`

Not reached; screenshot is public Home after the guard redirect.

### Settings

**Index** — `visual-settings-desktop.png`, `visual-settings-mobile.png`

Three grouped cards. Clear, quiet, a bit generic. Mobile stacks the groups well. Header label becomes “Apps” on Settings mobile, unlike Hub/Finance which show the current app name.

**Appearance / Account / Photos** — `visual-settings-appearance-desktop.png`, `visual-settings-account-desktop.png`, `visual-settings-photos-desktop.png`

Settings sections share a left nav and a form card. Appearance mixes Town season, sound, and color theme in one place. Photos empty state is a single sentence and a vault CTA. Forms are consistent; they also look like standard settings templates.

### Town

**Map** — `visual-town-desktop.png`, `visual-town-mobile.png`, `visual-town-dark-desktop.png`

Most distinctive screen in the suite. Illustrated harbor, district chips, Today habit list, and building shortcuts. Dark Town keeps the illustration and shifts chrome to navy; habit check buttons become mint. Mobile puts Today in a disclosure and keeps the map readable. Habit names in the rich seed are generic (`Synthetic habit 0`), which flattens the Today list.

**Rooms** — `visual-town-home-living-desktop.png`, `visual-town-library-desktop.png`, `visual-town-hall-desktop.png`

Isometric rooms are charming and specific. Reading Hall and Living room have a clear object/side-panel split. Several rooms repeat the title: Hall shows “Hall” as eyebrow and again as H1; Reading Hall does the same. Hall’s rules panel is a dense text column beside the illustration.

**Study (World concepts)** — `visual-town-study-desktop.png`

This is the current World surface. Concept shelf, timeline, and notebook desk are typographic and sparse. Timeline links are plain underlined text. Functional, less illustrated than the Library room that leads here.

**Quests / Residents** — `visual-town-quests-desktop.png`, `visual-town-residents-desktop.png`

These drop the illustration and become stacked text with small buttons. After the map and rooms, they feel unfinished. Residents has no portraits; names are headings in a long list.

**Clinic / Gym** — `visual-town-clinic-desktop.png`, `visual-town-gym-desktop.png`

Locked state: heading, two tabs, a setup banner, and a faint equipment illustration. The illustration is washed out compared with Town rooms.

### Pixels

**Year** — `visual-pixels-year-desktop.png`, `visual-pixels-year-mobile.png`, `visual-pixels-dark-desktop.png`

The year grid is a strong, specific artifact. Desktop uses a GitHub-like month matrix; mobile switches to a day-of-month matrix. Metrics (Active days, Longest run, Trip days) are large and calm. Dark mode turns filled days mint on navy. “Budget kept” shows a lock icon rather than a number while Finance is locked, which is clear.

**Life / Photos / Day** — `visual-pixels-life-desktop.png`, `visual-pixels-photos-desktop.png`, `visual-pixels-day-desktop.png`

Life is an empty-state gate asking for a birthday. Photos is a locked Immich banner. Day is a stack of check-in cards. These secondary Pixels pages are plainer than Year.

### Travel

**Trips** — `visual-travel-trips-desktop.png`, `visual-travel-trips-mobile.png`, `visual-travel-dark-desktop.png`

Card grid with a repeated harbor line-drawing on every trip. The stamp “Past” is a dashed ticket. Dark mode keeps the illustration in light line art on navy cards. Because every card uses the same drawing and many seed titles are similar, the list looks templated. Mobile cards are full width and readable.

**Trip detail** — `visual-travel-trip-detail-desktop.png`

Title, status line, Add, Destinations, Itinerary day chips. Clean and sparse. Empty destination copy is clear. Visual interest is low compared with the trip list art.

**Terminal / PTO / Calendar / New trip** — `visual-travel-terminal-desktop.png`, `visual-travel-pto-desktop.png`, `visual-travel-calendar-desktop.png`, `visual-travel-new-trip-desktop.png`

Terminal uses room chips (Departure board, Booking desk, …) that echo Town. PTO setup is a long form. Calendar empty month is a centered empty state. New trip shows three mode chips and almost no form until a mode is chosen, so the first screen looks unfinished.

### Media

**Now** — `visual-media-now-desktop.png`, `visual-media-now-mobile.png`, `visual-media-dark-desktop.png`

Highest-severity in-app layout bug. In-progress cards are too narrow: “In progress” wraps to “In / progre / ss”, and the series card truncates status. Placeholder covers show initials (`DU`, `SY`) because artwork is absent. A stray vertical rule runs down the left of the content. Dark Now (empty after a later reset) shows the same sparse chrome.

**Library** — `visual-media-library-desktop.png`, `visual-media-library-mobile.png`

Card grid is more successful than Now. Covers are still initials on beige. 184 saved items makes the page feel like a catalog, but most cards are identical “Synthetic book NNN” rows. Mobile library cards are comfortable.

**Item detail** — `visual-media-item-detail-desktop.png`

Title, chips, large placeholder cover with a broken-image mark and a lone “D”, then progress and a 0–10 rating row. The cover looks broken rather than intentionally blank.

**Music / Search / Add / Calendar** — `visual-media-music-desktop.png`, `visual-media-search-desktop.png`, `visual-media-add-desktop.png`, `visual-media-calendar-desktop.png`

Music empty state sits in a gray “Artist wall” panel that does not match the ivory card system. Search is a form plus an empty Popular movies block (providers disabled). Add is a short manual form. Calendar shows “Today in your timezone: 2026-10-29” while the month control is December 2026, which is a visible clock mismatch in this harness and a confusing date presentation.

### Finance

**Vault setup / unlock** — `visual-finance-locked-desktop.png`, `visual-finance-vault-setup-desktop.png`, `visual-finance-vault-unlock-desktop.png`

Same centered card as auth. Unlock copy is clear about browser-only decryption. `/finance` without a vault redirects to setup.

**Empty Home** — `visual-finance-home-empty-desktop.png`, `visual-finance-home-empty-mobile.png`

First steps is a 2×2 action grid; the first action is a filled teal bar. Lots of empty page below. Mobile stacks the four actions. Clear, slightly stark.

**Seeded Home** — `visual-finance-home-desktop.png`, `visual-finance-home-mobile.png`, `visual-finance-home-dark-desktop.png`

Net worth and month cashflow are the right hierarchy: large tabular figures, split holdings/assets/debts, due-soon list. The left half of the summary card is a tall empty beige well with a “Refresh prices” button floating in it. That well reads as a missing chart or failed allocation graphic. Dark Home shows the same empty well. Mobile replaces the well with a compact Refresh prices button, which is the better composition.

**Accounts / Holdings** — `visual-finance-have-desktop.png`, `visual-finance-holdings-desktop.png`, `visual-finance-holdings-mobile.png`

Accounts table is calm and readable. Holdings desktop table crushes the Price column: badges “Unknown” and “No date” wrap beside the price. Mobile Holdings switches to labeled stacked rows and is easier to scan.

**Hall / Gallery / Study** — `visual-finance-hall-desktop.png`, `visual-finance-gallery-desktop.png`, `visual-finance-study-desktop.png`

These Treasury rooms are the most distinctive Finance visuals: drawer cards, hidden amounts, brass-edged plaques. Hall’s shelf is a simple brown bar; the metaphor is light but specific. Gallery plaques and cashflow desk continue the hidden-until-open pattern. Study is a stack of outlined rows. All three are more designed than the default tables.

**Activity / Calendar / Imports** — `visual-finance-activity-desktop.png`, `visual-finance-calendar-desktop.png`, `visual-finance-imports-desktop.png`

Activity defaulted to December and showed “No activity in December” even though seed rows were in October; History below was also empty in the capture. Calendar is a clear month grid with a selected day and a side prompt. Imports uses a large empty receipt well.

**Bills / Pay** — `visual-finance-bills-desktop.png`, `visual-finance-bills-mobile.png`, `visual-finance-pay-desktop.png`, `visual-finance-pay-mobile.png`

Bills metrics and table are among the better Finance layouts. Mobile Bills becomes labeled cards. Pay table wraps “Harbor Studio” and “Starting base” awkwardly; status “active” is a mint pill. Mobile Pay stacks the income metrics cleanly.

**Planning** — `visual-finance-planning-desktop.png`, `visual-finance-planning-simulation-desktop.png`, `visual-finance-planning-research-desktop.png`

Tool index cards plus current facts. Simulation is a two-column setup with a large “Scenario ready” panel. Stock research is a command-center form. These pages are competent and slightly generic dashboard UI.

**Add transaction** — `visual-finance-add-transaction-desktop.png`

Standard modal form. Trip select reports “Couldn’t load trips” because the synthetic vault mock does not serve Travel APIs. That error is an environment artifact, not a production visual, but the dialog itself is plain and consistent.

## Cross-cutting issues

### Consistency

Shared tokens, teal actions, ivory cards, and the app switcher hold the suite together. Craft does not: Town rooms are illustrated, Residents/Quests are plain lists, Media Music uses a gray stage, Finance Treasury rooms use brass frames, and Travel trip cards reuse one drawing. Duplicate titles appear on Town rooms. Settings mobile says “Apps”; other apps say the current app name.

### Density

Finance tables and Pixels Year are intentionally dense and mostly succeed on desktop. Holdings Price and Pay employer columns are too tight. Media Now cards are too narrow for their own labels. Town Hall rules and Pixels Day cards are text-heavy. Public pages keep a comfortable measure.

### Mobile

Shell collapse to “Hub ▾” / “Finance ▾” works. Finance section links wrap to two rows. Bills and Holdings become cards. Town map remains usable. Media Now wrapping is worse on the phone. Search becomes a bottom sheet. Public Home and About reflow cleanly. Travel trip cards stack without horizontal overflow in the captures.

### Motion and feedback

Captures are still frames. Focus rings on search and form fields are visible. Primary buttons have a clear teal fill. Empty states usually include a next action (Plan a trip, Add a balance, Unlock). Media Now and item covers fail to show a graceful artwork fallback. The 404 page has no designed feedback at all.

### Information hierarchy

Public Home, Hub, Finance Home, Bills, and Pixels Year have a clear first read. Media Now, Plan a trip, and Music empty states do not. Finance Home’s empty chart well interrupts the otherwise strong money hierarchy.

## Highest-severity visual problems

1. **Media Now cards crush their own text** on desktop and mobile (`visual-media-now-desktop.png`, `visual-media-now-mobile.png`). Status wraps one word per line. This is a layout failure on a primary Media screen.
2. **Unknown URLs render raw JSON** (`visual-public-404-desktop.png`). The public site loses its identity at the error boundary.
3. **Finance Home leaves a large empty chart well** with a stranded Refresh prices button (`visual-finance-home-desktop.png`, `visual-finance-home-dark-desktop.png`). The main money screen looks unfinished.
4. **Media artwork fallback looks broken**: initials, a stray letter, and a missing-image mark on detail (`visual-media-item-detail-desktop.png`, library cards).
5. **Holdings desktop Price column collides with freshness badges** (`visual-finance-holdings-desktop.png`).
6. **Travel trip list repeats one illustration** for every trip (`visual-travel-trips-desktop.png`), so the gallery reads as a template.
7. **Town secondary pages abandon the illustrated language** (Residents, Quests) and several rooms repeat their titles.
8. **Media Calendar “today” and selected month disagree** in the captured harness (`visual-media-calendar-desktop.png`).

## What already looks distinctive or strong

- Public Home/Work/About: editorial serif, paper ground, restrained teal links, successful dark mode.
- Coastal token system: ivory, navy, teal, brass, coral, and a coherent night palette.
- Town map and room illustrations, including the dark Town treatment.
- Pixels Year grid, especially dark mode.
- Hub dashboard structure and dark Hub.
- Finance money typography, Bills table, and Treasury hall/gallery/study metaphors.
- Auth and vault cards: quiet, consistent, readable on mobile.
- Mobile adaptations that turn dense tables into labeled cards.

## Screenshot index

All files are under `/home/vivek/Deployments/vivek-monorepo/redesign/screenshots/`. Count of `visual-*.png`: **190**.

| Screen | Desktop | Mobile |
| --- | --- | --- |
| Public Home | `visual-public-home-desktop.png` | `visual-public-home-mobile.png` |
| Public Home `/home` | `visual-public-home-alias-desktop.png` | `visual-public-home-alias-mobile.png` |
| Public Home dark | `visual-public-home-dark-desktop.png` | `visual-public-home-dark-mobile.png` |
| Public Work | `visual-public-work-desktop.png` | `visual-public-work-mobile.png` |
| Public About | `visual-public-about-desktop.png` | `visual-public-about-mobile.png` |
| Encryption demo | `visual-public-secrets-desktop.png` | `visual-public-secrets-mobile.png` |
| Unknown URL | `visual-public-404-desktop.png` | `visual-public-404-mobile.png` |
| Sign in | `visual-auth-login-desktop.png` | `visual-auth-login-mobile.png` |
| Create account | `visual-auth-signup-desktop.png` | `visual-auth-signup-mobile.png` |
| Hub | `visual-hub-desktop.png` | `visual-hub-mobile.png` |
| Hub dark | `visual-hub-dark-desktop.png` | `visual-hub-dark-mobile.png` |
| Hub agenda | `visual-hub-agenda-desktop.png` | `visual-hub-agenda-mobile.png` |
| Hub admin (redirect) | `visual-hub-admin-desktop.png` | `visual-hub-admin-mobile.png` |
| Search dialog | `visual-search-dialog-desktop.png` | `visual-search-dialog-mobile.png` |
| Search results | `visual-search-results-desktop.png` | — |
| Account menu | `visual-account-menu-desktop.png` | — |
| App switcher | — | `visual-app-switcher-mobile.png` |
| Settings index | `visual-settings-desktop.png` | `visual-settings-mobile.png` |
| Settings Account | `visual-settings-account-desktop.png` | `visual-settings-account-mobile.png` |
| Settings Profile | `visual-settings-profile-desktop.png` | `visual-settings-profile-mobile.png` |
| Settings Appearance | `visual-settings-appearance-desktop.png` | `visual-settings-appearance-mobile.png` |
| Settings Game | `visual-settings-game-desktop.png` | `visual-settings-game-mobile.png` |
| Settings Travel | `visual-settings-travel-desktop.png` | `visual-settings-travel-mobile.png` |
| Settings Finance | `visual-settings-finance-desktop.png` | `visual-settings-finance-mobile.png` |
| Settings API keys | `visual-settings-keys-desktop.png` | `visual-settings-keys-mobile.png` |
| Settings Flight schedules | `visual-settings-connections-desktop.png` | `visual-settings-connections-mobile.png` |
| Settings Calendars | `visual-settings-calendars-desktop.png` | `visual-settings-calendars-mobile.png` |
| Settings Photos | `visual-settings-photos-desktop.png` | `visual-settings-photos-mobile.png` |
| Settings Notes | `visual-settings-notes-desktop.png` | `visual-settings-notes-mobile.png` |
| Town map | `visual-town-desktop.png` | `visual-town-mobile.png` |
| Town dark | `visual-town-dark-desktop.png` | `visual-town-dark-mobile.png` |
| Town Living room | `visual-town-home-living-desktop.png` | `visual-town-home-living-mobile.png` |
| Town Library | `visual-town-library-desktop.png` | `visual-town-library-mobile.png` |
| Town Study | `visual-town-study-desktop.png` | `visual-town-study-mobile.png` |
| Town Hall | `visual-town-hall-desktop.png` | `visual-town-hall-mobile.png` |
| Town Hall journal | `visual-town-hall-journal-desktop.png` | `visual-town-hall-journal-mobile.png` |
| Town Quests | `visual-town-quests-desktop.png` | `visual-town-quests-mobile.png` |
| Town Residents | `visual-town-residents-desktop.png` | `visual-town-residents-mobile.png` |
| Town Discoveries | `visual-town-discoveries-desktop.png` | `visual-town-discoveries-mobile.png` |
| Town Workshop | `visual-town-workshop-desktop.png` | `visual-town-workshop-mobile.png` |
| Town Keepsakes | `visual-town-keepsakes-desktop.png` | `visual-town-keepsakes-mobile.png` |
| Town Memory | `visual-town-memory-desktop.png` | `visual-town-memory-mobile.png` |
| Town Rhythm | `visual-town-rhythm-desktop.png` | `visual-town-rhythm-mobile.png` |
| Town Clinic | `visual-town-clinic-desktop.png` | `visual-town-clinic-mobile.png` |
| Town Gym | `visual-town-gym-desktop.png` | `visual-town-gym-mobile.png` |
| Town Review | `visual-town-review-desktop.png` | `visual-town-review-mobile.png` |
| Legacy World URL | `visual-world-legacy-desktop.png` | `visual-world-legacy-mobile.png` |
| Pixels Year | `visual-pixels-year-desktop.png` | `visual-pixels-year-mobile.png` |
| Pixels dark | `visual-pixels-dark-desktop.png` | `visual-pixels-dark-mobile.png` |
| Pixels Life | `visual-pixels-life-desktop.png` | `visual-pixels-life-mobile.png` |
| Pixels Photos | `visual-pixels-photos-desktop.png` | `visual-pixels-photos-mobile.png` |
| Pixels Day | `visual-pixels-day-desktop.png` | `visual-pixels-day-mobile.png` |
| Travel Trips | `visual-travel-trips-desktop.png` | `visual-travel-trips-mobile.png` |
| Travel dark | `visual-travel-dark-desktop.png` | `visual-travel-dark-mobile.png` |
| Travel trip detail | `visual-travel-trip-detail-desktop.png` | `visual-travel-trip-detail-mobile.png` |
| Travel Terminal | `visual-travel-terminal-desktop.png` | `visual-travel-terminal-mobile.png` |
| Travel Memories | `visual-travel-memories-desktop.png` | `visual-travel-memories-mobile.png` |
| Travel PTO | `visual-travel-pto-desktop.png` | `visual-travel-pto-mobile.png` |
| Travel Calendar | `visual-travel-calendar-desktop.png` | `visual-travel-calendar-mobile.png` |
| Travel new trip | `visual-travel-new-trip-desktop.png` | `visual-travel-new-trip-mobile.png` |
| Media Now | `visual-media-now-desktop.png` | `visual-media-now-mobile.png` |
| Media dark | `visual-media-dark-desktop.png` | `visual-media-dark-mobile.png` |
| Media Library | `visual-media-library-desktop.png` | `visual-media-library-mobile.png` |
| Media Books | `visual-media-books-desktop.png` | `visual-media-books-mobile.png` |
| Media Movies | `visual-media-movies-desktop.png` | `visual-media-movies-mobile.png` |
| Media Series | `visual-media-series-desktop.png` | `visual-media-series-mobile.png` |
| Media Games | `visual-media-games-desktop.png` | `visual-media-games-mobile.png` |
| Media Music | `visual-media-music-desktop.png` | `visual-media-music-mobile.png` |
| Media item detail | `visual-media-item-detail-desktop.png` | `visual-media-item-detail-mobile.png` |
| Media Search | `visual-media-search-desktop.png` | `visual-media-search-mobile.png` |
| Media Calendar | `visual-media-calendar-desktop.png` | `visual-media-calendar-mobile.png` |
| Media Add | `visual-media-add-desktop.png` | `visual-media-add-mobile.png` |
| Finance locked/setup | `visual-finance-locked-desktop.png` | `visual-finance-locked-mobile.png` |
| Finance vault setup | `visual-finance-vault-setup-desktop.png` | `visual-finance-vault-setup-mobile.png` |
| Finance vault unlock | `visual-finance-vault-unlock-desktop.png` | `visual-finance-vault-unlock-mobile.png` |
| Finance Home empty | `visual-finance-home-empty-desktop.png` | `visual-finance-home-empty-mobile.png` |
| Finance Home | `visual-finance-home-desktop.png` | `visual-finance-home-mobile.png` |
| Finance Home dark | `visual-finance-home-dark-desktop.png` | `visual-finance-home-dark-mobile.png` |
| Finance Accounts | `visual-finance-have-desktop.png` | `visual-finance-have-mobile.png` |
| Finance Holdings | `visual-finance-holdings-desktop.png` | `visual-finance-holdings-mobile.png` |
| Finance Accounts hall | `visual-finance-hall-desktop.png` | `visual-finance-hall-mobile.png` |
| Finance Treasury gallery | `visual-finance-gallery-desktop.png` | `visual-finance-gallery-mobile.png` |
| Finance Planning study | `visual-finance-study-desktop.png` | `visual-finance-study-mobile.png` |
| Finance Activity | `visual-finance-activity-desktop.png` | `visual-finance-activity-mobile.png` |
| Finance Activity all-months attempt | `visual-finance-activity-all-desktop.png` | `visual-finance-activity-all-mobile.png` |
| Finance Calendar | `visual-finance-calendar-desktop.png` | `visual-finance-calendar-mobile.png` |
| Finance Imports | `visual-finance-imports-desktop.png` | `visual-finance-imports-mobile.png` |
| Finance Bills | `visual-finance-bills-desktop.png` | `visual-finance-bills-mobile.png` |
| Finance Pay | `visual-finance-pay-desktop.png` | `visual-finance-pay-mobile.png` |
| Finance Planning | `visual-finance-planning-desktop.png` | `visual-finance-planning-mobile.png` |
| Finance Retirement | `visual-finance-planning-retirement-desktop.png` | `visual-finance-planning-retirement-mobile.png` |
| Finance Simulation | `visual-finance-planning-simulation-desktop.png` | `visual-finance-planning-simulation-mobile.png` |
| Finance Savings | `visual-finance-planning-savings-desktop.png` | `visual-finance-planning-savings-mobile.png` |
| Finance Debt | `visual-finance-planning-debt-desktop.png` | `visual-finance-planning-debt-mobile.png` |
| Finance Projection | `visual-finance-planning-projection-desktop.png` | `visual-finance-planning-projection-mobile.png` |
| Finance Stock research | `visual-finance-planning-research-desktop.png` | `visual-finance-planning-research-mobile.png` |
| Finance Add transaction | `visual-finance-add-transaction-desktop.png` | — |
