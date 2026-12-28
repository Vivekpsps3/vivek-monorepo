# Usability and information architecture audit

Agent 3 — Usability and information architecture  
Date: 2026-12-25  
Scope: route map, navigation, and representative workflows in the private workspace and public site.  
Method: Angular/server route extraction plus live Chromium walks against a disposable Finance e2e server (`127.0.0.1:8872`) with synthetic account `audit.user`. No production data. No product redesign.

Evidence screenshots: `redesign/screenshots/usability-*.png`.

---

## 1. How this audit was run

| Item | Value |
| --- | --- |
| Backend | `tests/e2e/server.py --suite finance --port 8872` (empty DB, real auth, synthetic only) |
| Browser origin used for measurement | `http://127.0.0.1:8872` |
| Why not the Cursor IDE browser alone | IDE browser is remote; LAN HTTP is not a secure context, so vault crypto cannot run. Walks used local Chromium. |
| Account | First-run bootstrap created admin `audit.user` / display name Audit User |
| Synthetic records created in-session | Harbor Checking $1,500; grocery $42.50 on 2026-12-20; Kyoto trip 2026-12-28–31; book Synthetic Dune; habit Read synthetic pages; birthday 1990-05-04 |
| Viewports | 1280×800 desktop, 390×844 phone |

The Finance suite starts empty, so first-run, empty, locked, and recovery states were observable. Provider keys were unset, matching a local install without TMDB/RAWG/FlightAware.

---

## 2. Route and navigation map

One Angular app (`apps/web`) composes public pages, auth, Hub, Settings, Town, Pixels, Finance, Travel, and Media. The server serves the SPA only for paths listed in `apps/web/routes.json`. Unknown paths return JSON `{"detail":"Not found"}` rather than an in-app recovery page.

### 2.1 Public

| Path | Screen |
| --- | --- |
| `/`, `/home` | Public home |
| `/work` | Work |
| `/about` | About |
| `/secrets` | Browser-only encryption demo |
| `/blog` | Redirects to `/home` |

Public chrome: Home, Work, About, Workspace, Demo, theme. Signed-out visitors who open a private URL are sent to `/auth/login?next=…`.

### 2.2 Auth

| Path | Screen |
| --- | --- |
| `/auth/login` | Sign in; first empty install shows **Create the first account** |
| `/auth/signup` | Create account / invitation enrollment |
| `/login`, `/signup`, `/enroll` | Aliases |

Successful auth continues to `next` when it is a safe same-origin path, otherwise `/hub`.

### 2.3 Private shell

After sign-in, `PrivateLayoutComponent` owns:

- Skip to content
- App switcher: Hub, Health, Finance, Travel, Media, Town, Pixels
- Search (`Ctrl/⌘ K`)
- Account menu: Settings, Account stats · Admin (admin), app actions, Sign out
- Global shortcuts: `N` Quick add (Hub), `?` shortcut help, `Ctrl/⌘ K` search

**Health** in the switcher opens `/town/clinic`, not a separate app root. Clinic and Gym live under Town URLs.

Desktop shows all seven app names. Phone collapses to a disclosure: current app name, seven home links, then **Sections in** picker for one app’s destinations.

### 2.4 Hub

| Path | Screen |
| --- | --- |
| `/hub` | Workspace glance: Up next, shortcuts, next trip, in progress, net worth, town |
| `/hub/agenda` | Month agenda; filters live in the URL |
| `/hub/admin` | Admin health, people, attention |
| `/account` | Redirects to `/settings/account` |

Hub shortcuts (pinnable, max 3): Holdings, Trips, Library, Health, Pixels, Town, Weekly review.  
Quick add: Plan a trip, Add media (`/media/search`), Add transaction, Record a measurement, Start or resume a workout.

### 2.5 Settings

Index `/settings` plus sections:

| Group | Paths |
| --- | --- |
| Account and security | `/settings/account`, `/profile`, `/finance`, `/keys` |
| Preferences | `/settings/appearance`, `/game`, `/travel` (Travel time off) |
| Connections | `/settings/connections` (Flight schedules), `/calendars`, `/photos`, `/notes` |

`/settings/about` redirects to `/settings`. Direct entry returns to Hub. Opening Settings from an app keeps **Back to {area}**.

### 2.6 Finance (`/finance/…`)

Vault gates sit outside the Finance section bar: `/finance/vault/setup`, `/finance/vault/unlock`. `/finance/embed` is the compact net-worth card.

Unlocked section bar: Home, Accounts, Holdings, Activity, Calendar, Bills, Pay, Planning, Imports.

| Canonical | Notes |
| --- | --- |
| `/finance` | Home / first steps |
| `/finance/have` | Accounts; `?t=holdings\|hall\|gallery\|study` |
| `/finance/spending` | Activity; `?t=calendar` |
| `/finance/imports` | Import history and recovery links |
| `/finance/bills`, `/finance/pay` | Recurring |
| `/finance/planning` and `/retirement\|simulation\|savings\|debt\|projection\|research` | Planning tools |

Legacy aliases still work: `/have`, `/spending`, `/planning`, `/finance/portfolio` → holdings, `/finance/transactions` → spending, `/finance/calendar` → spending calendar, and others in `routes.json`.

Unknown `/finance/not-a-page` does **not** reach Finance’s in-app not-found component; the server 404s first.

### 2.7 Travel (`/travel/…`)

Section bar: Trips, Terminal, Memories, Calendar, PTO.  
`/travel/trips/new`, `/travel/trips/:id`, `/travel/settings` (also embedded in Settings).

### 2.8 Media (`/media/…`)

Section bar: Now, Movies, Series, Books, Music, Games, Calendar, Search, Add, All items.  
`/media/library?kind=…`, `/media/search`, `/media/add` (`/media/new` alias), `/media/item/:id`, `/media/item/:id/discography`. Season URLs redirect to the item.

### 2.9 Town

| Path | Role |
| --- | --- |
| `/town` | Map, Today, founding |
| `/town/home` → `/town/home/living`; rooms `living\|study\|bedroom\|courtyard` | Home |
| `/town/library`, `/town/library/study`, `/town/library/study/:conceptId` | Reading Hall / World study |
| `/town/hall`, `/town/hall/journal`, `/town/hall/journal/:collection` | Hall |
| `/town/quests`, `/residents`, `/discoveries`, `/workshop`, `/keepsakes`, `/memory`, `/rhythm` | Play and collections |
| `/town/clinic`, `/town/gym`, `/town/review` | Health (vault-backed) |
| `/town/world` | Legacy World → Pixels/Town owner |
| `/town/cosmetics` | Redirect into Home catalog |

Switcher Town sections: Home, Reading Hall, Hall, Workshop, Memory Shelves, Harbor Rhythm. Quests, residents, discoveries, keepsakes, clinic/gym, and review are **not** in that list. They are reached from the map, Hall, Hub shortcuts, or Health.

### 2.10 Pixels

Tabs: Year `/pixels`, Life `/pixels/life`, Photos `/pixels/photos`, plus **Birthday** which leaves Pixels for `/settings/profile#birthday`.  
`/pixels/day?date=` is a real screen but is not a tab; Year/Life open it.

Switcher Pixels sections list only Life.

### 2.11 Cross-cutting return and lock

- Unsigned private URL → login with `next`.
- Locked Finance → `/finance/vault/unlock?next=…`.
- Health, Photos, Notes, and Hub Finance cards reuse that unlock return.
- Settings remembers origin for Back.
- Sign-out clears the session and vault keys in this browser.

---

## 3. Navigation systems

### 3.1 What works

- One switcher for the whole suite; Finance/Travel/Media keep a second local section bar.
- Deep links and many legacy aliases resolve.
- Login `next=/travel` returned to Travel after sign-in.
- Settings opened from Travel showed **Back to Travel**.
- Unlock from Clinic returned to Clinic after the passphrase.
- Hub Quick add and `N` / `?` / `Ctrl+K` worked on desktop Hub.
- Empty states usually offer a next action (Plan a trip, Start your library, Add a balance, Add your birthday).

### 3.2 Structural IA issues

1. **Two names for Health.** Switcher label is Health; URLs and rooms are Town Clinic/Gym. Town’s own switcher sections omit Clinic and Gym.
2. **Settings is off the app map.** It lives only in the account menu. Phone users must know that username opens Settings.
3. **Pixels Day is a destination without a tab.** Birthday is a tab that is actually Settings.
4. **Town destinations are split** across switcher, map buildings, and a long “More in Town” list under the fold.
5. **Hub shortcuts skip whole apps’ primary work.** Library opens Media library, not Now. Holdings opens Finance holdings, not Finance Home. There is no Settings, Search, or Activity shortcut.
6. **Travel Settings vs suite Settings.** Time off and FlightAware exist both as Travel pages and Settings sections.
7. **Unknown URLs are dead ends.** Mistyped or stale private paths show raw JSON, with no Hub link.

---

## 4. Workflow walkthroughs

Step counts are user actions after the previous screen is ready (click, type, choose). Crypto waits are not counted as steps.

### 4.1 Public site — completed

4 navigations: Home → Work → About → Demo. Clear public IA. Workspace is the only door into the private suite.

### 4.2 First account and sign-in — completed

| Step | Observation |
| --- | --- |
| Open `/hub` signed out | Redirect `/auth/login?next=%2Fhub` |
| Empty install | Heading **Create the first account**; document title still **Sign in** |
| Empty submit | Focus Username; “Enter your username, not your email.” |
| Fill username, display name, passphrase (≥12) and submit | Lands on `/hub` |

**Steps:** 1 open + 3 fields + 1 submit = **5**.  
Passphrase is reused as the Finance vault secret, so first-run does **not** ask to create a vault again. That is a strong default.

Later sign-in: username + passphrase = **2 fields**. Wrong passphrase keeps the form and explains username vs email and Unlock vs Sign in.

Sign-out from the account menu returns to Sign in. Visiting `/hub` afterwards restores `next=/hub`.

**Friction:** title/heading mismatch on first run; user must remember that the passphrase is both login and vault key, and that a lost passphrase cannot be reset.

### 4.3 Hub glance — completed

Empty Hub first paint showed **Checking dates…** and blank Next trip / In progress / Net worth / Town cards (`usability-hub-empty.png`). After settle: no events, Plan a trip, “No accounts yet.”

Populated Hub (`usability-hub-populated.png`): Kyoto in 3 days, Synthetic Dune in progress, $1,500 net worth, Town 1/1 habits.

**Glance cost:** 0 extra steps if cards have loaded. First paint asks the user to wait without a skeleton on every card.

Agenda is one click (**Explore agenda**). Empty December still offers Plan a trip.

Quick add is one click or `N`, then one destination. Add media goes to Search, not Add manually.

### 4.4 Finance unlock and ledger task — completed

After first-account bootstrap, `/finance` opened **already unlocked**. No separate unlock step on this browser.

Empty Home: First steps 0 of 4 — Add a balance, Add holdings, Import card activity, Add pay and bills.

**Add a balance**

1. Finance  
2. Add a balance  
3. Add asset  
4. Name  
5. Value  
6. Save  

**6 steps** from Hub if Finance is the first click. Result: Harbor Checking $1,500 (`usability-finance-have.png`).

**Add a transaction**

1. Activity  
2. Add transaction  
3. Date, category, amount, description  
4. Save  

Activity then showed Synthetic Market −$42.50. Home first steps became 2 of 4.

**Unlock after lock** (`usability-vault-unlock.png`): Finance URLs go to Unlock your vault; passphrase again; Unlock. Hub shows “Finance is locked” and Unlock. That is **2–3 steps** plus remembering the passphrase.

**Friction:**

- First steps send “Import card activity” to Imports, while Activity also has Add transaction. Two mental models for the same ledger.
- Price-check notice appears on empty Home before any tickers exist.
- Lock is easy to miss: it lives in the account menu while Finance is open, and again on Settings → Finance and Imports.
- Transaction form uses custom labels (`#tx-date`) rather than the shared `ui-field` pattern used elsewhere.

### 4.5 Travel trip and PTO — completed

Empty Trips: Plan a trip, Set up PTO.

**Plan a trip** (`usability-travel-new.png`): the form is hidden until the user chooses Flight/date, Calendar booking, or Manual. Default mode is unset.

Manual path:

1. Travel  
2. Plan a trip  
3. Manual  
4. Departure, return, city  
5. Save trip  

**~7 steps.** Saved trip `/travel/trips/1` titled Kyoto (`usability-travel-trip.png`). Location still “has not been chosen.” PTO checkboxes defaulted to 4 days. Copy says forecasts need a PTO balance.

**PTO setup** (`usability-travel-pto.png`) is a full policy form on first visit: starting balance, as-of date, hours earned, cadence, credit timing, optional cap. Saving with only “Hours you earn” failed validation on starting balance. The incomplete save was left in place; trip page still said “Set your PTO balance to see forecasts.”

**Friction:** extra mode choice before any fields; PTO policy is a second workflow after the trip already counted PTO days; city name does not pick a map location (geocoder fixture exists, but Choose location is a later hunt).

### 4.6 Media add, search, progress — completed

Empty Now: Nothing saved yet → **Start your library** goes to Search, not Add.

Provider search for “Dune” stayed on **Searching sources…** for several seconds, then returned Open Library hits plus **Search is incomplete. Retry unavailable sources** (`usability-media-search-settled.png`). Movies/games sources without keys did not block books.

Manual add:

1. Add  
2. Title  
3. Type  
4. Add to library  

Lands on item detail, state **Want to read**.

Progress:

1. Change State to Reading  
2. Save changes  

Until Save, Now and Hub still treat the book as not in progress. After save, Now and Hub showed Synthetic Dune in progress. Undo is offered after save.

**Friction:** empty Now CTA skips manual add; Search and header Search share the accessible name “Search”; progress is not direct manipulation; 10 Media section links wrap onto two rows on a 390px phone (`usability-mobile-media.png`).

### 4.7 Town — completed

Empty Town: Choose a first habit, map, Today empty (`usability-town.png`).

1. Choose a first habit  
2. Name  
3. Save  
4. Check the habit in Today  

Town went to Lv 1 · 10 XP, 1-day streak. Check-in is one tap on the habit row.

Rooms visited: Hall, Reading Hall, Workshop, Quests, Clinic, Gym, Weekly review, Home living. Clinic is a spatial room plus a records list. Gym offers Start workout. Review is a weekly form with Hall back-link, not a Town switcher item.

**Friction:** founding CTA and Today “+ New habit” duplicate; map requires spatial hunting; Health lives in Town URLs but is a top-level app; Weekly review is a Hub shortcut and a Hall link, not a Town section.

### 4.8 Pixels — completed

Year showed 1 active day after the Town check-in. Life without a birthday is a blocked empty state with **Add your birthday** (`usability-pixels-life-empty.png`). The Pixels **Birthday** tab opens Settings Profile. After saving 1990-05-04, Life rendered weeks and the Town check-in.

Day view for 2026-12-20 listed no saved records (transaction date was that day, but Finance amounts stay out of Pixels). Photos: Connect Immich.

**Friction:** Life is unreachable until a Settings detour; Day is not in the tab list; Photos/Notes disconnected states send people to Settings.

### 4.9 Settings: account, calendar, photos, notes — completed

Account menu → Settings is **2 steps**, then a section is a third. Index is three groups (`usability-settings-index.png`).

| Section | Observed state |
| --- | --- |
| Account | Name, username change (needs current passphrase), CSV exports, vault tasks via Finance, Sign out of this browser |
| Profile | Birthday used by Life in Pixels |
| Finance | Lock, auto-lock, passphrase, encrypted backup/restore — **hidden when locked**, replaced by Unlock |
| API keys | Create key needs vault passphrase; Finance API enable is separate |
| Appearance | Town season/sound preview + Apply; theme System/Light/Dark |
| Game | Mute, volume, motion, decoration |
| Travel time off | Hours in a workday; PTO policy; Flight schedules link |
| Flight schedules | No key configured |
| Calendars | Create subscription visible; on HTTP: “Open this workspace through its configured HTTPS address…” Create did not mint a URL |
| Photos | Not connected; Photo server + API key; needs vault |
| Notes | Not connected; vault directory + daily folder |

**Friction:** Photos and Notes configuration lives in Settings, while Pixels/Day only say they are not connected. Calendar subscribe is a dead control on local HTTP. Account has a second sign-out with different wording from the menu.

### 4.10 Suite search — completed

`Ctrl+K` opens Search. Empty: “Type at least 2 characters.”

After Hub had loaded Finance, query `Harbor` returned Harbor Checking even while the dialog still said “Some Finance names haven’t loaded.” Query `Synthetic` returned the Media book. After lock, Harbor returned “No matches in Travel or Media.”

**Friction:** Finance search depends on names already being in memory; the partial-load sentence is easy to read as failure. Search does not find transactions, trips by itself in this walk’s `Synthetic` query (Media hit), or Settings.

### 4.11 Lock, sign-out — completed

Lock from Settings → Finance immediately hid Finance settings and Hub net worth. Clinic: “Finance is locked. Unlock to open Clinic.” Unlock returned to Clinic.

Sign-out: account menu → Sign out → Sign in. Session end is clear.

---

## 5. Step-count summary

| Workflow | Steps (typical) | Extra memory / hunt |
| --- | --- | --- |
| First account | 5 | Passphrase = vault key |
| Sign in | 3 (open + 2 fields) | Username not email |
| Hub glance | 0–1 | Wait for cards |
| Add Finance balance | 6 | First steps vs Add asset wording |
| Add transaction | 6–7 | Activity vs Imports |
| Unlock Finance | 2–3 | Passphrase again |
| Plan manual trip | 7 | Must pick Manual first |
| Set up PTO | 6+ required fields | Policy after trip already stored PTO days |
| Add book manually | 4 | Now CTA goes to Search |
| Mark book Reading | 2 | Must Save changes |
| Media provider search | 2 + wait | Incomplete sources |
| Found Town + check in | 4 | Map vs Today |
| Life in Pixels | 3+ Settings detour | Birthday not on Life form |
| Open Settings section | 3 | Menu, not switcher |
| Suite search | 2 | Finance names may be unloaded |
| Phone: open another app section | 3 | Switcher, Sections in, link |
| Recover unknown URL | blocked | JSON 404 |

---

## 6. IA problems and confusing states

### Empty

- Hub empty cards can look broken on first paint.
- Media Now empty CTA skips `/media/add`.
- Travel new trip empty until a start mode is chosen.
- Pixels Life empty is a Settings task.
- PTO empty is a long policy form, not a one-field balance.

### Locked

- Hub, Clinic, Gym, Photos, Notes, Settings Finance, and Search all change independently. Copy is mostly consistent (“Unlock”), but the user must know lock is Finance-wide, including Health.
- Settings → Finance while locked removes backup/passphrase controls instead of showing them disabled.

### Error / incomplete

- Media search can succeed partially; “incomplete” sits above usable book hits.
- Wrong passphrase is recoverable.
- PTO save fails closed with field errors (good) but the trip already claims PTO days (confusing).
- Calendar create fails closed on HTTP with an HTTPS requirement.

### Dead ends

- Unknown paths: JSON 404, no app chrome.
- Calendar subscriptions on non-HTTPS origins.
- Photos/Notes without Immich/Obsidian: connect forms with no in-audit success path.
- Town Treasury “No spending plan” does not say which Finance screen creates one.

### Duplicate entry / split ownership

- Passphrase typed at signup, sign-in, unlock, API keys, backup, username change.
- PTO policy on `/travel/pto` and Settings → Travel time off.
- FlightAware on Settings Connections and Travel.
- Habit create from founding button and Today.
- Sign out in the menu and on Account settings.

### Return context

- Login `next` and vault `next` worked in the walks.
- Settings Back to Travel worked when Settings was opened from Travel.
- Direct Settings entry returns to Hub (expected).
- Birthday save left the user on Settings, not back on Life, unless they navigate themselves. The walk did not automatically return.

---

## 7. Mobile vs desktop

| Concern | Desktop 1280 | Phone 390 |
| --- | --- | --- |
| App switcher | Seven labeled links | Disclosure + Sections in picker |
| Hub | Cards in two columns | Single column; shortcuts 2-up |
| Finance sections | One row of 9 | Wrapped local row |
| Media sections | One row of 10 | Two wrapped rows; Games starts row 2 |
| Settings index | Three groups | Same groups, stacked |
| Town | Map + Today side by side | Today collapses to a drawer (`Today +`) |
| Search | Header icon + Ctrl+K | Header icon; no hardware shortcut assumed |

Phone Hub still shows net worth without opening Finance. Reaching Activity from Hub takes switcher → Finance → Activity, or switcher → Sections in Finance → Activity (**3 steps** vs desktop **2**).

Town on phone hides Today behind a toggle, so check-in is easier to miss than on desktop.

Media’s 10 destinations are the worst phone wrap. Travel’s 5 destinations fit.

Settings section pages add **← Settings** plus **Back to Hub**, which is good, but the section list is below or beside content depending on width; on the index screenshot the grouped cards were the whole page.

---

## 8. Keyboard and accessibility interaction notes

Observed, not a full WCAG audit.

- Skip link exists. In one Hub keyboard probe, the first Tab focused **Quick add**, not Skip to content — worth a dedicated focus-order check.
- `N` opened Quick add on Hub; Escape closed it.
- `?` opened shortcut help listing only N, ?, and Ctrl/⌘ K. App-local keys (Pixels arrows, Town games) are not in that help.
- Search is a combobox; Ctrl+K worked.
- Account empty submit moved focus to the invalid field.
- Dialogs (habit, search, shortcuts) are modal.
- Town Clinic copy says dragging does not open stations; keyboard alternatives exist as named station buttons.
- Pixels Year documents arrow keys + Enter/Space.
- Media section links on a phone wrap but remain named.
- Target size: Hub Quick add met the suite’s 44px check in existing tests; not remeasured here beyond screenshots.
- Finance transaction editor is a modal sheet; date/amount fields are native inputs.

Shortcut help is Hub-centric. After leaving Hub, `N` is not a suite-wide create key.

---

## 9. Highest-value IA and usability opportunities

These are opportunities only. This audit does not implement them.

1. **Put Day on Pixels and Clinic/Gym on a Health map.** Tabs and switcher sections should match the screens people are sent to.
2. **Default Plan a trip to Manual** (or show the date form immediately) and treat Flight/Calendar as alternate starts.
3. **Collapse PTO first-run** to starting balance + as-of date; keep cadence under progressive disclosure. Align trip PTO days with “no policy yet.”
4. **Make Media progress direct:** changing State to Reading should save, or the control should look like an immediate action. Point empty Now at Add as well as Search.
5. **Return from Birthday to Life** after save.
6. **Load Finance names for search without requiring a Finance visit**, or say clearly “Open Finance to search accounts.”
7. **Unknown URL page** with Hub and Search, instead of JSON.
8. **Phone: reduce Media’s 10-item bar** (collections vs tools) and keep Today visible on Town.
9. **One PTO / FlightAware home** with Settings as a shortcut, not a second editor to discover.
10. **Hub first paint:** skeletons or reserved card space so empty cards do not look failed.
11. **Cross-app actions:** trip page “Set up PTO” already exists; Finance trip spend is present but empty until tagged. Surface “tag a transaction” from the trip when Finance is unlocked.
12. **Keyboard:** suite-wide help, and `N` or a command palette beyond Hub.

---

## 10. Unverified or unreachable flows

| Flow | Status |
| --- | --- |
| Invitation enrollment / closed signup | Not walked; e2e signup was open and first-run bootstrap |
| Vault setup as a separate page | Not shown; bootstrap unlocked Finance in this browser |
| Bank CSV / Fidelity import | Imports page opened; no file import |
| Holdings, bills, pay, planning tools | Not tasked beyond nav presence |
| Travel flight lookup, calendar booking import, Terminal, Memories | Not completed; FlightAware unset |
| Media movie/TV/game provider add | Search incomplete without keys; books via Open Library worked |
| Immich photos and Obsidian notes connect | Forms seen; no synthetic Immich/Obsidian server |
| Calendar feed URL mint | Blocked on HTTP origin |
| API key create / Finance API enable | Page seen; key not minted |
| Passphrase change, backup, restore | Settings Finance seen while unlocked; not executed |
| Admin invite / reset contents | Admin page opened; no second user |
| Town games (Memory Shelves, Harbor Rhythm), Home decorate, Workshop buy | Pages partly opened; play not completed |
| Weekly review save | Form seen; not saved |
| Health measurement / workout | Empty Clinic/Gym seen; no entries |
| Pixels table view, photo timeline with Immich | Not connected |
| Screen reader pass | Not run |
| IDE browser walk of private crypto | Blocked by non-secure LAN origin |

---

## 11. Blockers encountered

- Cursor IDE browser cannot reach `127.0.0.1` and cannot run vault crypto on `http://192.168.0.181` (insecure context + `upgrade-insecure-requests`). Measurement used local Chromium on port 8872.
- Other agents’ Playwright suites were running on the same machine; walks still completed.
- Provider keys absent: Media search incomplete; flights not live.
- Calendar feeds require HTTPS.

---

## 12. Summary

The suite has a coherent shell, working deep links, and clear empty and locked copy in most apps. The expensive usability problems are split maps (Health and Town, Settings and apps, Pixels Day and Birthday), extra gates before the real form (trip start mode, PTO policy, Media Save changes, Life birthday), Finance search and lock coupling, and JSON 404s for unknown URLs. First-run account creation is short and unlocks Finance automatically. Later lock and unlock ask for the passphrase again for Health and search as well as Finance.
