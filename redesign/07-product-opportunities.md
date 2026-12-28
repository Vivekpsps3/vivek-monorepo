# Product opportunities — innovation pass

Agent 7 — Product Innovation. Discovery date: 25 December 2026.

This document asks what this ecosystem could become if the owner’s recorded life were treated as the product, and if today’s screens were treated as one possible arrangement of that life. It reads [06-product-opportunities.md](06-product-opportunities.md) as the daily-driver audit, then goes further: first principles, questioned assumptions, ambitious per-app ideas, cross-app experiences, daily loops, privacy risks, and a now/next/later sequence.

Nothing here is an implementation plan, a redesign of shipping UI, or a request to clone a life-OS, a social network, a bank, or a chatbot. No production files were changed. No vault, Immich library, or Obsidian note body was opened.

## How to read this

- **Shipped** means present in routes, owners, and `FEATURES.md` (with the known connector lag: photos and notes ship even where `FEATURES.md` is silent).
- **Planned** means an open GitHub issue or a local planning packet that is not queued.
- **Extension** means a natural next slice of a shipped or planned loop.
- **Net-new** means a capability the suite does not yet own.
- **Questioned** means an assumption the current product treats as settled.

The live execution queue still lists only OPS-06 (#277) and QA-05 (#492). Garage (#755, G01–G15 / #756–770), Cards (#195), and Sidequests (#194) remain open proposals. They are not queued work.

`gh` access worked. Issue bodies for #755, #194, and #195, the open-issue list, and `plan.py list --live` were readable. Local `planning/garage/`, `planning/implementation/cards.md`, and `planning/sidequests.md` were complete enough to distinguish designed slices from later ideas.

One documentation lag still matters: `FEATURES.md` describes a Hub 13-week Pixels miniature. Hub tests assert `/api/pixels` is not requested. This pass treats Hub as a pin to Pixels, and treats Pixels Year / Day / Life / Photos as the atlas.

---

## First principles

The suite is a **private harbor for one person’s recorded life**.

Five facts follow from that sentence.

1. **The scarce resource is attention at the moment of opening.** A product that is only complete after six navigations will lose to a notes app and a bank app. The first screen must answer a real question for *this* kind of day.
2. **The scarce resource over years is honest memory.** Photos, notes, trips, books, workouts, bills, and later service visits already exist as dated facts. The product becomes irreplaceable when those facts can be walked, compared, and returned to without being mashed into one score.
3. **Privacy is a product feature.** Finance and Health stay in the browser. Town sees stages and counts. Calendar feeds stay Travel and Media. Any innovation that needs a server-side life index, a public poster of Pixels, or a location history has left the harbor.
4. **Each fact has one owner.** Travel owns trips. Media owns the journal. Finance owns the vault. Town owns habits and the game. Pixels owns dated joins. Garage, if selected, owns vehicle books. Sidequests, if selected, owns chosen experiences. Hub, Search, and Town rooms may *show* facts. They may not become second stores.
5. **Delight is recognition.** The owner should feel that the suite noticed a real day: yesterday’s photos, a trip in progress, a book one chapter from the end, a car whose reading is stale, a card whose dining credit ends this month. Recognition without grading is the emotional product.

The combination that no category leader owns together is already here: server-blind money and body data, dated memory that does not copy Immich or Obsidian, a walkable town, and a public portfolio that never loads private life. Innovation should deepen that combination. It should not add a seventh personality.

### What “open this every day” actually requires

A daily open is earned by five returns, in this order:

| Return | Owner question | Current state |
| --- | --- | --- |
| **Need** | What needs me today? | Hub Up next covers Travel and Media. Bills appear after unlock. Habits are a Town count. |
| **Shape** | What kind of day is this? | Travel has Away now postcards. Hub still looks like a workday desk. |
| **Memory** | What did yesterday leave behind? | Pixels Day is a destination. Hub does not show yesterday. |
| **Capture** | What can I finish in under a minute? | Quick add covers trip, media, transaction, measurement, workout. Habit check-in, Garage reading, and “open yesterday” are absent. |
| **Linger** | Why stay after the practical work? | Town light, residents, keepsakes, Harbor Rhythm. These live one navigation away from Hub. |

Agent 6 named Harbor Morning as the highest-leverage composition of those five. This pass agrees, and then asks a harder question: after the morning is composed, what would make year three more valuable than week three?

The answer is **time as a first-class interface**. Days, trips, weeks, years, and a life already exist as keys. The suite should let the owner walk them.

---

## Assumptions worth questioning

These are not bugs. They are product bets that a later owner decision could reopen.

| Assumption | Why it exists | What happens if it is questioned |
| --- | --- | --- |
| Hub is the only private home. | NAV-03 selected compact Hub arrival. Town is one action away. | Some owners will want Town as `/` after sign-in. The desk and the place can both be homes if Settings owns the choice. |
| Apps are the primary navigation. | The switcher lists Hub, Health, Finance, Travel, Media, Town, Pixels. | The owner’s life is also organized by **day**, **trip**, **week**, and **year**. Those keys already exist. Making them walkable is cheaper than new apps. |
| Pixels Year is an activity score. | The score engine is honest, capped, and source-labeled. Photos and notes do not score. | After years of use, the emotional object is the **day**, the photo walk, and On this day. The score can remain a lens. It should not remain the only reason to open Year. |
| Town is a game with useful rooms. | XP, Stamps, chapters, residents, two minigames. Practical rooms stay ungated. | Town can also be a **spatial index**: buildings as the fastest path to a known record, rooms that change with the hour, keepsakes that accumulate. More currencies would cheapen this. |
| Finance is a set of pages. | Home, Have, Spending, Bills, Pay, Planning, Imports. Four planes stay separate. | Money has **rituals**: payday, month close, trip return, card renewal. The engines exist. The sittings do not. |
| Media is a journal of saved works. | Now, Library, Search, Calendar, explicit Save. | The unsolved daily job is **choosing tonight**. Tracking is already strong. |
| Travel is a planner. | Trips, itinerary, PTO, maps, Terminal, memories. | A trip in progress is a **mode of the whole suite**. Return is a second mode. |
| Health lives inside Town. | Clinic and Gym are Town rooms. The switcher also lists Health. | Body data is daily. A locked Clinic illustration on a morning desk is a worse invitation than a Health chip that says “Clinic” until unlock. |
| Search finds Travel, Media, and unlocked Finance names. | Server search must stay owner-scoped and server-blind for money. | Keyboard owners live in Ctrl/Cmd-K. Destinations, rooms, dates, habits, and later vehicle nicknames can be found without a server Finance index. |
| New value requires new apps. | Garage, Cards, and Sidequests each name a real missing object. | Most daily value is composition of facts the suite already holds. New apps are justified by new objects: a vehicle book, a card, a sidequest. |
| Empty means unrecorded. | Pixels refuses to treat a missing day as a bad day. | Keep that honesty. A later “quiet day I chose” mark, if ever added, must be an owner write. Inference would lie. |
| Calendar feeds are the suite calendar. | ICS tokens already expose Travel and Media titles. | An **in-app life calendar** can join more sources after unlock. Expanding the feed URL would change the threat model. |
| Intelligence means a model. | The suite currently has no chatbot and no recommendation feed. | Deterministic intelligence is enough: coverage gaps, stale readings, finish lines, On this day, payday overlap, import silence. A model that writes the owner’s life is a different product. |
| Phone is a smaller desktop. | Garage’s thesis is already phone-first. Hub and Town still assume a desk. | Capture loops — habit, odometer, measurement, next episode, shop visit — should survive a bad connection with honest stale states. |
| Year-end is a calendar accident. | Life and Year already exist. The audit date is 25 December. | Year boundaries are emotional. A private recap that uses recorded facts is a reason to return in December and again next December. |

---

## The product after years of use

Week-one value is capture and glance. Year-three value is return.

A suite that becomes more valuable with years of use needs objects that **accumulate without rotting**:

1. **Pixels Life** already draws one square per week since birthday. After a decade it is a poster of recorded weeks. It needs birthday, honest empty spans, and a reason to open it besides curiosity.
2. **Trip memories** already exist as postcards. After twenty trips they are an atlas of cities the owner actually recorded.
3. **Media completions** already have dates. After hundreds of books and films they are a personal canon, if rewatch and reread become explicit history.
4. **Habit history** already preserves archived streak runs. After years the lots are a picture of kept practices.
5. **Gym records and Clinic history** already live in the vault. After years they are a private body story, visible only after unlock.
6. **Finance snapshots**, if the owner takes them, become the only honest net-worth history. Today’s holdings cannot reconstruct last March.
7. **Garage books**, if shipped, become the biography of a vehicle: readings, visits, tires, renewals. A sold car’s archived book is a keepsake of ownership.
8. **Sidequest stamps**, if shipped, become a cabinet of tried things. The cabinet is the progression. There is no XP.
9. **Concepts** already have understood dates. After years they can return on the anniversary of understanding.
10. **Town keepsakes and Home frames** already bind real completions and photos. After years the rooms look lived-in because the owner lived.

The innovation bet: **make return as designed as capture**. Capture without return is a database. Return without capture is a museum of someone else’s life.

---

## Per-app opportunities

Each section names shipped ground, then ideas that go past the previous opportunities pass. Tables mark kind so a later planner can separate composition from new stores.

### Hub — modes of the day

**Shipped.** `/hub` greets by date, offers Quick add (`N`), Up next from Travel and Media, destination pins, next trip, Media continuation, net worth when unlocked, and a Town habit count. `/hub/agenda` expands a bounded window. Search is Ctrl/Cmd-K. Finance can lock without leaving the suite.

**Gap that remains after Agent 6.** Harbor Morning (today, yesterday, Away-now, check-in) is still the right first composition. Hub also has no sense of **season**. December, a payday, a Sunday, and a shop morning are different desks. A single card stack cannot serve all of them without becoming a junk drawer. Modes, with pins and opt-in, can.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Harbor Morning.** Today’s habit lots via Town’s write path, a yesterday Pixels card, Away-now trip shape, unlocked private chips. | Extension of Hub + Town + Pixels | Still the highest daily-open bet. No new store. |
| **Day-shape modes.** Hub chooses a lead from facts it already has: Away now, payday, Sunday, month-end, year-end week, quiet weekday. One lead, then the usual cards. | Net-new composition | A travel day and a Sunday should not share a hierarchy. |
| **Yesterday as a first-class Hub object.** One Pixels day: named sources as words, one thumbnail if photos are connected and unlocked, one note title if notes are connected, link into `/pixels/day`. | Extension of Pixels Day | Memory is the hook when the agenda is empty. |
| **Unlock completes the morning.** After vault unlock: bills due, budget-kept as a kept/not-kept word, Health chip, later Garage dates if G15 is opted in. Lock clears them in the same frame. | Extension of lock rules | The locked Hub stays honest. The unlocked Hub should feel finished. |
| **Quick add expands to existing editors.** Habit check-in, open yesterday, later Garage reading and visit. Same return context. | Extension of Quick add | Capture belongs on the desk. |
| **Seasonal Hub wash.** Dawn/day/dusk/night paper, shared with Town, reduced-motion stills. No weather API. | Delight | Hour is a fact the browser already knows. |
| **Hub stays a desk.** Town’s isometric scene does not autoplay here. | Invariant | Practical work stays in front of play. |

Hub’s job after this pass: **know what kind of day it is, then get out of the way.**

### Finance — rituals, history, and a wallet

**Shipped.** Unlock. Home shows net worth, this month’s cashflow, category spend. CSV import with receipts and Undo. Activity, Calendar, Bills, Pay, Planning. Four planes stay separate. Budget-kept projections feed Treasury and Pixels. Trip spend is a session link to one posted transaction. There is no stored historical net-worth series.

**Question.** Finance is treated as a place the owner visits to inspect numbers. The owner actually visits money at **moments**: payday, a bill that posted, a trip that ended, a month that closed, a card that renews. The engines already know most of those moments.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Month close.** Guided pass: import coverage, unclassified credits, bills that posted, cashflow vs plan, budget-kept result. Writes only what the owner confirms. | Net-new ritual on existing engines | The missing product is a monthly sitting. |
| **Encrypted snapshots.** Owner-triggered net-worth and cashflow snapshots in the vault, labeled with source dates. Charts say “snapshot,” never “reconstructed history.” | Net-new, vault-owned | `FEATURES.md` is explicit: no stored series. A snapshot is honest. A guessed series is not. |
| **Payday morning.** On a dated payday, Home leads with expected vs posted income and the overlap adjustment already computed. | Extension of Pay + cashflow | Payday is a real morning. |
| **Cashflow river.** Home’s empty well becomes a year of monthly posted vs scheduled cashflow, with numbers beside the chart and click-through to Activity. | Visualization on existing series | Design guide already asks for charts with nearby numbers. The well currently looks unfinished. |
| **Coverage silence.** If a confirmed import coverage ended weeks ago, Home says so in words and opens Imports. | Deterministic automation | Quiet leakage is often a missed CSV, not a missed budget. |
| **Merchant biography.** From Activity: first seen, last seen, typical amount, linked trip if tagged. Same ledger. | Extension of Activity | “What is this charge?” is a daily question. |
| **Subscription season.** Year view of anniversaries and owner-recorded price changes. | Extension of Bills | Recurring cost is where quiet leakage lives. |
| **Trip envelope.** Vault-side planned envelope by currency before a trip. After, session links remain the only join. Totals stay per currency. | Extension of trip-spend | Travel already keeps planned, booked, and posted separate. |
| **Cards as a Finance room (#195).** Gallery, Needs attention, benefits used, payment dates, annual-fee renewals. Link existing liabilities. Never a second bank feed. Never PAN/CVV. | Planned proposal | Credit cards are a daily object. The liability row is true and visually mute. Discovery is done. Implementation is unselected. |
| **Wallet Saturday.** After Cards ships: the Saturday journey already written in the Cards design — attention list first, gallery second, benefits as the distinctive feature. | Planned Cards loop | The discovery journey is already a daily-driver story. |
| **Year of money, private print.** After snapshots exist: a printable year of snapshot dates, cashflow months, and budget-kept weeks. No public share. | Delight + snapshots | Paper is how a private year leaves the screen. |

Finance should keep refusing to become a budgeting religion or a bank. The opportunity is clearer questions, honest history, and a wallet if the owner wants one.

### Travel — trips as modes, then as an atlas

**Shipped.** Plan from flight/date, calendar booking, or manual. Day itinerary, maps with text fallback, PTO, multi-currency costs, Terminal hall, memories, calendar. Hub shows the next trip. Town Inn credits eligible trips. Pixels counts trip days. Away now already groups in-progress trips on Travel home.

**Question.** Travel is treated as a planner that the owner opens when a trip exists. A trip in progress should reshape Hub, Terminal, and Pixels. A completed trip should open as memory first. After years, Travel should also be an **atlas of recorded cities**, using owner-entered destinations only.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Travel-day companion.** For Away now: today’s city, lodging, transport with scheduled/estimated/actual kept distinct, local reminders, parking, link to that Pixels day. | Extension of trip detail + Terminal | The itinerary already has the facts. The missing product is a day-of view. |
| **Suite travel mode.** While Away now is true, Hub, Terminal, and Pixels Day lead with the trip. Other apps stay reachable. | Cross-app composition | A travel day is a different morning. |
| **Connection hour.** Dedicated view for overnight and date-line legs: sit-time, terminal, next gate as the owner typed them. | Extension of flight cards | Airports are where travel UI usually fails. |
| **Packing and documents.** Owner-written checklists on the trip. No inference from Health or Finance. | Net-new, Travel-owned | Leaving the house is a travel job. |
| **Leave-year planner.** Calendar of remaining PTO, trip charges, and policy-year reset, using the existing leave engine. | Extension of PTO | “Can I take this week?” is the Travel question that is not a trip. |
| **Postcard the day after return.** Hub and Town offer memories: span, city, photos and notes if connected, costs if unlocked. | Extension of `/travel/memories` | Return is when memory is richest. |
| **City atlas.** A Travel map of destinations the owner recorded, with trip counts and last visit. Text list equivalent. No GPS, no location history. | Net-new visualization, Travel-owned | After years, “where have I been?” is a Travel question. `connections.md` left people-and-places as distant discovery; cities already exist as trip facts. |
| **Home defaults.** Saved home city, usual airports, PTO workweek. | Extension of Travel settings | Repeat trips should not retype the owner’s life. |
| **Trip + Garage vehicle.** A Travel day can link a Garage vehicle as transport for that span. Mileage stays in Garage. | Cross-app, after Garage core | Road trips are both apps. |
| **Trip media pins.** From a trip, pin saved films or books for the journey. Links only. | Cross-app, Media-owned saves | Long flights are a Media occasion. |

Travel should stay a planner and a log. It should not become a booking marketplace, a social trip feed, or a location tracker.

### Media — tonight, endings, and a personal canon

**Shipped.** Now, Library by kind, Search, Calendar, detail with progress/rating/note and explicit Save. Mark next episode from Hub. Theater, episode lounge, reading hall, Music bar, Arcade. Town Library and keepsakes reflect eligible completions. Pixels counts Media activity. Music and Theater do not play. That restraint is correct.

**Question.** Media is excellent at tracking and weaker at the moment of choosing. After years, the library is also a **canon**: works the owner finished, rated, and might want to meet again. Rewatch is still an unselected decision.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Tonight.** Media home mode: next episode, current book page if recorded, a want-to film, a paused game. One continue action each. | Extension of Now | Evening is Media’s morning. |
| **Finish line.** When a series, book, or game is one step from done, Now and Hub say so in words. Completion still requires the existing action. | Extension of progress | Endings are memorable. |
| **Seasonal shelves.** Owner-made shelves: winter books, films for a trip. No provider recommendation engine. | Extension of tags | A named shelf is how a person actually chooses. |
| **Rewatch and reread as history.** A second viewing date without erasing the first. Explicit new decision, as `applications.md` already notes. | Net-new Media decision | Memory wants more than one date. |
| **Canon view.** Completed works by year, with rating and note, opening the same detail. Empty years stay empty. | Visualization of existing completions | After years, “what did I love in 2024?” is a Media question. |
| **Listening log without playback.** Date, album or song, optional note. External link remains the play path. | Extension of music membership | “I listened” without becoming a player. |
| **Ticket stub.** Theater keepsake for a recorded watch date, offered once after completion, then living in Town. | Delight, existing rooms | Completion should leave a trace. |
| **Author and director walks.** From a saved work, other saved works with the same credited identity. No provider crawl on ordinary reads. | Extension of catalog identity | Saved reads stay database-only. |

Media should keep provider I/O explicit. Delight is the shelf, the stub, the next-episode press.

### Town — a place that accumulates

**Shipped.** Found a town, check habits, see Library/Inn/Treasury, enter rooms, decorate Home, play Memory Shelves and Harbor Rhythm, talk to residents, run chapters, log Clinic and Gym in the vault, write a weekly review. Hub shows level and today’s habit count. Practical rooms stay ungated. Stamps stay cosmetic. Health values stay in the vault.

**Question.** Town is treated as a game with useful rooms. After years, Town’s unique power is **spatial memory**: a harbor whose rooms hold real books, trips, frames, and kept lots. More minigames would make it a second product. A town that looks more lived-in each year would make it a home.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Town as optional home.** Settings already has Game preferences. An owner who wants Town as `/` after sign-in should be able to choose it, with Hub one action away. | Extension of arrival | Some mornings want a place. Some want a desk. |
| **Habit check-in from Hub and Quick add.** Same Town write path. | Extension | Daily driver. |
| **Hour-based town light.** Authored dawn/day/dusk/night palettes, reduced-motion stills. | Delight | A town that changes with the hour is a reason to open it. |
| **Lived-in rooms.** Shelves, frames, Terminal postcards, and keepsakes already bind real records. Make the bound object feel inevitable: yesterday’s photo in the Home frame, last trip’s postcard on the Terminal table. | Craft on existing bindings | Objects that remember are the Town fantasy. |
| **Resident notice of real rooms.** A line that points at a room the owner actually used this week. Links only. No grading. No chatbot. | Extension of residents | Presence without a model. Residents already have authored scenes. |
| **Keepsake walk.** After a finished book, film, or trip, offer the keepsake shelf from Hub once. | Extension of keepsakes | Completion should leave a findable trace. |
| **Health morning chip.** After unlock: last night’s sleep or this morning’s weight if logged, otherwise “Clinic.” Values never enter Town server payloads. | Extension of Health projections | Body data is daily. Exterior stages stay coarse. |
| **Workout continue.** If a Gym draft exists, Hub and Gym lead with Resume. Rest timer stays local. | Extension of Gym | Interrupted sessions are the common case. |
| **Gym as a years-long strength story.** Mezzanine charts already derive from sets and PRs. A year view of sessions and bests, numbers beside charts, unlock required. | Visualization of existing Health records | After years, the Gym is a private training journal. |
| **Clinic year.** Measurement history as a quiet year strip per vital, with gaps as gaps. No targets inferred. | Visualization | Body history is valuable when it stays private and ungraded. |
| **Sunday invitation.** Hub offers the existing weekly review and last week’s Pixels span. No XP for opening it. | Extension of `/town/review` | Reflection already exists. |
| **Sidequests cameo, later.** Optional coarse signal only after Sidequests ships and the owner opts in. No XP. | Planned #194, later | Habits answer “what am I keeping up?” Sidequests answer “what haven’t I tried?” |
| **No Garage building in v1.** Architecture already says Town must not depend on Garage. A later cosmetic cameo must not score. | Constraint | Vehicles are private maintenance. |

Town earns daily love by being a true picture of kept days and lived rooms. New play should stay rare and optional.

### Pixels, World, and the Library study — time as the interface

**Shipped.** Year grid, Life weeks from birthday, Day with named facts, photos, notes, concepts, keepsakes. Photos tab across the Immich timeline. World URLs redirect to a Pixels day. Library study owns concepts and a notebook desk that opens existing notes. Score max 9. Photos and notes do not score. Empty is unrecorded.

**Question.** Pixels is treated as an activity atlas with a day attached. After years, Pixels should be the **time machine** of the suite: walk days, walk photos, compare this week last year, open a life week, print a year. The score can stay as one lens on Year.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Composed day.** Day as a short narrative order: trip city, photos, notes, media finished, habits, optional unlocked Health/Finance sections. Sources stay independent. | Extension of `/pixels/day` | A day should read like a day. |
| **On this day.** Same month-day in prior years: trips, completions, photos if connected. Empty years stay empty. | Net-new Pixels view | Memory across years is why Life exists. |
| **Photo walk.** From Photos, step day by day with keyboard, opening Immich for the original. Counts still do not score. | Extension of Photos tab | Walking the timeline is the experience. |
| **Day scrub.** Previous/next day, month, year, source filters, phone and desktop. Return preserves selection. | Extension already anticipated in `applications.md` | Time travel needs a scrubber. |
| **Life as ritual.** Birthday week and late December offer Life, with Show my age respected. Year-end poster of recorded days, trips, and completions. Private. No public share. | Delight + Pixels | Year boundaries are emotional. |
| **World as a named memory mode.** Keep the redirect. Give “World” a visible meaning: dated terrain of activity, still opening the day. | Extension of retired World | The name still appears in Town and docs. |
| **Concept return.** Study offers “understood on this day last year” and a quiet prompt to reopen a concept. No streak. | Extension of Library study | Learning sticks when it comes back. |
| **This week last year.** From a Life week or a Year week, open the matching span last year. Missing sources stay missing. | Net-new comparison | Historical exploration without reconstructing private facts from today’s state. |
| **Restore a Hub year-strip, or replace it with Yesterday.** One of these should exist. | Extension / documentation alignment | The morning atlas is currently a pin. |
| **Quiet-day mark, only as an owner write.** If ever added, a deliberate “I was here, nothing to record” is different from empty. Inference is forbidden. | Later, optional | Empty must keep meaning unrecorded unless the owner says otherwise. |

Pixels must keep refusing to treat a missing day as a bad day. That honesty is the feature. The innovation is making recorded days worth walking.

### Search — the life index, still narrow

**Shipped.** Two characters. Travel trips/places/plans. Media titles. Unlocked Finance names, at most five, browser-only. Recents as `{app, kind, id}`. Locked Finance shows an unlock row and no decrypted names.

**Question.** Search is treated as a finder for two apps plus vault names. Keyboard owners will try “clinic”, “2024-12-25”, “pto”, and later a car’s nickname. Destinations and dates are not a second database.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Destinations and rooms.** “clinic”, “pto”, “imports”, “year”, “terminal” open routes. | Extension of search | Ctrl/Cmd-K is the keyboard home. |
| **Date jump.** A query that is a date opens that Pixels day. | Extension | Memory retrieval is often a date. |
| **Unlocked local index.** Habits, concepts, exercise names, later card nicknames and vehicle nicknames. Browser-only. Lock drops them. | Extension with vault rules | Names the owner already decrypted can be found without a server index. |
| **On this day from search.** A month-day query can offer prior years. | Extension of On this day | Search becomes a time machine without a new store. |
| **Keep Media discovery separate.** Provider search stays in Media. | Existing invariant | Finding a saved book and discovering a new one are different acts. |
| **No server Finance amounts, Health values, note bodies, or Garage identifiers.** | Invariant | Search is a leak surface. |

Search should become the fastest path to a known thing, including a known day.

### Settings — confidence, morning, and leaving with one’s records

**Shipped.** Account, profile/birthday, appearance, game, Flight schedules, time off, Finance lock, calendar feeds, photos, notes. Working tree adds API keys. Connector sections exist. Settings is complete as a list and thin as a story of what is connected.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Connection board.** Photos, notes, flights, calendars, price checks: last success, last failure, disconnect, return to the task that sent the owner here. | Extension of Connections | Daily trust depends on knowing a source is alive. |
| **Morning preferences.** Start page (Hub or Town), Hub private sections, Garage-in-Hub opt-in when G15 exists, reduced motion, sound. | Extension of Preferences | Daily driver settings belong together. |
| **Vault day.** Lock timeout, recovery reminder without nagging. | Extension of Finance settings | Encryption is a daily practice. |
| **Export day.** One place that points at Finance recovery, Travel/Media data the owner can already reach, Garage redacted report when G14 exists. | Extension | Leaving with one’s records is part of ownership. |
| **Mode preferences.** Whether Hub may lead with Away now, payday, Sunday, year-end. Defaults on for Away now; others opt-in if they feel noisy. | Personalization | Modes should be owner-shaped. |

### Public site — craft, restraint, and a teaching room

**Shipped.** Home, Work, About, Secrets. Workspace entry. No private tracking.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Craft continuity.** Public pages share the coastal paper/ink language, without private widgets. | Delight | Public and private work should feel made by the same hand. |
| **Secrets as a teaching room.** The ECDH demo can explain, in public language, why Finance unlocks in the browser. No vault, no account state. | Extension of Secrets | Visitors who care about the work will care about this. |
| **Selected writing.** Optional public notes the owner chooses to publish, stored as public content, never as a window into Media or Obsidian. | Net-new, public-owned | A portfolio grows. Private journals stay private. |
| **No life dashboard on `/`.** | Invariant | The public site’s opportunity is restraint. |

### Garage — the missing practical app, then a vehicle biography

**Planned (#755, #756–770).** Encrypted vehicle books. Add a car, record mileage, set owner-chosen reminders, log a visit, undo, archive. Extensions: observations and appointments, renewals, tires, fuel/charging, cost drill-through, import, redacted print, opt-in Hub dates.

**Status.** All sixteen issues are open. Garage is absent from `routes.ts` and from the live queue. Architecture places it beside Pixels, in the vault, with no Town XP and no calendar feed. Launch loop: add vehicle → reminder → mileage → log visit → next threshold → Undo → archive. Phone-first. Owner-supplied intervals. No VIN lookup, no diagnostics, no remote notifications.

**Question.** Garage is specified as a maintenance log. After years, a vehicle book is also a **biography**: distance lived, shops visited, tires stored, a sold car archived with history intact. The core loop must ship before any of that poetry.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Ship G01–G07 as specified.** Storage policy, first vehicle, readings, schedule, visit, history, archive. | Planned core | This is the daily-driver test: log a visit before the receipt is put away. |
| **Shop-day phone loop.** Sticky Log service, Update reading, honest stale/offline states. | Planned core | Garage’s own thesis. |
| **G08–G15 one flow at a time.** Observations, renewals, tires, energy, costs, import, redacted print, Hub dates last. | Planned extensions | Each answers a specific ownership question. |
| **Odometer as a private distance strip.** After readings exist: a year of recorded gauges, gaps as gaps, meter replacement as a labeled break. No predicted dates. Architecture already forbids dividing distance by time. | Visualization after G03 | Distance over years is the vehicle’s Life view. |
| **Visit day on Pixels.** After unlock, a day can name “service visit” with an opaque Garage link. No prices on the server. | Cross-app, after core | A repair day is a life day. |
| **Trip + car.** Travel links a vehicle for a span. Mileage stays in Garage. | Cross-app | Road trips. |
| **Finance link, session-scoped.** Same pattern as trip spend. G12 already forbids a second bank feed. | Extension of G12 + trip-spend | Ownership cost and the ledger meet without merging. |
| **Archived vehicle as keepsake.** Restore and export already planned. A later print of a sold car’s redacted history is G14’s emotional use. | Extension of G07 + G14 | Ownership ends. Memory can remain. |
| **No Town garage in v1. No ICS. No Hub until G15 opt-in.** | Constraint | Identifiers and prices stay in the unlocked app. |

Garage is the strongest unbuilt practical app. It should ship as specified before any cross-app cameo.

### Cards — a wallet with a Saturday

**Planned (#195).** Discovery merged (DISC-02 / #265 closed). Implementation unselected. Finance-owned `/finance/cards`. Gallery, Needs attention, statement snapshots, benefit checklist, history. Distinct facts: card metadata, debt balance, statement, renewal, benefit, use, estimate, unknown. No PAN, no issuer feed, no automatic paid-on-due-date.

**Question.** Cards is specified as a tracker. The distinctive daily object is **attention**: what is due, what renews, which benefit period is ending unused. After years, History becomes a record of fees paid and credits actually used — still without converting points to invented cash.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Select and ship the discovery design.** Attention list, gallery, list alternative, detail tabs, lock clearing. | Planned | The Saturday journey is already written. |
| **Benefit period ending.** The attention row that makes Cards more than a pretty liability list. | Planned v1 | Unused credits are a real monthly question. |
| **Appearance choice.** Paper, leather, or jewel — owner decision, art not approved. | Planned owner choice | The wallet should feel made. |
| **Later: welcome-offer progress, confirmed transaction match, points without cash conversion, renewal-review note.** | Parent’s later list | Separate choices. Not v1. |
| **Hub mention and nickname search, later.** Discovery explicitly kept these out of v1. | Later | Hub and Search are leak surfaces. |
| **No Cards XP, no Town wallet building required.** | Constraint | Cards is Finance. |

### Sidequests — a cabinet that grows for years

**Planned (#194).** Discovery merged (DISC-01 / #264 closed). Implementation unselected. Proposed `/sidequests`. Idea shelf, pick a card, try, stamp, cabinet. Encrypted vault collection. No due dates, no streaks, no XP, no location, no AI. Travel/Media links optional. Personality, stamp metaphor, and which home ritual leads remain owner choices.

**Question.** Sidequests is specified as a Saturday app. After years, the cabinet is a **field guide of a life**: firsts, kitchen detours, neighborhoods walked as a visitor. That is progression without a score. The risk is turning invitations into chores.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Select personality first.** Tiny local adventures, learning/making, or scrapbook of firsts. One leads. | Owner choice in #194 | v1 needs a center of gravity. |
| **Select stamp metaphor.** Passport stamps, specimen drawer, or trading cards. One first. | Owner choice | Visual identity. |
| **Pick and Capture both exist; one leads home.** | Owner choice | Saturday draw vs “I already did this.” |
| **Cabinet by year.** After stamps exist, browse by civil year. Empty years stay empty. | Extension after v1 | Years of use are the point. |
| **Sealed note to a future self.** Parent listed this as a later seed. | Later | Time capsule without a notification product. |
| **Seasonal bingo, later, owner-authored.** No FOMO clock. | Later | Seasonal play without a live-ops calendar. |
| **Pixels day may name a stamp after unlock, opaque link.** | Cross-app, later | A tried thing is a life day. Personal text stays in the vault. |
| **No due dates, no Hub requirement in v1, no Town XP.** | Constraint | The proposal is already clear. |

Sidequests is the strongest *playful* unselected idea. It becomes more valuable every year the cabinet fills.

### Health — a private body, not only a Town room

**Shipped.** Clinic: weight, resting heart rate, blood pressure, sleep, labs, checkups. Gym: sessions, routines, PRs, rest timer, trophies distinct from game medals. Weekly review. Town sees stages and counts. Switcher lists Health at `/town/clinic`.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Morning chip on Hub after unlock.** | Extension | Body data is daily. |
| **Resume draft workout.** | Extension of Gym | Common interruption. |
| **Year of a vital.** Gaps as gaps. No inferred targets. | Visualization | Honest history. |
| **Checkup anniversary.** If a checkup date was recorded, Clinic can say “last recorded on this day last year.” No diagnosis. | Extension | Return, not advice. |
| **Health stays off calendar feeds.** | Invariant | Capability URLs are the wrong place for body dates. |

### Library study — concepts that return

**Shipped.** Concepts with name, note, source, understood date. Pixels Day shows that date’s annotations.

| Idea | Kind | Why it belongs |
| --- | --- | --- |
| **Concept return on anniversary.** | Extension | Learning sticks when it comes back. |
| **Study year.** Understood concepts by month, opening the same editor. | Visualization | After years, the study is a map of what the owner chose to learn. |
| **Obsidian remains the notebook.** | Invariant | The suite does not become a second note app. |

---

## Cross-app experiences

The suite already has a connection style worth keeping: **narrow projections, source-owned writes, lock clears private joins, missing sources stay visible as missing.**

Existing joins:

- Travel cost ↔ one Finance transaction, session-only, counted once.
- Finance budget-kept → Treasury, Pixels, World chests.
- Media/Travel activity → Town Library/Inn XP and Pixels counts.
- Immich/Obsidian → Pixels day, Home frames, Terminal gallery, Library notebook.
- Health stages/counts → Town exterior; values stay in Clinic/Gym.
- Calendar feeds → Travel + Media only.
- Search → Travel + Media + unlocked Finance names.

### Join keys that should become interfaces

1. **The day.** Pixels Day is the meeting place. Every new source should appear there as a named fact with its own unavailable state. Composed day, yesterday card, date jump, and photo walk all use this key.
2. **The trip.** Terminal, memories, Pixels trip days, Inn credit, trip spend, optional Garage vehicle, optional Media pins, optional Sidequest link. One trip id, many owners.
3. **The week.** Weekly review, budget-kept week, habit-streak week, Pixels Life week. These weeks are already documented as different. A Sunday Hub can show them side by side with labels, never as one blended score.
4. **The year.** Pixels Year, Media canon, Finance snapshots, Travel city atlas, Garage distance strip, Sidequest cabinet. Year is the unit of return.
5. **The life.** Pixels Life, birthday, Show my age. This is the longest key. It must stay private and must not predict lifespan.
6. **Unlock.** One unlock should refresh Hub private chips, Search names, Treasury, trip spend, Health rooms, weekly review, photos, notes, and later Garage, Cards, Sidequests. One lock should clear all of them.

### Experiences that only exist at the seams

| Experience | Sources | Rule |
| --- | --- | --- |
| **Harbor Morning** | Hub, Town habits, Pixels yesterday, Travel Away now, unlocked Finance/Health | Composition only. |
| **Travel mode** | Travel Away now, Hub, Terminal, Pixels Day | Trip facts stay in Travel. |
| **Return postcard** | Travel memories, Immich, Obsidian, optional Finance costs | Day after completion. |
| **Tonight** | Media Now, Hub continuation | Media-owned. |
| **Sunday labeled weeks** | Review, budget-kept, habits, Pixels | Labels, never a blend. |
| **On this day** | Pixels, Travel, Media, photos, notes | Empty years stay empty. |
| **Year-end private recap** | Pixels, Travel, Media, optional unlocked snapshots | No public share. |
| **Shop day** | Garage, later Hub G15, later Pixels visit name | After Garage core. |
| **Wallet Saturday** | Cards inside Finance | After #195 is selected. |
| **Cabinet Saturday** | Sidequests | After #194 is selected. |
| **Unlock ceremony** | Vault + every private projection | State change is the delight. |

### Deterministic intelligence (no model)

These are automations the suite can do with facts it already has:

- Import coverage ended; say so.
- Quote older than three days; already a Finance freshness rule — keep it visible on Home.
- Garage reading older than 30 days; architecture already flags stale.
- Series one episode from the end; say so.
- Card benefit period ending unused; Cards attention.
- Payday today; Pay rules already know the date.
- Trip inclusive span contains today; Travel already knows Away now.
- Concept understood on this date last year.
- Connector last failure; Settings connection board.

None of these writes a record the owner did not confirm. None of these needs a language model.

### Connections to refuse

- A universal activity score that mixes money, body, and habits into one number.
- Server-side Finance, Health, Garage, Cards, or Sidequests search.
- Town XP for spending, mileage, unlocking the vault, or completing a sidequest.
- Copying Immich originals or Obsidian bodies into SQLite.
- Auto-completing habits from Media, Travel, Health, or Garage.
- Expanding calendar feeds to Finance, Health, Garage, Cards, or Sidequests without a new threat model.
- A chatbot resident or a recommendation feed.
- Public sharing of Pixels, Town, Health, or a year-end recap.
- Location history, wearable sync, bank aggregation, VIN lookup.
- AI that writes the owner’s notes, reviews, or memories.

---

## Spatial interfaces and interactive graphics

The suite already has three spatial languages: Town’s 2.5D harbor, Pixels’ grids, and Travel’s maps. Innovation should deepen those languages. Three.js is absent; adding it is a CSP, bundle, and accessibility problem. SVG, DOM, sprites, Chart.js, and Leaflet are the safe insertion points.

| Idea | Language | Constraint |
| --- | --- | --- |
| Town hour light, lived-in frames, keepsake shelves | Existing Town sprites and rooms | Pan budget p95 ≤ 16.7 ms. Reduced motion. No avatar. |
| Pixels photo walk and day scrub | Existing Photos grid and Day route | Thumbnails only. Open original in Immich. |
| Life poster and year-end print | Existing Life geometry | Birthday privacy. Table equivalent. |
| Finance cashflow river and snapshot chart | Chart.js, already lazy | Numbers beside charts. Snapshots labeled. |
| Travel city atlas | Leaflet plus text list | Owner-recorded destinations only. Failed tiles keep the list. |
| Garage distance strip | New Garage visualization after G03 | Gaps as gaps. No predicted due dates. |
| Cards gallery | Local CSS/SVG card faces | List equivalent. No remote artwork. No amounts on the tile. |
| Sidequest cabinet | Local SVG/CSS stamps | Readable text. Keyboard. Reduced motion. |
| Search date jump | Existing dialog | Date opens Pixels Day. |

Spatial delight that would cheapen the suite: a 3D globe of trips, a public Life poster, autoplaying Town on Hub, decorative Garage gauges, hover-only card stats.

---

## Daily loops

These are the days the owner should want to open.

### Ordinary weekday morning

1. Sign in. Hub knows it is a weekday.
2. Today’s habit lots, check-in without entering Town.
3. Up next: trip reminder or next episode.
4. Yesterday card if anything was recorded.
5. Unlock if money or body is wanted. Private chips appear. Lock when done.
6. Optional linger: Town at the current hour.

### Travel day

1. Hub leads with Away now: city, next transport, reminders.
2. Terminal or trip detail is one action away.
3. Pixels Day for today includes the trip city.
4. Evening: Tonight can include a pinned film if trip media exists.
5. No location tracking. The city is the one the owner saved.

### Evening

1. Media Tonight: continue, finish, or start.
2. Finish line in words if a work is one step from done.
3. Optional Sidequest capture if something unexpected happened.
4. Town Theater or Library as the spatial path to the same record.

### Sunday

1. Hub offers weekly review and last week’s Pixels span.
2. Labeled weeks: habits, budget-kept, Life. Three facts, three labels.
3. No XP for opening the review.

### Payday

1. Finance Home leads with expected vs posted income.
2. Overlap adjustment stays visible as the engine already computes it.
3. Hub may mention payday only after unlock.

### Month close

1. Finance sitting: coverage, unclassified credits, posted bills, cashflow vs plan, budget-kept.
2. Optional snapshot.
3. Cards attention if Cards exists: unused benefits, upcoming fees.

### Shop day (after Garage)

1. Phone. Unlock. Update reading. Log visit. Undo visible.
2. Next threshold in words.
3. Hub dates only if G15 opted in.

### Year end (late December)

1. Pixels Life and Year offer a private recap.
2. Travel city atlas if the owner wants “where I went.”
3. Media canon for the year.
4. Optional Finance snapshot year.
5. Nothing public. Empty sources stay empty.

### Return after a trip

1. Postcard: memories, photos, notes, costs if unlocked.
2. Inn credit the next day, as Town already does.
3. Keepsake offer once.

---

## Features that become more valuable with years of use

Ranked by compounding value:

1. **Pixels Life and On this day.** The longer the record, the more a week or a date can return.
2. **Composed Pixels Day and photo walk.** Memory is the reason to open the suite when nothing is due.
3. **Travel city atlas and trip memories.** Twenty trips become a private geography.
4. **Media canon and rewatch history.** A library becomes a life of attention.
5. **Finance snapshots.** Honest money history cannot be reconstructed later from today’s holdings. Starting snapshots early is the whole point.
6. **Garage books and archived vehicles.** A car’s biography is only possible if readings and visits were kept.
7. **Sidequest cabinet.** A stamp from year one is a gift in year five.
8. **Gym and Clinic year views.** Private body history, unlock required.
9. **Concept return.** Understood dates become anniversaries.
10. **Town keepsakes and frames.** Rooms look lived-in because years happened.
11. **Cards history.** Fees and benefit uses, still distinct from cash savings.
12. **Habit history.** Archived runs remain a picture of practices kept and set down.

The product should make year one easy to start and year five moving to reopen.

---

## Personalization

Personalization here means the owner shapes the harbor. It does not mean a model infers a personality.

| Control | Why |
| --- | --- |
| Start page: Hub or Town | Arrival is a morning preference. |
| Hub pins | Already shipped. Keep them. |
| Hub modes: Away now on by default; payday, Sunday, year-end optional | Shape without noise. |
| Garage in Hub, opt-in, G15 | Architecture already requires this. |
| Show my age | Already shipped for Life. |
| Theme, sound off, reduced motion | Already shipped. |
| Cards appearance: paper / leather / jewel | Owner choice in discovery. |
| Sidequest stamp metaphor and leading ritual | Owner choice in #194. |
| Quiet-day mark, if ever built | Owner write only. |
| Connector connect/disconnect | Already shipped for photos and notes. |

Refuse personalization that needs surveillance: inferred energy from Health, inferred cost from Finance, inferred location from the browser, inferred taste from a provider.

---

## Delight and craft

Delight is recognition, light, paper, and objects that remember.

**Light and hour.** Town and Hub share dawn/day/dusk/night. Dark mode is already a lamplit variant.

**Sound that stays off.** A single wooden tick on a confirmed habit check-in, after a gesture, is enough.

**Objects that remember.** Yesterday’s photo in a Home frame. Last trip’s postcard on the Terminal table. A Theater ticket for a recorded watch date. A Sidequest stamp. An archived car’s book.

**Unlock as opening a chest.** Hub private chips appear. Treasury lights. Clinic values return. Garage books open. The state change is the delight.

**Completion traces.** Last episode, finished book, returned trip, closed Garage visit with Undo visible. Keepsake, postcard, next threshold, then quiet.

**Print and paper.** Life poster, year-end recap, Garage redacted history, trip day sheet, Finance snapshot year. Paper leaves the screen without becoming a social post.

**Empty states that invite without scolding.** Empty, locked, unavailable, and unrecorded stay distinct. A blank Pixels day is a quiet day.

**What would cheapen it.** Streak-loss shame, loot, public leaderboards, resident chat models, autoplaying Town on Hub, scoring photos, congratulating spend, FOMO seasonal quests.

---

## What would make the owner open this every morning

Ranked by daily pull:

1. **Today is obvious.** Habits, due items, next episode, trip-if-away, unlock-if-needed.
2. **The day has a shape.** Weekday, travel, payday, Sunday, year-end.
3. **Yesterday is beautiful.** One memory card from Pixels.
4. **Capture is one gesture.** Quick add and check-in.
5. **Private things stay private.** Lock is fast. Public pages never leak.
6. **The year is accumulating.** Pixels fills in. Life lengthens. Cabinets and books grow.
7. **Occasional depth is waiting.** Month close, travel day, tonight, shop day, wallet Saturday, Sunday review, year-end recap.
8. **Return is designed.** On this day, concept return, city atlas, canon, snapshots.

If only one product bet is taken from this pass: **make time walkable** — Harbor Morning, composed Day, On this day, year-end recap — while every fact stays in its owner.

If a second bet is taken: **ship Garage core** as specified, because a missing practical object is a daily hole no amount of morning composition can fill.

---

## Risks

### Privacy

- Hub, Search, Pixels, and any year-end recap are leak surfaces. Every new chip needs a locked state, an owner check, and a clear-on-lock path.
- Calendar feed tokens already expose Travel and Media titles to anyone with the URL. Expanding feeds is a threat-model change.
- Garage identifiers, Health values, Finance amounts, Card nicknames, Sidequest notes, note excerpts, and photo thumbnails have different rules. A day narrative must not flatten them into one payload.
- A city atlas must use Travel destinations the owner saved. Immich coordinates are already excluded from the photo contract (`withCoordinates` is not sent). Keep that exclusion.
- Public site work must never load session tracking for convenience.
- Working-tree Finance API keys, if merged, change the server-blind story after enable. Product bets should not assume that dirty branch.

### Encryption and recovery

- Garage, Cards, Sidequests, snapshots, and any Household shelf want vault collections. Each needs recovery, lock, reset wording, and collection-policy parity. Garage G01 exists because this is hard.
- Snapshots and high-frequency fuel logs can blow book and backup caps. Garage architecture already warns about 384 KiB books and vault-wide restore limits.
- Sidequests personal text must stay out of URLs, logs, and `localStorage`.
- Cards must never store PAN, CVV, or payment tokens.

### Complexity

- The suite already has many rooms. A new app is justified by a new object. A new dashboard is rarely justified.
- Hub modes can become a junk drawer. One lead, then the usual cards. Pins and opt-in exist. Use both.
- Cross-app links fail when sources lock, delete, or go stale. Every join needs those states.
- Time interfaces (scrub, On this day, photo walk) must keep table equivalents and keyboard access.

### Toy-like features

- More minigames, more residents, more currencies. Town already has a complete game layer.
- Sidequests become a chore list if due dates appear.
- Seasonal art is delight. Seasonal quests with FOMO are a different product.
- A recipe app, a social feed, a public life poster, or a 3D globe would pull the suite off its harbor.
- Deterministic intelligence that starts diagnosing vehicles, bodies, or budgets has left the owner-supplied-facts rule.

### Operational

- The live queue is operations and release rehearsal. Product ambition that ignores backup restore and alert activation builds on sand.
- Connector features depend on Immich reachability and a readable notes directory. Unavailable must stay distinct from empty.
- Garage rollback rules already say: never roll back to a server that rejects already-written books.

### Documentation drift

- `FEATURES.md` and Hub tests already disagree about the Pixels miniature.
- `planning/product-revamp/roadmap.md` still lists Immich, Obsidian, Home frames, and World retirement as remaining. Photos, notes, frames, and the World redirect already ship.
- Parent GitHub trackers remain open after children close. Treat routes and `FEATURES.md` as the shipping map, and GitHub parents as scope trackers.
- Product bets should follow shipping code and current issues, then update docs in the same change.

---

## Prioritization

### Now — make the existing suite a daily open, and finish the operational queue

These use shipped owners and do not need Garage, Cards, or Sidequests.

1. **Finish OPS-06 (#277) and QA-05 (#492)** before treating new product work as releasable.
2. **Harbor Morning on Hub:** today habits via Town’s write path, yesterday Pixels card, Away-now trip shape, unlocked private chips.
3. **Quick add and Search expansions** that open existing editors and destinations, including date jump to Pixels.
4. **Tonight on Media Now** and **Travel-day companion** for an in-progress trip.
5. **Connection board in Settings.**
6. **Align FEATURES/roadmap with shipping Hub, Pixels, photos, and notes.**
7. **Finance Home visualization:** cashflow river or a deliberate empty, numbers beside the chart. The empty well is a daily Finance glance.

Garage core (#756–762) is **Now** only if the owner selects it. It is the strongest unbuilt practical app, and it is fully specified. It is not currently queued.

### Next — deepen ownership, ritual, and time

1. **Garage core**, then G08–G15 one flow at a time, Hub opt-in last.
2. **Finance month close** and optional encrypted snapshots.
3. **Cards (#195)** if the owner wants a wallet; keep it inside Finance; ship the discovery design.
4. **Pixels composed day, day scrub, photo walk, On this day, year-end poster.**
5. **Sunday review invitation** and labeled week comparisons.
6. **Payday morning** and **import-coverage silence.**
7. **Trip envelope** and, after Garage costs exist, session-scoped Garage↔Finance links.
8. **Concept return** in the Library study.
9. **Town as optional post-login home**, hour-based light, keepsake offer after completion.
10. **Travel city atlas** from recorded destinations.
11. **Media canon view** by year.
12. **Hub day-shape modes** after Harbor Morning is real.

### Later — new objects, longer memory, distant maps

1. **Sidequests (#194)** after vault collection policy has absorbed Garage-scale additions. Owner chooses personality, stamp metaphor, and leading ritual first.
2. **Rewatch/reread history** in Media, as an explicit new decision.
3. **Gym and Clinic year views.**
4. **Garage distance strip** and archived-vehicle print, after G03 and G14.
5. **Household shelf**, only after Garage renewals and Cards exist or are declined.
6. **People and places map**, owner-recorded facts only, after the city atlas proves the pattern.
7. **Installable/offline stale snapshots** suite-wide.
8. **Public writing** on the portfolio, public-owned.
9. **Sidequest sealed notes and year cabinets.**
10. **Kitchen memories** only as Sidequests or trip notes.
11. **Quiet-day owner mark**, only if empty-as-unrecorded remains the default.

### Explicitly later or never, unless the owner reopens the threat model

- Push notifications and remote Garage alerts (Garage proposal refuses these).
- Finance/Health/Garage/Cards/Sidequests on calendar feeds.
- Wearable sync, bank aggregation, VIN lookup, location tracking.
- A chatbot resident or recommendation feed.
- Public sharing of Pixels, Town, Health, or year-end recaps.
- AI that writes notes, reviews, diagnoses, or memories.
- Three.js Town or a WebGL life globe as a default path.

---

## Strongest opportunities

1. **Time as the interface** — Harbor Morning, composed Pixels Day, On this day, photo walk, year-end private recap. This is the emotional reason to return, and it compounds for years. No new store.
2. **Garage core (#755–762)** — the missing practical app, already designed, encrypted, phone-first. Strongest unbuilt ownership loop. A vehicle biography only exists if the core ships.
3. **Day-shape modes** — Hub that knows weekday, travel, payday, Sunday, and year-end. Daily pull without a junk drawer.
4. **Finance month close + optional snapshots** — honest history. Snapshots started now are the only way year five can see year one.
5. **Travel-day companion, return postcards, and a city atlas** — trips already have Away now, Terminal, and memories. The suite should change shape while the owner is gone, when they come back, and after years of cities.
6. **Tonight and a Media canon** — choosing is the unsolved daily Media job; the canon is the years-of-use job.
7. **Cards (#195)** — a beautiful, practical wallet inside Finance, discovery done, still unselected. Attention and unused benefits are the daily hook.
8. **Unlock as a suite-wide morning** — one vault open should complete Hub, Search, Treasury, Health, review, photos, notes, and later Garage, Cards, and Sidequests.
9. **Town as a lived-in place** — hour light, inevitable frames and postcards, optional home. Spatial memory without new currencies.
10. **Sidequests (#194)** — strongest playful unselected idea. A cabinet that grows for years, free of due dates.

Agent 6’s Harbor Morning remains the right first composition. This pass adds the longer claim: **the suite becomes irreplaceable when recorded time can be walked, and when the few missing ownership loops — Garage, and later Cards and Sidequests — accumulate beside it.**

---

## Planning and issue access

| Source | Access | Notes |
| --- | --- | --- |
| Local `AGENTS.md`, `FEATURES.md`, app docs, `planning/` | Full | Garage, Cards discovery, Sidequests discovery, product-revamp, living-world, queue, and connections were readable. |
| `gh issue view` #755, #194, #195 | Full | Bodies readable. All three open. |
| `gh issue list` open issues | Full | #755–770, #194, #195, #134, #304, #93, OPS-06 #277, QA-05 #492, and stale Town/Health/PLACE parents. |
| Live execution queue (`plan.py list --live`) | Full | Only OPS-06 #277 and QA-05 #492. |
| Private vault, Immich, Obsidian bodies | Not opened | Correct for this audit. Connector behavior taken from docs and FEATURES. |
| Production deployment | Not inspected | Opportunities are product-level. |
| Previous opportunities doc | Full | [06-product-opportunities.md](06-product-opportunities.md) read first; this pass extends it. |

Garage issues #755–770 are **open proposals**, not implementation packets in the active queue. Cards and Sidequests remain discovery with merged design leaves and unselected implementation. Several parent trackers (#134, #304, PLACE-*, HEALTH-*, TOWN-*) remain open even where FEATURES describes the rooms as available.

---

## Appendix: shipped vs planned vs net-new (innovation pass)

| Surface | Shipped daily loop | Planned | Net-new bets from this pass |
| --- | --- | --- | --- |
| Hub | Agenda, pins, trip, Media, net worth, Town count | Garage dates opt-in (G15) | Harbor Morning, day-shape modes, yesterday card |
| Finance | Vault, import, cashflow, planning, trip-spend link | Cards #195 | Month close, snapshots, payday, coverage silence, cashflow river |
| Travel | Trips, PTO, Terminal, memories, Away now, flight lookup | — | Travel-day companion, city atlas, packing lists, leave-year planner |
| Media | Now, library kinds, rooms, next episode | Rewatch as a future decision | Tonight, canon by year, seasonal shelves |
| Town / Health | Habits, rooms, game, Clinic, Gym, review | Sidequests cameo later | Hub check-in, hour light, lived-in frames, Health year views |
| Pixels / World / Study | Year, Life, Day, Photos, concepts | — | Composed day, On this day, photo walk, year-end poster, concept return |
| Search | Travel, Media, Finance names | — | Destinations, date jump, unlocked local names, On this day |
| Settings | Account, connections, lock, feeds | Garage pin | Connection board, morning and mode preferences |
| Public site | Portfolio, Secrets demo | — | Craft continuity, optional public writing |
| Garage | — | #755–770 | Distance strip, Pixels visit name, trip/Finance links after core |
| Cards | — | #195 | Wallet Saturday, later Hub/search only if owner wants |
| Sidequests | — | #194 | Cabinet by year, sealed notes later |

The suite does not need to become more apps in order to become more daily, and it does not need to become more daily in order to become more lasting. It needs the morning, walkable time, and the missing ownership loops — Garage, then Cards and Sidequests if the owner wants them — to feel like one harbor that grows more valuable every year it is kept.
