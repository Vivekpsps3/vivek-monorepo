# Usability and information architecture audit

Agent 4 — Usability and information architecture  
Date: 2026-12-25  
Scope: navigation, common workflows, mobile, keyboard, search, lock/unlock, and return paths.  
Method: route extraction plus live Chromium walks on a disposable Finance e2e server. No production changes. Synthetic data only.

Evidence: `redesign/screenshots/usability2-*.png`. Walk logs: `redesign/usability2-walk.json`, `redesign/usability2-followup.json`.

This is a fresh walk of the current checkout. It does not replace `redesign/03-usability-audit.md`.

---

## 1. How this audit was run

| Item | Value |
| --- | --- |
| Backend | `tests/e2e/server.py --suite finance --port 8874` |
| Origin | `http://127.0.0.1:8874` |
| Why local Chromium | Vault crypto needs a secure context. Walks used Playwright Chromium on loopback. |
| Account | First-run bootstrap created admin `usability.two` / Usability Two |
| Synthetic records | Harbor Checking $1,500 then $1,625; grocery $42.50 then $39.00 on 2026-12-20; Kyoto 2026-12-28–31; PTO 80 h; book Synthetic Dune; habit Read synthetic pages; birthday 1990-05-04; weight 154 lb |
| Viewports | 1280×800 desktop, 390×844 phone |
| Clock | 25 Dec 2026, America/Los_Angeles |
| Providers | TMDB / RAWG / FlightAware keys unset. Open Library and MusicBrainz returned hits. |

The Finance suite starts empty, so first-run, empty, locked, and recovery states were observable.

---

## 2. Route and navigation map

One Angular app (`apps/web`) composes public pages, auth, Hub, Settings, Town, Pixels, Finance, Travel, and Media. The server serves the SPA only for paths in `apps/web/routes.json`. Unknown paths return JSON `{"detail":"Not found"}`.

### 2.1 Public

| Path | Screen |
| --- | --- |
| `/`, `/home` | Public home |
| `/work` | Work |
| `/about` | About |
| `/secrets` | Browser-only encryption demo |
| `/blog` | Redirects to `/home` |

Public chrome: Home, Work, About, Workspace, Demo, theme. Signed-out private URLs go to `/auth/login?next=…`. Workspace from the public home opened first-run login with `next=/hub`.

### 2.2 Auth

| Path | Screen |
| --- | --- |
| `/auth/login` | Sign in; empty install shows **Create the first account** |
| `/auth/signup` | Create account / invitation enrollment |
| `/login`, `/signup`, `/enroll` | Aliases |

Successful auth continues to a safe `next`, otherwise `/hub`. Sign-in with `next=/travel` returned to Travel.

### 2.3 Private shell

After sign-in, `PrivateLayoutComponent` owns:

- Skip to content
- App switcher: Hub, Health, Finance, Travel, Media, Town, Pixels
- Search (`Ctrl/⌘ K` or header icon)
- Account menu: Settings, Account stats · Admin, app actions, Sign out
- Hub-only shortcuts: `N` Quick add, `?` help

**Health** in the switcher opens `/town/clinic`. Clinic and Gym live under Town URLs. Town’s switcher sections omit Clinic and Gym.

Desktop shows seven app names. Phone collapses to a disclosure: current app, seven homes, then **Sections in**.

Settings is not in the switcher. On Settings, the phone switcher label is **Apps**.

### 2.4 Hub

| Path | Screen |
| --- | --- |
| `/hub` | Glance: Up next, shortcuts, next trip, in progress, net worth, town |
| `/hub/agenda` | Month agenda |
| `/hub/admin` | Admin health, people, attention |
| `/account` | Redirects to `/settings/account` |

Hub shortcuts: Holdings, Trips, Library, Health, Pixels, Town, Weekly review.  
Quick add: Plan a trip, Add media (`/media/search`), Add transaction, Record a measurement, Start or resume a workout.

Empty Hub after settle hid Next trip, In progress, and Town. Only Up next, Shortcuts, and Net worth remained (`usability2-hub-empty.png`).

### 2.5 Settings

Index `/settings` plus:

| Group | Paths |
| --- | --- |
| Account and security | `/settings/account`, `/profile`, `/finance`, `/keys` |
| Preferences | `/settings/appearance`, `/game`, `/travel` |
| Connections | `/settings/connections`, `/calendars`, `/photos`, `/notes` |

Opening Settings from Travel showed **Back to Travel**. Direct Settings entry showed **Back to Hub**. `/settings/about` redirects to `/settings`.

This checkout includes **API keys** on the Settings index.

### 2.6 Finance (`/finance/…`)

Vault gates: `/finance/vault/setup`, `/finance/vault/unlock`.  
Unlocked sections: Home, Accounts, Holdings, Activity, Calendar, Bills, Pay, Planning, Imports.

`/have` aliases to `/finance/have`. Unknown `/finance/not-a-page` is a server JSON 404.

Lock Finance appears in the account menu only while a Finance screen is open.

### 2.7 Travel (`/travel/…`)

Sections: Trips, Terminal, Memories, Calendar, PTO.  
`/travel/trips/new`, `/travel/trips/:id`. Time off and FlightAware also appear in Settings.

### 2.8 Media (`/media/…`)

Sections: Now, Movies, Series, Books, Music, Games, Calendar, Search, Add, All items.  
`/media/library?kind=…`, `/media/search`, `/media/add` (`/media/new` alias), `/media/item/:id`.

Item detail marks **All items** as the current section, including after a manual book add.

### 2.9 Town

Map `/town`. Rooms include Home, Reading Hall, Hall, Workshop, Memory Shelves, Harbor Rhythm, Quests, Clinic, Gym, Weekly review. Switcher Town sections list Home, Reading Hall, Hall, Workshop, Memory Shelves, Harbor Rhythm. Quests, Clinic, Gym, and review are reached from the map, Hall, Hub, or Health.

`/town/world` redirected to `/town`.

### 2.10 Pixels

Tabs: Year `/pixels`, Life `/pixels/life`, Photos `/pixels/photos`, **Birthday** → `/settings/profile#birthday`.  
Day is a real screen (`/pixels/day?date=` or Year `?day=`). Day is not a tab. Year offers Find a date + Show day.

Switcher Pixels sections list only Life.

### 2.11 Return, lock, unknown URLs

- Unsigned private URL → login with `next`. Observed: `/travel` → `/auth/login?next=%2Ftravel` → Travel.
- Locked Finance → `/finance/vault/unlock?next=…`. Clinic Unlock used `next=/town/clinic` and returned to Clinic.
- Settings remembers origin when opened from an app.
- Sign-out clears the session and returns to Sign in.
- `/this-is-not-a-page`, `/hub/missing`, `/finance/not-a-page` all rendered raw JSON with no Hub link (`usability2-unknown-url.png`).

---

## 3. Navigation systems

### 3.1 What worked in the walks

- One switcher for the suite; Finance, Travel, and Media keep a local section bar.
- Deep links and aliases `/have`, `/login`, `/media/new`, `/account`, `/blog` resolved.
- Login `next` and vault `next` restored the interrupted screen.
- Settings opened from Travel kept **Back to Travel**.
- Hub Quick add → Add transaction opened Activity with today’s date and the add dialog (`usability2-hub-quickadd-transaction.png`).
- Empty states usually offer a next action: Plan a trip, Start your library, Add a balance, Add your birthday, Choose a first habit.
- Habit check-in is one tap; toggling the same control undid the check-in.
- Transaction Edit corrected $42.50 to $39.00. Asset Edit corrected $1,500 to $1,625.
- Trip Edit is a short modal: name, dates, status.

### 3.2 Structural IA issues

1. **Health has two names.** Switcher says Health; rooms and URLs say Town Clinic/Gym.
2. **Settings is off the app map.** Phone users must know the username opens Settings. On Settings the phone header says **Apps**.
3. **Pixels Day has no tab.** Birthday is a tab that leaves Pixels.
4. **Town destinations split** across switcher, map, Buildings list, and Health.
5. **Hub shortcuts skip primary work.** Library opens Media library, not Now. Holdings opens Finance holdings, not Home.
6. **Travel policy lives twice.** PTO and FlightAware exist as Travel pages and Settings sections.
7. **Unknown URLs are dead ends.**
8. **Media item detail highlights All items**, even when the item is a book.

---

## 4. Workflow walkthroughs

Step counts are user actions after the previous screen is ready. Crypto waits are not steps.

### 4.1 Public site — completed

Home → Work → About → Secrets → Workspace. **5 navigations.** Public IA is clear. Workspace is the door into the private suite.

### 4.2 First account and sign-in — completed

| Step | Observation |
| --- | --- |
| Open `/hub` signed out | `/auth/login?next=%2Fhub` |
| Empty install | Heading **Create the first account**; document title **Sign in** (`usability2-first-account.png`) |
| Empty submit | “Enter your username, not your email.” |
| Username, display name, passphrase, Create admin account | Lands on `/hub`, “Good morning, Usability Two” |

**Steps:** 3 fields + 1 submit = **4** after the login page is open; **5** including the signed-out `/hub` open.

The passphrase hint says it signs in and unlocks the vault. First-run Finance opened already unlocked.

Later sign-in: username + passphrase. Empty submit again asked for a username. Wrong passphrase kept the form and explained Unlock vs Sign in (`usability2-signin-wrong.png`).

### 4.3 Hub glance — completed

First paint (`usability2-hub-first-paint.png`): **Checking dates…** and blank Next trip / In progress / Net worth / Your town cards.

After settle, empty Hub kept Up next, Shortcuts, and Net worth. Next trip, In progress, and Town disappeared rather than showing empty copy.

Populated Hub (`usability2-hub-with-media.png`): Kyoto in 3 days, Synthetic Dune in progress, $1,625 net worth, Town 1/1 habits.

Agenda is one click. Quick add is one click or `N`, then one destination. Add media goes to Search.

**Glance cost:** 0 extra steps after cards load. First paint looks unfinished.

### 4.4 Finance unlock and ledger — completed

After bootstrap, `/finance` opened unlocked. Empty Home: First steps 0 of 4, plus a price-check notice before any tickers exist (`usability2-finance-home-empty.png`).

**Add a balance**

1. Finance  
2. Add a balance  
3. Add asset  
4. Name  
5. Value  
6. Save asset  

**6 steps** from Hub. Category defaulted to Checking. Result: Harbor Checking $1,500.

**Correct the balance:** Edit → Value → Save asset. **3 steps.** Home showed $1,625.

**Add a transaction**

1. Activity  
2. Add transaction  
3. Date, category, amount, description  
4. Save  

Activity showed Synthetic Market −$42.50. First steps became 2 of 4. Activity marked done even though the first-step label on empty Home was **Import card activity**.

**Correct the transaction:** Edit → Amount → Save. **3 steps.** December spent became $39.00.

Hub Quick add → Add transaction: **2 steps** to the dialog, date already 2026-12-25, Trip list included Kyoto.

**Unlock after lock:** Finance URLs go to Unlock your vault. Wrong passphrase: “That passphrase didn't unlock your vault.” Correct passphrase returned to Clinic when Unlock started there. **2–3 steps** plus the passphrase.

Lock Finance was **not** in the Travel account menu. On Finance Home the menu listed Guide, Lock Finance, price-check controls, Clear data, Sign out (`usability2-finance-account-menu.png`). The first lock in this audit used Settings → Finance because the Finance menu had not been opened yet.

Accounts hall hides net worth “until you unlock one drawer.”

### 4.5 Travel trip and PTO — completed

Empty Trips: Plan a trip, Set up PTO.

**Plan a trip** hides every field until Flight/date, Calendar booking, or Manual is chosen (`usability2-travel-new-no-mode.png`).

Manual path:

1. Travel  
2. Plan a trip  
3. Manual  
4. Departure, return, city  
5. Save trip  

**~7 steps.** Saved `/travel/trips/1` titled Kyoto. PTO checkboxes defaulted to 4 days. Location: “has not been chosen.”

**Choose location** is a second hunt: Place search was prefilled Kyoto → Find places → pick Kyoto → Saved. **3 more steps.** The city typed at create did not set the map point. After save, the destination still offered **Choose location** rather than showing the chosen place label (`usability2-travel-location-set.png`).

**PTO setup** is a full policy form: starting balance, as-of, hours earned, cadence, credit timing, optional cap (`usability2-travel-pto.png`). Saving with only “Hours you earn” failed on starting balance. Completing the required fields saved **10 days · 80 h**. Trip page then showed balance today and days before/after the trip.

**PTO steps after the trip exists:** open PTO, fill 5 required groups, Save. **6+**.

### 4.6 Media add, search, progress — completed

Empty Now: Nothing saved yet → **Start your library** → `/media/search`.

Provider search for “Dune” returned Open Library and MusicBrainz hits plus **Search is incomplete. Retry unavailable sources** (`usability2-media-search-dune.png`). Header Search and the Media Search submit share the accessible name “Search”.

Manual add:

1. Add  
2. Title  
3. Type (Books)  
4. Add to library  

Lands on item detail, **Want to read**. Cover fallback is initials (`usability2-media-item.png`).

Progress:

1. Change State to Reading  
2. Save changes  

Until Save, Now said “Nothing in progress” (`usability2-media-now-unsaved.png`) and Hub omitted the book. The item page kept the unsaved draft: reopening Synthetic Dune restored Reading and **Unsaved changes**. After Save, Now and Hub showed the book. Undo was offered.

Library card truncated **Want to read** to **Want to** (`usability2-media-library.png`). Now card crushed “Synthetic Dune” and “In progress” (`usability2-media-now-progress.png`).

### 4.7 Town habits and rooms — completed

Empty Town: Choose a first habit, Today **+ New habit**, map (`usability2-town-empty.png`).

1. Choose a first habit  
2. Name  
3. Save  
4. Check the habit in Today  

Town went to Lv 1 · 10 XP, 1-day streak. Toggle undid the check-in and restored 0 XP.

Rooms opened: Hall, Reading Hall, Home living, Quests, Clinic, Gym, Weekly review, Workshop, Memory Shelves, Harbor Rhythm. Clinic offers Add weight and a spatial room. Gym offers Start workout. Review is a weekly form with a Hall back-link.

Treasury still said **No spending plan** after a balance and a transaction existed.

### 4.8 Health measurement — completed

Clinic → Add weight → Measured on (required, empty `mm/dd/yyyy` while a “Logged on 2026-12-25” line sat under it) → Weight (lb) → Save. **5 steps.** After save, the Clinic room still looked empty; the new value was not on the room chrome (`usability2-clinic-weight-saved.png`). Clinic records was not opened in this walk.

Locked Clinic: “Finance is locked. Unlock to open Clinic.”

### 4.9 Pixels — completed

Year showed 1 active day after the Town check-in. Trip days stayed 0 because Kyoto starts 28 Dec. Day for 2026-12-25 listed the Town check-in, Photos/Notes not connected, Finance has no budget plan (`usability2-pixels-day.png`).

Life without a birthday is blocked (`usability2-pixels-life-empty.png`). **Add your birthday** opened Settings Profile. After Save, the toast said Birthday saved and the user stayed on Settings with **Back to Hub**, not Life (`usability2-settings-birthday-saved.png`). Returning to Life was a separate navigation. Life then rendered weeks (`usability2-pixels-life.png`).

Photos: Connect Immich.

Year keyboard: focus a day, ArrowRight moved 25 → 26 Dec, Enter selected that day on Year (`?day=2026-12-26`). Opening the Day page still needed Show day or a direct `/pixels/day` URL.

### 4.10 Settings — completed

Account menu → Settings is **2 steps**, then a section is a third. Index is three groups (`usability2-settings-index.png`).

| Section | Observed |
| --- | --- |
| Account | Name, username change, passphrase, exports, Sign out of this browser |
| Profile | Birthday used by Life |
| Finance | Lock, auto-lock, passphrase, backup — visible while unlocked |
| API keys | No keys; Create a key |
| Appearance | Town season/sound + theme |
| Game | Mute, volume, motion |
| Travel time off | Hours in a workday; PTO policy |
| Flight schedules | No key configured |
| Calendars | Create subscription visible; HTTP: HTTPS required (`usability2-settings-calendar-create.png`) |
| Photos | Not connected; needs vault |
| Notes | Not connected; vault directory |

Admin opened at `/hub/admin` for this first-run admin user.

### 4.11 Suite search — completed

Header Search or Ctrl+K opens the dialog. Empty: “Type at least 2 characters to search.” Placeholder: “Search Travel, Media and Finance” (`usability2-search-ctrlk.png`).

| Query | Result in this walk |
| --- | --- |
| Harbor, after Finance visit | Harbor Checking, no partial-load warning |
| Harbor, Hub loaded names earlier | Harbor Checking plus “Some Finance names haven’t loaded.” |
| Harbor, after unlock without revisiting Finance | “Open Finance to search account, holding and bill names.” |
| Kyoto | Two Travel rows for the same trip |
| Synthetic, before the book existed | No matches |
| Synthetic, after the book | Media · Synthetic Dune |
| habit, Settings | No matches |

Search does not cover Town habits, Pixels, Health, or Settings.

### 4.12 Lock, sign-out, return — completed

Lock hid Hub net worth and Clinic. Travel and Town habits stayed visible. Unlock from Clinic returned to Clinic.

Sign-out → Sign in. `/travel` while signed out restored `next=/travel`. Sign-in returned to Trips.

### 4.13 Keyboard — completed with notes

- Skip link exists. Focusing it and pressing Enter moved focus to `#workspace-content`.
- After Hub load, the first Tab focused **Quick add**, not Skip to content (`usability2-keyboard-first-tab.png`).
- `N` opened Quick add on Hub. Escape closed it. `N` on Finance and Media did nothing.
- `?` opened help listing only N, ?, and Ctrl/⌘ K. `?` off Hub did nothing.
- Ctrl+K opened Search on Hub after a focused recheck. An earlier probe missed it when focus was unclear.
- Pixels Year: arrows move the focused day; Enter selects the day on Year.
- Account empty submit moved attention to the username error.

### 4.14 Mobile — completed

Phone Hub wraps the greeting and keeps shortcuts 2-up (`usability2-mobile-hub.png`). Switcher is a top disclosure (`usability2-mobile-switcher.png`).

Media’s 10 section links wrap onto two rows; Games starts row 2 (`usability2-mobile-media.png`). Finance’s 9 sections also wrap (`usability2-mobile-finance.png`).

Town hides Today behind **Today +**. Opening the drawer revealed the habit and check-in (`usability2-mobile-town-today.png`).

Reaching Activity from Hub: switcher → Sections in Finance → Activity in Finance = **3 steps**. Desktop is **2**.

All suite chrome sits in the top ~60 px. There is no bottom bar. One-handed use means stretching to the header for apps, Search, and the account menu.

Settings phone header: **Apps**.

---

## 5. Step-count summary

| Workflow | Steps (typical) | Extra memory / hunt |
| --- | --- | --- |
| First account | 5 | Passphrase = vault key; title still Sign in |
| Sign in | 3 | Username, not email |
| Hub glance | 0–1 | Wait for cards; empty cards vanish |
| Add Finance balance | 6 | First steps vs Add asset wording |
| Correct a balance | 3 | Edit on the accounts row |
| Add transaction | 6–7 | Activity vs Import card activity |
| Correct a transaction | 3 | Edit on the Activity row |
| Quick-add transaction from Hub | 2 to dialog | Date defaults to today |
| Unlock Finance / Clinic | 2–3 | Passphrase again |
| Plan manual trip | 7 | Must pick Manual first |
| Choose trip location | +3 | City name is not a map point |
| Set up PTO | 6+ | Full policy after the trip already stored PTO days |
| Add book manually | 4 | Now CTA goes to Search |
| Mark book Reading | 2 | Must Save; Now/Hub ignore unsaved state |
| Media provider search | 2 + wait | Incomplete sources banner |
| Found Town + check in | 4 | Map vs Today; phone hides Today |
| Add a weight | 5 | Date field looks empty; room does not show the value |
| Life in Pixels | 3+ Settings detour | Birthday save does not return to Life |
| Open Settings section | 3 | Menu, not switcher |
| Suite search | 2 | Finance names may be unloaded |
| Phone: open Activity | 3 | Switcher, Sections in, link |
| Recover unknown URL | blocked | JSON 404 |

---

## 6. Friction table

| Area | Friction | Severity | Evidence |
| --- | --- | --- | --- |
| Unknown URL | Raw JSON, no app chrome or Hub link | High | `usability2-unknown-url.png` |
| Plan a trip | Form hidden until a start mode is chosen | High | `usability2-travel-new-no-mode.png` |
| Pixels Life | Birthday lives in Settings; save does not return | High | `usability2-settings-birthday-saved.png` |
| Media progress | State change is a draft until Save changes | High | `usability2-media-now-unsaved.png` |
| Media Now cards | Title and “In progress” wrap into unreadable stacks | High | `usability2-media-now-progress.png` |
| Search scope / load | Habits, Settings, Health missing; Finance names need a Finance visit after lock | High | search observations |
| Phone Town | Today and check-in hide behind a drawer | High | `usability2-mobile-town.png` |
| Phone Media | 10 section links wrap; Now cards still crush | High | `usability2-mobile-media.png` |
| Hub first paint | Blank cards, then empty cards disappear | Medium | `usability2-hub-first-paint.png`, `usability2-hub-empty.png` |
| Settings entry | Account menu only; phone Settings header says Apps | Medium | `usability2-mobile-settings.png` |
| Health naming | Switcher Health vs Town Clinic | Medium | Clinic locked shot |
| Lock discovery | Lock Finance only while Finance is open | Medium | Travel menu vs Finance menu |
| Trip location | City does not choose a place; extra Find places hunt | Medium | `usability2-travel-find-places.png` |
| PTO first-run | Full accrual policy before a simple balance | Medium | `usability2-travel-pto.png` |
| Finance first steps | “Import card activity” vs later “Activity Done” | Medium | Finance Home shots |
| Price-check notice | Shown on empty Home with no tickers | Medium | `usability2-finance-home-empty.png` |
| Media empty CTA | Start your library skips manual Add | Medium | Now empty |
| Media Search name | Header Search and page Search collide | Medium | walk failure on duplicate name |
| Library status | “Want to read” clipped to “Want to” | Medium | `usability2-media-library.png` |
| Clinic save | Room view does not confirm the new weight | Medium | `usability2-clinic-weight-saved.png` |
| Weight date | Required date looks blank beside “Logged on …” | Medium | `usability2-clinic-add-weight.png` |
| Keyboard help | Hub-only; lists three keys | Medium | `usability2-keyboard-help.png` |
| Skip link | Works when focused; first Tab missed it | Medium | keyboard recheck |
| Calendar feeds | Create fails closed on HTTP | Medium | `usability2-settings-calendar-create.png` |
| Duplicate PTO / flights | Travel pages and Settings both edit them | Low | Settings travel + connections |
| Kyoto search | Two Travel hits for one trip | Low | search Kyoto |
| Treasury copy | “No spending plan” after money exists | Low | Town Today |

---

## 7. Progressive disclosure, defaults, correction, context

**Progressive disclosure that helps**

- Media optional details stay collapsed on Add.
- Pixels Day keeps Sources and score collapsed.
- Town View controls stay collapsed.
- Finance hall hides amounts until a drawer opens.

**Progressive disclosure that blocks the task**

- Plan a trip hides dates until a mode is chosen. Manual is the path that matches “I already know the dates.”
- PTO first-run shows cadence and credit timing before a balance exists.
- Phone Town hides the daily check-in.

**Intelligent defaults that worked**

- First-run passphrase unlocks Finance.
- Asset category defaulted.
- Quick-add transaction date = today; Trip list included Kyoto.
- Trip PTO days defaulted from the date span; weekends default None.
- Habit cadence defaulted to daily.
- Login and vault `next` restored context.
- Media item restored an unsaved Reading draft.

**Defaults that fight the user**

- Trip start mode unset.
- City name does not become a location.
- Media Now empty CTA skips Add.
- Life cannot collect a birthday in place.
- Search placeholder promises Finance, then asks the user to open Finance.

**Editing and correction**

- Finance asset and transaction Edit worked and updated totals.
- Habit check-in toggle undid XP.
- Media Save offered Undo.
- Trip Edit is a short modal.
- Birthday can be removed after save.

**Lost context**

- Birthday save stays on Settings.
- Direct Settings section URLs fall back to Hub, even if the user came from Pixels Birthday.
- After lock, Search forgets Finance names until Finance is opened again.
- Unsaved Media Reading is invisible on Now and Hub.
- Unknown URLs drop the whole shell.

**Cognitive overhead**

- Passphrase is login, vault, unlock, API keys, backup, and username change.
- Finance lock also gates Health, Photos, Notes, and Search names.
- Two Searches on Media.
- Two homes for PTO and FlightAware.
- Town map vs Buildings list vs switcher vs Health.

---

## 8. Mobile, desktop, keyboard, accessibility notes

Observed interaction, not a full WCAG audit. Screen reader was not run.

| Concern | Desktop 1280 | Phone 390 |
| --- | --- | --- |
| App switcher | Seven labeled links | Top disclosure + Sections in |
| Hub | Two-column cards | Single column; greeting wraps; Next trip below fold |
| Finance sections | One row of 9 | Two wrapped rows |
| Media sections | One row of 10 | Two wrapped rows |
| Town Today | Always visible | Drawer |
| Settings | Index groups + Back | Header label Apps |
| Search | Header + Ctrl+K | Header icon |
| One-handed reach | Pointer can hit the top bar | Primary chrome is top-only |

Desktop power-user path that worked: switcher across all seven apps, agenda, Planning, Imports, Bills, Pay, Terminal, Media library, Admin.

Keyboard: suite commands are Hub-centric. Pixels documents arrows. Town Clinic says dragging does not open stations and names station buttons. Target sizes of header Search, switcher, and account met ~44 px in the phone measurement.

Skip link is real. Arrival focus on Hub did not put it first in the Tab order.

---

## 9. Highest-value usability opportunities

Opportunities only. This audit does not implement them.

1. **Show the trip date form immediately** and treat Flight/Calendar as alternate starts.
2. **Put Day on Pixels** and collect birthday on Life, then return to Life after save.
3. **Make Media Reading an immediate action**, or make Save changes look like the required commit. Point empty Now at Add as well as Search. Give Now cards enough width for the title and status.
4. **Unknown URL page** with Hub and Search.
5. **Load Finance names for Search after unlock**, or keep the “Open Finance…” sentence and drop the vaguer partial-load line when names are simply absent.
6. **Phone: keep Town Today open**, and split Media’s 10 destinations into collections vs tools.
7. **Collapse PTO first-run** to starting balance + as-of date.
8. **Use the typed city as the location query**, and show the chosen place on the trip.
9. **Hub first paint:** reserve card space; keep empty Next trip / In progress / Town cards with a next action.
10. **Put Lock Finance and Settings on a stable map.** Phone Settings should not say Apps.
11. **Clinic: default Measured on to today**, and show the latest weight on the room after save.
12. **Suite-wide shortcut help**, and keep `N` / `?` from dying off Hub if they are advertised as workspace keys.
13. **Search destinations:** habits, Settings sections, Health rooms, Pixels Day. Keep Finance amounts and Health values out of the server index.

---

## 10. Unverified or incomplete flows

| Flow | Status |
| --- | --- |
| Invitation enrollment / closed signup | Not walked; e2e signup was open |
| Vault setup as a separate page | Not shown; bootstrap unlocked Finance |
| Bank CSV / Fidelity import | Imports page opened; no file import |
| Holdings add, bills, pay, planning tools | Nav presence only |
| Travel flight lookup, calendar booking import, Memories | FlightAware unset; Terminal opened empty |
| Media movie/TV/game provider add | Search incomplete without TMDB/RAWG; books worked |
| Immich photos and Obsidian notes connect | Forms seen; no synthetic servers |
| Calendar feed URL mint | Blocked on HTTP origin |
| API key create / Finance API enable | Page seen; key not minted |
| Passphrase change, backup, restore | Settings Finance seen; not executed |
| Admin invite / second user / reset | Admin page opened; no second user |
| Town games play, Workshop buy, Home decorate | Pages opened; play not completed |
| Weekly review save | Form seen; not saved |
| Gym workout | Empty Gym seen; no session |
| Clinic records list after weight save | Weight saved; records panel not opened |
| Pixels table view, photo timeline with Immich | Table control seen; Immich not connected |
| Screen reader pass | Not run |
| IDE browser walk of private crypto | Not used; measurement used local Chromium |

The first Media walk stopped on a duplicate Search button name; the follow-up completed add, unsaved state, save, Now, and Hub. The first mobile walk stopped before Media; the follow-up completed phone Media, Town Today, Finance Activity, and Settings. Trip location was completed on a later probe after the correction walk missed the Place search field.

---

## 11. Blockers encountered

- Measurement used local Chromium on port 8874. Port 8873 was left free.
- Provider keys absent: Media search incomplete; flights not live.
- Calendar feeds require HTTPS.
- Finance lock is easy to miss unless a Finance screen is open.
- Weight save confirmation is off the Clinic room view; records were not opened.

---

## 12. Summary

The suite has a coherent switcher, working deep links, honest lock copy, and short correction paths for money, trips, and habits. First-run account creation is short and unlocks Finance automatically.

The expensive usability problems are extra gates before the real form (trip start mode, PTO policy, Media Save changes, Life birthday), split maps (Health/Town, Settings/apps, Pixels Day/Birthday), Search that drops Finance names after lock, phone chrome that hides Today and wraps Media, Hub first paint that looks empty, and JSON 404s. Later lock asks for the passphrase again for Health and Search as well as Finance.
