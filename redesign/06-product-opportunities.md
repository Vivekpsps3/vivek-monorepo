# Product opportunities

Agent 6 — Product Opportunities. Audit date: 25 December 2026.

This document asks what the suite could become if today’s screens did not bound imagination, then brings those ideas back to the product that actually exists: a personal workspace with encrypted Finance and Health, owner-scoped Travel and Media, Town as a living place, Pixels as a dated memory atlas, Hub as the morning desk, Settings as the control room, and a public portfolio that never loads private life.

Nothing here is an implementation plan, a redesign of shipping UI, or a request to clone Linear, Things, Notion, or a generic life-OS. The owner’s day is the design constraint: money that stays in the browser, trips and leave, a media journal, habits and a town, workouts and vitals, photos and notes that already live elsewhere, and a public face for work.

## How to read this

- **Shipped** means described in `FEATURES.md` and present in the apps.
- **Planned** means an open GitHub issue, a packet in `planning/`, or a proposal that is not yet selected.
- **Extension** means a natural next slice of a planned or shipped loop.
- **Net-new** means a capability the suite does not yet own.

The live execution queue currently lists only operational leaves: OPS-06 (#277) and QA-05 (#492). Garage (#755, G01–G15 / #756–770), Cards (#195), and Sidequests (#194) are open proposals. They are not queued work.

`gh` access worked for this repository. Issue bodies, states, and the open-issue list were readable. Local `planning/` docs were complete enough to distinguish Garage slices from later ideas. No private vault, Immich library, or Obsidian note body was opened.

One documentation lag is worth naming: `planning/product-revamp/roadmap.md` still lists Immich, Obsidian, Home frames, and World retirement as remaining. `FEATURES.md`, Pixels routes, and Settings connections show those surfaces already shipping. Opportunities below treat dated photos, dated notes, and the Pixels day as current foundations.

---

## What this product uniquely is

The suite is a **private harbor for one person’s recorded life**.

Finance is a browser vault: net worth, ledger, recurring cashflow, and speculative planning stay separate. Travel owns trips, leave math, and multi-currency costs. Media owns catalog identity and a personal journal. Town owns habits, rooms, Health projections, and a cosmetic game. Pixels owns Year, Day, Life, and Photos. Hub composes bounded summaries. Search finds Travel and Media, plus unlocked Finance names. Calendar feeds export Travel and Media dates. The public site is a portfolio plus a browser encryption demo.

The rare combination is already here:

1. **Honest data planes.** Posted spend, planned trip cost, budget-kept weeks, habit streaks, and Health measurements are different facts. The product refuses to mash them into one score that lies.
2. **Server-blind private money and body data.** Finance and Health plaintext stay in the browser. Town receives stages and counts. Lock clears projections immediately.
3. **Dated memory without becoming a photo or note app.** Immich and Obsidian remain the owners. Pixels and Town rooms display selected days and open the originals.
4. **A place, not only a dashboard.** Town rooms, Terminal, Theater, Library, Music bar, Arcade, Clinic, Gym, and Hall make ordinary records feel like a coastal town the owner can walk.
5. **A public/private split.** The portfolio can be shared. Private tracking never loads on those pages.

The opportunity is to make that combination the thing the owner opens every morning: a desk that knows what today needs, a town that shows whether the day is being kept, and a memory atlas that makes yesterday worth looking at.

---

## The morning the owner should want

A daily-driver product earns the first open of the day. Today Hub already greets by date, offers Quick add, shows Up next from Travel and Media, a next trip, in-progress Media, net worth when unlocked, and a Town habit count. That is a useful desk. It is still a collection of cards.

The morning that would make this suite irreplaceable:

1. **What needs me today?** Bills, trip reminders, next episode, habit lots, a Garage date if the owner opted in, a checkup if one was recorded.
2. **What kind of day is this?** Away on a trip, a workday with PTO remaining, a rest day after a logged workout, a quiet day with one book in progress.
3. **What did yesterday leave behind?** A Pixels day: photos, a note excerpt, a finished episode, a trip city, a concept marked understood. Memory is the reason to return when nothing is due.
4. **One action I can finish in under a minute.** Check a habit, mark the next episode, unlock and glance at cashflow, log a measurement, update an odometer.
5. **A reason to linger.** Town at the current hour of light, a resident line, a keepsake from a completed trip, Harbor Rhythm for thirty seconds. Delight after the practical work, never in front of it.

The rest of this document is how each application, and the seams between them, can serve that morning without inventing a second ledger or leaking private facts.

---

## Daily-driver loops by surface

### Hub — the morning desk

**Shipped loop.** Open `/hub`. See date, Quick add, Up next, destination pins, next trip, Media continuation, net worth, Town progress. Expand `/hub/agenda` for a bounded window. Search with Ctrl/Cmd-K. Lock Finance without leaving the suite.

**Gaps.** Hub’s Up next sources are Travel and Media. Finance contributes bills due this week only after unlock. Town is a count, not today’s lots. Pixels is a pin, not a memory. Health, weekly review, concepts, photos, and notes stay one or more navigations away. Quick add covers trip, media, transaction, measurement, and workout. It does not cover a habit check-in, a Garage reading, or “open yesterday.”

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Today strip.** A compact row of today’s habit lots with the same check-in the Town Today drawer uses. | Extension of Hub + Town | The first useful act of the day should not require entering the town scene. |
| **Yesterday card.** One Pixels day preview: score sources as words, one photo thumbnail if connected, one note title if connected, links into `/pixels/day`. | Extension of Pixels day | Memory is the morning hook when the agenda is empty. |
| **Away-now mode.** When Travel reports a trip whose inclusive span contains today, Hub leads with that trip’s local day, next transport, and open reminders. | Extension of Travel “Away now” postcards | A travel day is a different morning. The desk should change shape. |
| **Unlock once, see the private morning.** After vault unlock, Hub can show bills due, budget-kept this week as a kept/not-kept word, and a Health chip — still no amounts in Town payloads. | Extension of existing lock rules | The locked Hub is honest. The unlocked Hub should feel complete. |
| **Sunday close.** On the week’s last day, Hub offers the existing weekly review and last week’s Pixels span. | Extension of `/town/review` | Reflection already exists. The desk can invite it without awarding XP. |
| **Quick add: check in, log reading, open yesterday.** Same editors, same return context. | Extension of Quick add | Capture belongs on the desk. New stores do not. |

Hub should stay a desk. Town stays a place. Pixels stays an atlas. The morning succeeds when those three are one glance apart.

### Finance — the vault the owner trusts

**Shipped loop.** Unlock. See Home: net worth, this month’s cashflow, category spend. Import bank CSVs. Reconcile posted vs scheduled. Plan without changing facts. Lock. Travel can link one posted transaction to a trip cost for the session. Treasury and Pixels consume budget-kept projections.

**Gaps.** There is no stored historical net-worth series. Cards (#195) is an unselected proposal. Search only sees account, holding, and bill names. Trip spend is a session link, not a durable trip ledger. Month-end is a set of pages, not a ritual. Subscriptions and bills are lists; they are not a “what renews this month” wallet.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Month close.** A guided pass: import coverage, unclassified credits, bills that posted, cashflow vs plan, budget-kept result. Writes nothing the owner did not confirm. | Net-new ritual on existing engines | The owner already has the facts. The missing product is a monthly sitting. |
| **Encrypted month-end snapshots.** Optional owner-triggered net-worth and cashflow snapshots stored in the vault, with source dates. Charts stay labeled as snapshots, never as a reconstructed history from today’s holdings. | Net-new, vault-owned | `FEATURES.md` is explicit: there is no stored historical net-worth series. A snapshot the owner takes is honest. A guessed series is not. |
| **Cards as a Finance room.** Select #195: card gallery, payment dates, annual-fee renewals, benefits used. Link existing liabilities. Never become a second bank feed. | Planned proposal | Credit cards are a daily object. The current liability row is true and visually mute. |
| **Trip envelope.** Before a trip, a vault-side planned envelope by currency. After, session links to posted transactions remain the only join. Totals stay per currency. | Extension of trip-spend | Travel already keeps planned, booked, and posted separate. Finance can hold the private envelope. |
| **Pay-day morning.** On a dated payday, Home leads with expected vs posted income and the overlap adjustment already computed. | Extension of Pay + cashflow | Payday is a real morning. The engine already knows the rules. |
| **Subscription season.** A yearly view of subscription anniversaries and price changes the owner recorded. | Extension of Bills | Recurring cost is where quiet leakage lives. |
| **Merchant stories.** From Activity, a merchant page: first seen, last seen, typical amount, linked trip if tagged. Still the same ledger. | Extension of Activity | “What is this charge?” is a daily question. |

Finance should keep refusing to become a budgeting religion. The opportunity is clearer questions: What do I have? What moved? What is due? What did this trip actually cost? What did I decide last month?

### Travel — trips as lived days

**Shipped loop.** Plan from flight/date, calendar booking, or manual. Day itinerary, maps with text fallback, PTO allocation, multi-currency costs, Terminal hall, memories page, calendar. Hub shows the next trip and next action. Town Inn credits eligible trips. Pixels counts trip days.

**Gaps.** A trip in progress does not yet reshape the whole suite. Packing, documents, and “what I need in this city today” are owner notes, not a travel-day companion. Memories exist as a page; they are not yet the default way a past trip opens. People and places beyond saved destinations remain distant discovery in `connections.md`.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Travel-day companion.** For Away now: today’s city, lodging, transport with scheduled/estimated/actual kept distinct, local reminders, parking, and a link to that Pixels day. | Extension of trip detail + Terminal | The itinerary already has the facts. The missing product is a day-of view. |
| **Packing and documents as trip-owned checklists.** Owner-written items, optional, no inference from Health or Finance. | Net-new, Travel-owned | Leaving the house is a travel job. A checklist is not a second itinerary. |
| **Leave year planner.** A calendar of remaining PTO, trip charges, and policy-year reset, using the existing leave engine. | Extension of PTO | “Can I take this week?” is the Travel question that is not a trip. |
| **Postcard after return.** The day after a completed trip, Hub and Town offer the memories page: span, city, photos and notes if connected, costs if unlocked. | Extension of `/travel/memories` | Return is when memory is richest. Town already credits the next day. |
| **Connection day.** Overnight and date-line legs already have wording. A dedicated connection view: sit-time, terminal, next gate as the owner typed them. | Extension of flight cards | Airports are where travel UI usually fails. |
| **Home airport defaults.** Saved home city, usual airports, and PTO workweek as Travel preferences. | Extension of Travel settings | Repeat trips should not retype the owner’s life. |

Travel should stay a planner and a log. It should not become a booking marketplace, a social trip feed, or a location tracker.

### Media — nights, commutes, and shelves

**Shipped loop.** Now, Library by kind, Search, Calendar, detail with progress/rating/note. Mark next episode from Hub. Theater, episode lounge, reading hall, Music bar, Arcade cabinet. Town Library and keepsakes reflect eligible completions. Pixels counts Media activity.

**Gaps.** Media is excellent at tracking and weaker at the moment of choosing. “What should I watch, read, or play tonight?” is still a library walk. Music does not play. Theater does not play. That restraint is correct. The missing product is a **night desk**: continue, finish, or start, using only saved facts.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Tonight.** A Media home mode: next episode, current book page if recorded, a want-to film, a paused game. One continue action each. | Extension of Now | Evening is Media’s morning. |
| **Finish line.** When a series, book, or game is one step from done, Now and Hub say so in words. Completion still requires the existing action. | Extension of progress | Endings are memorable. The journal already knows the remaining count when metadata exists. |
| **Rewatch and reread as explicit history.** A new decision, as `applications.md` already notes. A second viewing date without erasing the first. | Net-new Media decision | Memory wants more than one date. Completion is not a full history. |
| **Seasonal shelf.** Owner-made shelves: “winter books,” “films for a trip,” with no provider recommendation engine. | Extension of tags | Tags exist. A named shelf is how a person actually chooses. |
| **Listening log without playback.** Date, album or song, optional note. Music bar stays a catalog. External link remains the play path. | Extension of music membership | The owner may want “I listened” without turning the suite into a player. |
| **Trip media.** From a trip, pin saved films or books for the journey. Links only. | Cross-app, Media-owned saves | Long flights are a Media occasion. Travel should not copy the library. |

Media should keep provider I/O explicit and saved reads database-only. Delight is the shelf, the ticket stub, the next-episode press — not a recommendation feed.

### Town — presence, habits, Health, and play

**Shipped loop.** Found a town, check habits, see Library/Inn/Treasury, enter rooms, decorate Home, play Memory Shelves and Harbor Rhythm, talk to residents, run chapters, log Clinic and Gym in the vault, write a weekly review. Hub shows level and today’s habit count.

**Gaps.** Town is rich once entered and quiet on Hub. Health is private and complete enough for Clinic/Gym, and still absent from the morning desk except as a destination pin. The game layer can feel like a second product if it outruns the practical rooms. Residents are authored; they do not yet make the town feel like it noticed yesterday.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Town as optional home.** Settings already has Game preferences. An owner who wants Town as `/` after sign-in should be able to choose it, with Hub one action away. | Extension of arrival (design.md already compared this) | Some mornings want a place. Some want a desk. The owner should choose. |
| **Habit check-in from Hub and Quick add.** Same Town write path. | Extension | Daily driver. |
| **Health morning chip.** After unlock: last night’s sleep or this morning’s weight if the owner logged them, otherwise “Clinic.” Values never enter Town server payloads. | Extension of Health projections | Body data is daily. Stages on the exterior stay coarse. |
| **Workout continue.** If a Gym draft exists, Hub and Gym lead with Resume. Rest timer stays local. | Extension of Gym | Interrupted sessions are the common case. |
| **Seasonal town light.** Authored dawn/day/dusk/night palettes tied to local hour and the existing theme, with reduced-motion stills. | Delight, existing art language | A town that changes with the hour is a reason to open it. No weather API required. |
| **Resident notice of real rooms.** A resident line that points at a room the owner actually used this week: “The reading desk still has your book.” Links only. No grading. | Extension of residents | Presence without a chatbot. |
| **Keepsake walk.** After a finished book, film, or trip, the keepsake shelf is offered from Hub once, then lives in Town. | Extension of keepsakes | Completion should leave a trace the owner can find. |
| **Sidequests as a Town-adjacent cabinet.** Select #194: experiences, not obligations. Optional Travel/Media links. No XP. | Planned proposal | Habits answer “what am I keeping up?” Sidequests answer “what haven’t I tried?” |

Town should keep practical rooms ungated. Stamps stay cosmetic. Health stays encrypted. The town earns daily love by being a true picture of kept days, not by adding more currencies.

### Pixels, World, and the Library study — memory as a calendar

**Shipped loop.** Year grid, Life weeks from birthday, Day with named facts, photos, notes, concepts, keepsakes. Photos tab across the Immich timeline. World URLs redirect to a Pixels day. Library study owns concepts and a notebook desk that opens existing notes.

**Gaps.** Pixels is powerful and still a destination. Hub does not currently show the 13-week miniature that `FEATURES.md` describes; Hub specs assert `/api/pixels` is not requested. Day is a list of sources more than a composed memory. Life is a poster; it is not yet a ritual for birthdays or year ends. Concepts can be marked understood; they are not yet a practice of return.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Restore a Hub year-strip, or replace it with Yesterday.** Either the documented miniature or a single yesterday cell. One of these should exist. | Extension / documentation alignment | The morning atlas is currently a pin. |
| **Composed day.** Day as a short narrative order: trip city, photos, notes, media finished, habits, optional unlocked Health/Finance sections. Sources stay independent. | Extension of `/pixels/day` | A day should read like a day. |
| **On this day.** Same month-day in prior years: trips, completions, photos if connected. Empty years stay empty. | Net-new Pixels view | Memory across years is why Life exists. |
| **Year-end poster.** In late December, Life and Year offer a printable, private recap of recorded days, trips, and completions. No public share. | Delight + Pixels | The audit date is a reminder: year boundaries are emotional. |
| **Concept return.** Study offers “understood on this day last year” and a quiet prompt to reopen a concept. No streak. | Extension of Library study | Learning sticks when it comes back. |
| **Photo walk.** From Photos, step day by day with keyboard, opening Immich for the original. Counts still do not score. | Extension of Photos tab | The timeline is already there. Walking it is the experience. |
| **World as a named memory mode of Pixels.** Keep the redirect. Give “World” a visible meaning: dated terrain of activity, still opening the day. | Extension of retired World | The name still appears in Town and docs. The product can keep the poetry without a second renderer. |

Pixels must keep refusing to treat a missing day as a bad day. Empty is unrecorded. That honesty is the feature.

### Search — the life index

**Shipped loop.** Two characters, Travel trips/places/plans, Media titles, unlocked Finance names, recents as `{app, kind, id}`.

**Gaps.** Search cannot find a habit, a concept, a Gym exercise, a Garage vehicle, a Pixels date, a Settings section, or a Town room. Finance transaction search stays inside Activity. That is correct for the server. The browser could still search unlocked local names the owner already loaded.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Destinations and rooms.** “clinic”, “pto”, “imports”, “year” open routes. | Extension of search | Keyboard owners live in Ctrl/Cmd-K. |
| **Unlocked local index.** Habits, concepts, exercise names, card nicknames if Cards ships, vehicle nicknames if Garage ships. Browser-only. Lock drops them. | Extension with vault rules | Names the owner already decrypted can be found without a server index. |
| **Date jump.** A query that is a date opens that Pixels day. | Extension | Memory retrieval is often a date. |
| **Keep Media discovery separate.** Provider search stays in Media. | Existing invariant | Finding a saved book and discovering a new one are different acts. |

Search should become the fastest path to a known thing. It should not become a second database.

### Settings — the quiet control room

**Shipped loop.** Account, profile/birthday, appearance, game, Flight schedules, time off, Finance lock, API keys, calendar feeds, photos, notes.

**Gaps.** Settings is complete as a list and thin as a story of “what is connected, what is locked, what will I see tomorrow.” Connector health exists in spirit (photos/notes sections) and could be the owner’s confidence surface.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Connection board.** Photos, notes, flights, calendars, price checks: last success, last failure, disconnect, return to the task that sent the owner here. | Extension of Connections | Daily trust depends on knowing a source is alive. |
| **Morning preferences.** Start page (Hub or Town), Hub private sections, Garage-in-Hub opt-in when G15 exists, reduced motion, sound. | Extension of Preferences | Daily driver settings belong together. |
| **Vault day.** Lock timeout, last unlock device as the browser already knows it, recovery reminder without nagging. | Extension of Finance settings | Encryption is a daily practice. |
| **Export day.** One place that points at Finance recovery, Travel/Media data the owner can already reach, Garage redacted report when G14 exists. | Extension | Leaving with one’s records is part of ownership. |

### Public site — the front door

**Shipped loop.** Home, Work, About, Secrets. Workspace entry. No private tracking.

**Gaps.** The portfolio is a professional face. It does not need Town. It can still feel like the same craft: type, paper, teal, the encryption demo as a true explanation of how the private suite thinks.

**Opportunities**

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Craft continuity.** Public pages share the coastal paper/ink language already in the design guide, without private widgets. | Delight | The owner’s public and private work should feel made by the same hand. |
| **Secrets as a teaching room.** The ECDH demo can explain, in public language, why Finance unlocks in the browser. No vault, no account state. | Extension of Secrets | Visitors who care about the work will care about this. |
| **Selected writing.** Optional public notes or project logs the owner chooses to publish, stored as public content, never as a window into Media or Obsidian. | Net-new, public-owned | A portfolio grows. Private journals stay private. |
| **No life dashboard on `/`.** | Invariant | The public site’s opportunity is restraint. |

### Garage — planned, not shipped

**Planned loop (#755, #756–770).** Encrypted vehicle books. Add a car, record mileage, set owner-chosen reminders, log a visit, undo, archive. Extensions: observations and appointments, renewals, tires, fuel/charging, cost drill-through, import, redacted print, opt-in Hub dates.

**Status.** All sixteen issues are open. Garage is absent from `routes.ts` and from the live queue. Architecture places it beside Pixels, in the vault, with no Town XP and no calendar feed.

**Opportunities beyond the written slices** (only after the core loop is real):

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Shop-day phone loop.** Already the Garage thesis: log a visit before the receipt is put away. | Planned core | This is the daily-driver test. |
| **Trip + car.** A Travel day can link a Garage vehicle as the owner’s transport for that span. Mileage stays in Garage. | Cross-app link | Road trips are both apps. |
| **Pixels day for a service visit.** After unlock, a day can name “service visit” with an opaque Garage link. No prices on the server. | Cross-app projection | A repair day is a life day. |
| **Finance link, session-scoped.** Same pattern as trip spend: one posted transaction linked to one visit amount, counted once, cleared on lock. Garage G12 already forbids a second bank feed. | Extension of G12 + trip-spend | Ownership cost and the ledger should meet without merging. |
| **No Town garage building in v1.** Architecture already says Town must not depend on Garage. A later cosmetic cameo is optional and must not score. | Constraint | Vehicles are private maintenance, not a game lot. |

Garage is the strongest unbuilt practical app. It should ship as specified before any of the cross-app cameos.

---

## Cross-app connections

The suite already has a connection style worth keeping: **narrow projections, source-owned writes, lock clears private joins, missing sources stay visible as missing.**

Existing joins:

- Travel cost ↔ one Finance transaction, session-only, counted once.
- Finance budget-kept → Treasury, Pixels, World chests.
- Media/Travel activity → Town Library/Inn XP and Pixels counts.
- Immich/Obsidian → Pixels day, Home frames, Terminal gallery, Library notebook.
- Health stages/counts → Town exterior; values stay in Clinic/Gym.
- Calendar feeds → Travel + Media only.
- Search → Travel + Media + unlocked Finance names.

**Connections worth building next**

1. **The day as the join key.** Pixels day is already the meeting place. Every new source should be able to appear there as a named fact with its own unavailable state. That is cheaper and safer than a universal event bus.
2. **The trip as the second join key.** Terminal, memories, Pixels trip days, Inn credit, trip spend, optional Garage vehicle, optional Media pins. One trip id, many owners.
3. **The week as the third join key.** Weekly review, budget-kept week, habit-streak week, Pixels Life week. These weeks are already documented as different. A Sunday Hub can show them side by side with labels, never as one blended score.
4. **Unlock as a suite event.** One unlock should refresh Hub private chips, Search names, Treasury, trip spend, Health rooms, weekly review, and later Garage. One lock should clear all of them. This is already the architecture; the product opportunity is making the unlocked suite feel like one morning.
5. **Calendar feeds stay conservative.** Adding Finance, Health, or Garage to an ICS URL would put private dates on a capability token. Garage G15 already refuses feeds. Keep that refusal unless the owner explicitly designs a new threat model.
6. **People and places.** `connections.md` leaves this as distant discovery. A later map should use owner-recorded facts only. No location history collector.

**Connections to refuse**

- A universal activity score that mixes money, body, and habits into one number.
- Server-side Finance or Health search.
- Town XP for spending, mileage, or unlocking the vault.
- Copying Immich originals or Obsidian bodies into SQLite.
- Auto-completing habits from Media, Travel, or Health.

---

## New experiences that do not exist yet

These are product ideas, not queued work. Each names an owner so it cannot become a shell-side second store.

### 1. The Harbor Morning (Hub + Town + Pixels)

A composed first screen: today, yesterday, away-now if traveling, one continue action. Uses existing projections. This is the highest-leverage net-new experience because it changes the daily open without a new database.

### 2. Month Close (Finance)

A monthly sitting with coverage, classification, and a snapshot. Owner: Finance vault.

### 3. Travel Day (Travel)

A day-of companion for Away now. Owner: Travel.

### 4. Tonight (Media)

A choosing desk for the evening. Owner: Media.

### 5. On This Day / Year-End Poster (Pixels)

Memory across years and a private December recap. Owner: Pixels.

### 6. Garage (planned)

The maintenance log. Owner: Garage vault books. Ship #756–762 before extensions.

### 7. Cards (proposed #195)

A wallet inside Finance. Owner: Finance.

### 8. Sidequests (proposed #194)

A stamp cabinet of tried things. Owner: a future Sidequests vault collection.

### 9. Household shelf (net-new, later)

Warranties, appliance manuals as owner notes, home tasks that are not habits. This is adjacent to Garage renewals and Cards renewals. It should wait until those two exist, or it will become a junk drawer. If built, vault-owned, no notifications required.

### 10. Kitchen / recipes (net-new, later, easy to make toy-like)

Only valuable if tied to Sidequests (“cook a dish from a place you’ve never visited”) or a trip city. A full recipe manager is a different product. Prefer a Sidequests memory over a new app.

### 11. Work journal (net-new, later, privacy-sensitive)

The owner’s public work lives on the portfolio. A private work log would mix employer context with a personal suite. Obsidian already owns notes. Prefer a dated-note link on Pixels over a new work app.

### 12. Offline / installable suite (net-new platform)

A phone-first owner logging a Garage visit or a habit needs the shell to survive a bad connection with honest stale states. Garage’s failure contract already asks for this. A suite-wide stale snapshot is a platform opportunity, not a new app.

---

## Delight and craft

Delight here is the feeling that the suite was made for this life.

**Light and hour.** Town and Hub can share a dawn/day/dusk/night wash. Dark mode is already a lamplit variant. Hour-based light is craft, not a weather product.

**Sound that stays off.** Harbor Rhythm and Town already default sound off. A single wooden tick on a confirmed habit check-in, after a gesture, is enough. Silence is the default luxury.

**Objects that remember.** A Home frame with yesterday’s photo. A Terminal postcard for the last trip. A Theater ticket for a recorded watch date. These objects already exist as rooms. The craft is making the bound photo or keepsake feel inevitable.

**Unlock as opening a chest.** The vault flow is a security step. It can also be a small ceremony: the Hub private chips appear, Treasury lights, Clinic values return. No extra animation required; the state change is the delight.

**Completion traces.** Marking the last episode, finishing a book, returning from a trip, closing a Garage visit with Undo visible. Each already has or will have a write path. The craft is a keepsake, a postcard, a next threshold — then quiet.

**Print and paper.** Pixels Life as a poster, Garage redacted history, a trip day sheet. Paper is how memory leaves the screen without becoming a social post.

**Empty states that invite without scolding.** The suite already distinguishes empty, locked, unavailable, and unrecorded. Keep that voice. A blank Pixels day is a quiet day, not a failure.

**What would cheapen it.** Streak-loss shame, loot, public leaderboards, resident chat models, autoplaying Town on Hub, scoring photos, congratulating spend.

---

## What would make the owner open this every morning

Ranked by daily pull:

1. **Today is obvious.** Habits, due items, next episode, trip-if-away, unlock-if-needed.
2. **Yesterday is beautiful.** One memory card from Pixels.
3. **The town noticed.** Habit lots, light, a keepsake, a resident line that points at a real room.
4. **Capture is one gesture.** Quick add and check-in without a tour of apps.
5. **Private things stay private.** Lock is fast. Public pages never leak. Search does not invent a Finance index.
6. **The year is accumulating.** Pixels fills in. Life lengthens. The owner can feel time without being graded.
7. **Occasional depth is waiting.** Month close, travel day, tonight, Garage shop day, Sunday review.

If only one product bet is taken from this audit: **make morning Hub a composed day, with Town check-in and yesterday’s memory, while keeping every fact in its owner.**

---

## Risks

### Privacy

- Hub, Search, and Pixels are the leak surfaces. Every new chip needs a locked state, an owner check, and a clear-on-lock path.
- Calendar feed tokens already expose Travel and Media titles to anyone with the URL. Expanding feeds is a threat-model change.
- Garage identifiers, Health values, Finance amounts, note excerpts, and photo thumbnails have different rules. A “day narrative” must not flatten them into one payload.
- Public site work must never load session tracking “for convenience.”

### Encryption and recovery

- Garage, Cards, Sidequests, snapshots, and Household all want vault collections. Each needs recovery, lock, reset wording, and collection-policy parity. Garage G01 exists because this is hard.
- Snapshots and high-frequency fuel logs can blow book and backup caps. Garage architecture already warns about 384 KiB books and vault-wide restore limits.
- API keys and Finance enable already change the server-blind story for ledger reads. New features should not quietly widen `/api/finance/*`.

### Complexity

- The suite already has many rooms. A new app is justified by a new object: vehicle book, card, sidequest. A new dashboard is rarely justified.
- Hub can become a junk drawer of chips. Pins exist. Opt-in exists for Garage. Use both.
- Cross-app links fail when sources lock, delete, or go stale. Every join needs those states.

### Toy-like features

- More minigames, more residents, more currencies. Town already has a complete game layer. New play should be rare and optional.
- Sidequests can become a chore list if due dates appear. The proposal correctly forbids them.
- Seasonal art is delight. Seasonal quests with FOMO are a different product.
- A recipe app, a social feed, or a public life poster would pull the suite off its harbor.

### Operational

- The live queue is operations and release rehearsal. Product ambition that ignores backup restore and alert activation builds on sand.
- Connector features depend on Immich reachability and a readable notes directory. Unavailable must stay distinct from empty.

### Documentation drift

- Roadmap tables and `FEATURES.md` already disagree in places (Hub Pixels miniature; remaining photo/note work). Product bets should follow shipping code and current issues, then update docs in the same change.

---

## Prioritization

### Now — make the existing suite a daily open

These use shipped owners and do not need Garage, Cards, or Sidequests.

1. **Harbor Morning on Hub:** today habits via Town’s write path, yesterday Pixels card, Away-now trip shape, unlocked private chips. Rationale: this is the daily-driver gap.
2. **Quick add and Search expansions that open existing editors and destinations**, including date jump to Pixels. Rationale: keyboard and capture loops.
3. **Tonight on Media Now** and **Travel-day companion** for an in-progress trip. Rationale: evening and travel days are the other two daily modes.
4. **Connection board in Settings.** Rationale: photos and notes only help if the owner trusts the pipes.
5. **Finish operational queue (OPS-06, QA-05)** before treating new product work as releasable. Rationale: the queue says so.
6. **Align FEATURES/roadmap with shipping Hub and Pixels.** Rationale: opportunity work needs a true map.

Garage core (#756–762) is **Now** only if the owner selects it. It is the strongest unbuilt practical app, and it is fully specified. It is not currently queued.

### Next — deepen ownership and ritual

1. **Garage core**, then G08–G15 one flow at a time, Hub opt-in last.
2. **Finance month close** and optional encrypted snapshots.
3. **Cards (#195)** if the owner wants a wallet; keep it inside Finance.
4. **Pixels composed day, On this day, year-end poster.**
5. **Sunday review invitation** and labeled week comparisons (habit week vs budget week vs Life week).
6. **Trip envelope and session-scoped Garage↔Finance links**, after Garage costs exist.
7. **Concept return** in the Library study.
8. **Town as optional post-login home**, hour-based light, keepsake offer after completion.

### Later — new objects and distant maps

1. **Sidequests (#194)** after vault collection policy has absorbed Garage-scale additions.
2. **Household shelf**, only after Garage renewals and Cards exist or are declined.
3. **People and places map**, owner-recorded facts only.
4. **Rewatch/reread history** in Media, as an explicit new decision.
5. **Installable/offline stale snapshots** suite-wide.
6. **Public writing** on the portfolio, public-owned.
7. **Kitchen memories** only as Sidequests or trip notes.

### Explicitly later or never, unless the owner reopens the threat model

- Push notifications and remote Garage alerts (Garage proposal refuses these).
- Finance/Health/Garage on calendar feeds.
- Wearable sync, bank aggregation, VIN lookup, location tracking.
- A chatbot resident or recommendation feed.
- Public sharing of Pixels, Town, or Health.

---

## Strongest opportunities

1. **Harbor Morning** — Hub that shows today, yesterday, and Away-now, with habit check-in. Highest daily value, no new store.
2. **Garage core (#755–762)** — the missing practical app, already designed, encrypted, phone-first. Strongest unbuilt ownership loop.
3. **Pixels as memory, not only a score** — composed day, On this day, year-end poster, Hub yesterday card. This is the emotional reason to return.
4. **Finance month close + optional snapshots** — honest history without inventing a net-worth series from today’s holdings.
5. **Travel-day companion and return postcards** — trips already have Away now, Terminal, and memories; the suite should change shape while the owner is gone and when they come back.
6. **Tonight in Media** — choosing is the unsolved daily Media job.
7. **Cards (#195)** — a beautiful, practical wallet inside Finance, still unselected.
8. **Unlock as a suite-wide morning** — one vault open should complete Hub, Search, Treasury, Health, review, and later Garage.

Sidequests (#194) is the strongest *playful* unselected idea. It should stay optional, encrypted, and free of due dates.

---

## Planning and issue access

| Source | Access | Notes |
| --- | --- | --- |
| Local `AGENTS.md`, `FEATURES.md`, app docs, `planning/` | Full | Garage, product-revamp, living-world, queue, and connections were readable. |
| `gh issue view` / `gh issue list` for `Vivekpsps3/vivek-monorepo` | Full | #755–770, #194, #195, #134, #304, #93, and the open list succeeded. |
| Live execution queue (`plan.py list --live`) | Full | Only OPS-06 #277 and QA-05 #492. |
| Private vault, Immich, Obsidian bodies | Not opened | Correct for this audit. Connector behavior taken from docs and FEATURES. |
| Production deployment | Not inspected | Opportunities are product-level, not a live UX recording. |

Garage issues #755–770 are **open proposals**, not implementation packets in the active queue. Cards and Sidequests remain discovery. Several parent trackers (#134, #304, PLACE-*, HEALTH-*, TOWN-*) remain open even where FEATURES describes the rooms as available; treat FEATURES and routes as the shipping map, and GitHub parents as scope trackers.

---

## Appendix: shipped vs planned vs net-new (short)

| Surface | Shipped daily loop | Planned | Net-new bets |
| --- | --- | --- | --- |
| Hub | Agenda, pins, trip, Media, net worth, Town count | Garage dates opt-in (G15) | Harbor Morning, yesterday card, Away-now shape |
| Finance | Vault, import, cashflow, planning, trip-spend link | Cards #195 | Month close, snapshots, payday morning |
| Travel | Trips, PTO, Terminal, memories, flight lookup | — | Travel-day companion, packing lists, leave-year planner |
| Media | Now, library kinds, rooms, next episode | Rewatch as a future decision | Tonight, seasonal shelves, optional listening log |
| Town / Health | Habits, rooms, game, Clinic, Gym, review | Sidequests cameo later | Hub check-in, hour light, Health morning chip |
| Pixels / World / Study | Year, Life, Day, Photos, concepts | — | Composed day, On this day, year-end poster |
| Search | Travel, Media, Finance names | — | Destinations, unlocked local names, date jump |
| Settings | Account, connections, lock, feeds | Garage pin | Connection board, morning preferences |
| Public site | Portfolio, Secrets demo | — | Craft continuity, optional public writing |
| Garage | — | #755–770 | Trip/Finance/Pixels links after core |
| Sidequests | — | #194 | Stamp cabinet of tried things |

The suite does not need to become more apps in order to become more daily. It needs the morning, the memory, and the few missing ownership loops — Garage, and later Cards — to feel like one harbor.
