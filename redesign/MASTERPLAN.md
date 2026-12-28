# Soundings

## A private almanac for Vivek Panchagnula

**Design mandate.** Give Vivek a place to run the day and a beautiful record of where the days went. In five seconds he can see the next departure and check off a habit. In five minutes he can explain a change in spending down to the disputed row. In five years he can find the book he finished on a trip by recognizing the shape of the coast.

Keep the app names. *Soundings* is the art direction. Pair Vivek’s engineering interests in instrumentation and distributed systems with the miniature Town he built beside a ledger. Borrow the precision of a coastal survey and the ink of a two-colour railway timetable. **Every overview opens onto the evidence behind it.**

### The two drawings that define the product

**The cut.** A hairline dips into an open V, 10px wide and 5 deep, then continues. Set a 2px vermilion square below its tip. Repeat the cut twice to form the two Vs in Vivek. Use it once per view to point from a selected date, stop or ledger column toward its detail. Rotate it on vertical indexes. Keep dropdown arrows and keyboard focus distinct.

**The shoreline.** Commission a hand-drawn elevation of Town from the water. Give it a stepped seawall, an improbably tall reading-room window, paired signal arms, sawtooth roofs and one tiny red launch. Fix their positions on the Town plan. Draw the reverse view from the reading desk. The public Signal House, Hub and Town share these silhouettes. In a small print the launch is a single stroke. At room scale you can see the folded chart on its seat.

Use the line almost everywhere and the landscape sparingly. A long ledger should look handsome in a monochrome print. A late evening in Town should make someone lean closer. Neither needs a nautical name for Save.

## 1 · The visual contract

### Type, colour and material

Self-host **Source Sans 3** for controls, money, charts and instructions. Give **Source Serif 4** the date on Hub and Day, editions, trip titles, journal passages and the public byline. Reserve italic for personal quotations. Use tabular lining digits for comparisons, proportional digits in prose and system monospace for literal IDs, code and ciphertext.

| Role | Size / leading in px at default zoom | Weight and use |
|---|---|---|
| Caption | 13 / 18 | 500, axis or provenance |
| Index | 14 / 20 | 600 label, 400 dense data |
| Working text | 16 / 24 | 400, actions 600 |
| Section | 19 / 24 | 600, sentence case |
| Page | 26 / 32 | 650 sans, one per view |
| Principal quantity | 32 / 36 | 600 sans, 26 on phone |
| Date or title | 40 / 44 | 550 serif, 30 / 34 compact |
| Public name | 56 / 56 | 600 serif, 38 / 40 compact |

Implement in rem. Tighten display tracking by .02em. Keep body spacing natural. Set prose to 58–70 characters. Give long names a second line before reducing adjacent detail. Match fallback font metrics and subset fonts by script without losing names in other scripts.

| Token, in order | Day | Night |
|---|---|---|
| Ground, work surface, selection | #F6F5EE · #FFFEF8 · #E2EBEE | #10191F · #19262D · #203746 |
| Ink, secondary | #182935 · #50616A | #EEF2E9 · #AFC0C5 |
| Fine rule, control edge | #D3D9D7 · #737F85 | #34454D · #84979F |
| Action and focus, vermilion mark | #174BB3 · #A34221 | #9BC1FF · #FF9B71 |
| Confirmed, caution, error | #006957 · #85510B · #B33127 | #73DCC0 · #F6C46F · #FF968E |
| Hypothesis | #755192 | #D2ACFF |

Write and float on surface. Use ground-coloured text on action fills, fine rules between groups and stronger edges on controls. Reserve vermilion for the cut. At night keep shadows coloured and light windows apricot. Never invert photos, charts or maps. Depicted hour stays independent of UI theme.

**Measure in px.** Labels sit 4 above fields, controls 8 apart, rows group at 16, topics at 32. From 1100 use 12 columns, 40 margins, 24 gutters, max content 1440. At 760–1099 use 8/24/16, below 760 use 4/16/12, at 320 reduce margins to 12. Stack when the container cannot fit a 320 list, gutter and 336 inspector. Cap forms at 560.

**Construction.** Square artwork, 3px field and button corners, 6px overlays, 12px top corners on sheets. Circles mean point, person or single choice. No shadow on resting content. Menus and dialogs get a 1px edge, a 2px contact shadow at 10% ink and a diffuse 0 12px 32px shadow at 14% black. Modal scrim 38% near-black, no blur. Reserve texture for illustration. Draw original 20px optical icons on a 1.75px stroke with flat ends and softened joins. Distinguish destinations by silhouette at 16px. Pair unfamiliar icons with words. Commission small, medium and scene-scale drawings separately.

### Controls are the product

Build three arrangements first. A ruled **index with inspector** for records, a narrow **editor with consequence preview** for decisions and a **scene with a synchronized list** for exploration. Keep the selected row visible when detail opens. A card needs an independent identity and an action such as moving a poster. Group related facts with alignment and one edge.

| Element | Required behaviour |
|---|---|
| Actions | One filled verb per decision. Secondary outlined, tertiary text, navigation underlined in prose. Visible height 36 desktop or 44 touch, targets at least 44×44 without overlap. Hover tints, press darkens in day and lightens at night. Pending retains width and verb. Explain blocked actions nearby. |
| Focus and choice | 2px action outline with 2px ground gap, visible above sticky edges. Selection persists with fill, check and accessible state. Use drawn checks for multiple, radio dots for one, switches only for immediate reversible effects. Pair sliders with value, unit and keyboard steps. |
| Fields | Permanent label, optional marker, example or constraint below. Dates show the resolved civil day alongside native input. Preserve incomplete decimals during typing. Validate on blur or submit, describe correction inline, link summary to fields, focus first invalid. Never replace input with an error. |
| Menus and help | Native select for short stable choices. Searchable combobox for long sets. Show current value and clear action. Menus flip, scroll internally, support arrows, typeahead and Escape. Tooltips appear after 450ms or on focus, dismiss on Escape, duplicate no essential instructions. |
| Tables | Sticky scoped headers, sortable with direction spoken, numbers aligned right, units in headers. 36px read-only rows, 48px actionable, 64px with metadata. Hover traces one row. Put infrequent actions behind a named menu. Preserve selection, sort, filter and scroll after edit. |
| Dialogs | 440px decision or 560px edit, title names object, consequences before commit, Cancel adjacent. Trap focus, inert background, return to invoker or next row. Use a page for branching work. Require existing typed confirmations for irreversible loss. |
| Feedback | Distinguish checking, confirmed empty, no matches, locked, setup, expired, stale, partial and unavailable. Each offers its actual next step. Keep a failed source local. Reserve final lines during load. A save receipt stays with the changed item. Announce once, offer Undo where valid, never bury recovery in a timed toast. |

**Graphics grammar.** Solid ink for observations, separated dashes for schedules, violet bands for simulated ranges. Missing observations interrupt a line. Show zero explicitly. Label ends directly, include units, basis, coverage and a nearby numerical table. Bars begin at zero. Give comparisons the same domain. Hover or arrows inspect, click or Enter pins, Escape releases. A pinned value opens its inputs. Never force a user to chase a floating tooltip or decode red against green.

## 2 · Movement, navigation and reach

**Timing.** Begin on input. Use cubic-bezier(.2,.8,.2,1) to settle, (.4,0,1,1) to exit and (.45,0,.2,1) for a camera or change of scale. Run one meaningful movement at a time. Text, focus and hit areas become usable immediately.

| Moment | Choreography |
|---|---|
| Contact | Hover 90ms, press surface down 1px in 60ms, release 110ms. Focus instant. Move selection rule in 140ms. Show validation at once without shake. |
| Reveal | Expand from the attached edge in 180ms. Dialog surface travels 8px in 180ms, sheet 24px in 220ms, exit 120ms. Keep labels opaque. Back reverses the relationship. Unrelated apps cut directly. |
| Continuity | Match one safe object by identity. A poster grows into detail in 240ms while the title stays still. Insert or remove a row over 160ms around a stable scroll anchor. Update numbers immediately, briefly underline the changed operand for 320ms. Never roll digits or animate charts from zero. |
| Manipulation | Follow the pointer exactly after 6px intent. Lift with contact shadow, leave a measured gap, settle in 150ms. Escape cancels. Offer Move before/after or place by named position. Scrubbing continuously updates the readout, announces on commit. |
| Wait and recovery | After 180ms show static line placeholders, after 2s name the work. Give progress for known batches and cancel when safe. Draw a check in 120ms on confirmation. Roll back a failed optimistic check beside Retry. No repeating shimmer. |
| Scene | Set selection first, then ease camera for 420–650ms around that anchor. A second pick retargets from the current pose. Direct manipulation stops travel. Ambient events last 2–5s, separated by long still intervals. Pause offscreen. Sound starts muted. |

Interrupt from current geometry and velocity. Never queue taps. Reduced motion replaces travel, parallax, reorder and ambient loops with immediate placement and a static outline. Keep untimed game alternatives. Lock and owner change are synchronous cuts, even halfway through a transition. Never capture vault content in transition snapshots.

**Desktop.** A 56px masthead holds monogram to Hub, app switcher, current section, Search, Add, lock and account. List apps beside the chosen app’s sections, Settings below and Admin by role. Give up to five siblings a horizontal index, more a left column. Keep routes, query views, refresh and cancelled history intact. Back restores eligible row, day, focus and camera. Validate owner and destination through ReturnContext.

**Find and act.** Cmd/Ctrl-K opens recent destinations, then commands and results. Parse dates locally with an explicit resolved date. Search rooms, settings and loaded habits locally. Separate Travel/Media server search from a clearly marked device-only scope for unlocked Finance names, five maximum. Never transmit a private query to discover its scope. Show incomplete coverage and Unlock or Load names. Retain only allowed recent IDs. No indexing Health, Garage, notes or photos. Enter opens, a named secondary button acts. N and ? work suite-wide outside editing, composition and dialogs, with single-key shortcuts switchable. Help reflects the active screen.

**Phone.** Below a short title bar, keep Hub, Apps, Add, Find and Sections labelled at the bottom. Apps shows up to three pins first. Add Activity to the per-owner pin allowlist. Sections reveals the active row. Editing replaces navigation with Cancel and the commit verb. Respect safe areas. Use one sheet, half-height for choices, full-height for writing. Close, Back and drag dismissal guard drafts alike. Keep field, error and Next above the keyboard. Return actions to flow when cramped. Long forms show step and editable review. Preserve eligible input on rotation.

On narrow tables show identity, primary figure and time in the row, all fields in labelled detail. Keep a comparison mode with a frozen name column and local horizontal scroll. Touch charts use a fixed readout above the plot and previous/next controls. Vertical drag scrolls the page. Maps and models take gestures only after explicit interaction, with zoom, reset and list alternatives. In short landscape put detail beside the scene, collapse chrome to one edge and keep page scroll available. Never disable browser zoom.

## 3 · Hub, the daily edition

At 1280×800, below the masthead set the date left and three pinned links right. A 64px shoreline runs across the page. Place the cut at today on a seven-day ruler underneath. The drawing follows local light with four static editions, independent of activity. No scene runtime or Pixels fetch. Select another day to open the agenda at that date. Yesterday also offers **Open in Pixels**.

Below, spend eight columns on the next commitment and a ruled 14-day list. Lead with local time, place, what changed and one useful action. During travel, elevate the current leg and next stay. Keep overdue rules and the full month agenda with URL filters, shared reads and stable per-source space. Four columns hold Today’s habits with direct Town check-in and Undo, then the current book or episode with its next action. Below the fold keep Town progress, weekly review, destination directory and the existing Finance summary. One quiet unlock affordance when locked. No added private previews by default.

On phone put departure or first open habit above the fold, then Continue, then the dated list. A free day gets “Nothing scheduled through Friday” only after the relevant sources answer. Use the space for an unfinished work or a pin. A new account sees three concrete starts, Plan a trip, Add media and Choose a habit. Never fill silence with sample life.

## 4 · Finance, the instrument desk

**Home.** Put today’s balance sheet across the first 144px. Set net worth beside the exact equation of manual assets plus available portfolio value less liabilities. Show missing valuations, quote date and Refresh prices inline. Identify potential sweep duplication for review. First use starts with Add asset, Add debt, Add holding or Import activity and says which figure each changes.

**Where did the month go?** Below, use eight columns for a date-aligned plot and four for the selected day. Draw posted inflows above zero and spending below. Directly beneath, give scheduled bills and pay a separate track on the same dates. A matched pair has a fine joining staple. Select it to see the two sources, the owner’s existing matching rule and the amount counted once in combined cashflow. Distinguish refunds, transfers and unclassified credits. Keep due work visible on an empty ledger. Never derive balances from flows.

Drag across three weeks to filter Activity, pin a category and compare the same elapsed days last month. Show the change beside the merchants that explain it, reconciled to rows. On phone use a week at a time above the list and explicit range fields. **Close month** walks unresolved classifications, suspected duplicates, unmatched commitments and stale balances. Finish with an optional encrypted, dated balance snapshot after recovery support lands. Plot only captured points with coverage. Leave historical holes.

**Work surfaces.** Group Accounts and Holdings under Position, Activity and Calendar under Ledger, Bills, subscriptions and Pay under Schedule. Keep Imports and Planning directly reachable. Holdings aligns value, quantity, gain and price, with freshness on a reserved second line. Account hall, Treasury gallery, cashflow desk and planning study become intimate illustrated alternate entrances. Closed drawers conceal figures. Opening one reveals the same record and preserves the Town return.

Bank CSV and Fidelity flows show local file, mapping, rejected lines, duplicates and resulting change before commit. Distinguish holdings replacement from ledger addition. Keep receipts, resume, Undo and explicit plaintext export warnings. Show ticker disclosure before quote or research requests.

**Planning.** Pin a baseline beside one alternative across retirement, simulation, savings, debt and projection. Link equal-year cursors. Show changed assumptions, outcome delta, break-even where defined and 10th/50th/90th percentiles for simulation. Open any year as a numerical explanation. Phone alternates views with the delta fixed. Keep Stock Lab hypotheses isolated, profiles encrypted and runs ephemeral. Format 7% as 7%. No scenario writes actuals.

## 5 · Garage, the service book and inspection bay

[Proposal #755](https://github.com/Vivekpsps3/vivek-monorepo/issues/755) and its [delivery sequence](../planning/garage/delivery.md) govern implementation. Keep G01–G07 (#756–762) sequential. The inspection bay is an additional design proposal after core acceptance.

**At the shop.** Open one car directly. For several, use a 208px vehicle index, urgency list naming each car and 336px latest-visit inspector. At 390px stack vehicle, dated gauge with Update, Overview / Schedule / History, attention, three upcoming items at most and latest visit above Log service. A row’s Log selects only that task. Filter before paging. Archive preserves read-only history. Preview thresholds on restore. Require exact confirmation for permanent removal from archives.

Start with name, mi/km, currency and home zone. Conceal optional identifiers. Intervals come from the owner. Show both thresholds, their basis and whichever has crossed. Compare exact integer distance and vehicle-local civil dates. Keep meter changes explicit, unknown gaps open and readings over 30 days old flagged. Never forecast a date from mileage. Defer only this occurrence.

**Prove the loop.** Rotation on 31 Aug 2026 at 37,000 mi, every six months or 5,000 mi, gives 28 Feb 2027 or 42,000 mi. At 42,180 show “180 mi past your target.” On 12 Dec select rotation and another task, enter one reading or explicitly unknown, one optional invoice total and preview both changes. Saving at 42,180 gives 12 Jun and 47,180 mi. Undo restores both prior cycles against the confirmed revision. A backfill cannot displace later work.

**Inspect.** Enter through the vehicle silhouette. Commission original, selectable body families with accurate wheel wells, glass thickness, panel seams, brakes, underbody and powertrain variants. Mark approximations “Illustrative model.” Use a long white roof reflection to describe clearcoat, rough rubber, brushed rotors and a cool concrete bounce under warm overhead strips. Start at hub height, front three-quarter, 50mm equivalent. Keep the floor fixed. No turntable autoplay.

Pick a wheel by mesh or parts list. Trace its contour immediately. In 540ms move toward the axle, easing to an 85mm detail clear of the inspector. **Reveal brake** slides the wheel off the hub along a dashed axis under scrub control. Phone reserves the top 42% for the wheel. Below show linked rotations, G10 set periods and next target. Label set-wide evidence. Require explicit links for corner-specific history. Never infer wear or safety. With no links offer Add reminder. Hood and charge door open corresponding records. A drawn section supports identical actions.

**Extensions.** After G07, G08 observations and bookings require confirmation of actual work, G09 renewals preserve previous terms, G10 tire swaps share one reading across periods and G11 separates complete fuel and charging spans. G12 needs G08, G09 and G11. Compare paid costs by currency with each invoice counted once, missing amounts counted separately and drill-through to contributors. G13 local import with duplicate review and G14 redacted report preview depend on G07. G15 follows G08 and G09, opt-in unlocked dated occurrences only on Hub, same editor, immediate removal. No feeds, tracking, notifications, XP, attachments, VIN requests or Finance writes.

Keep scheduling a pure browser projection in lazy web Garage. Use Finance’s public bounded vault capability, one v2 encrypted `garage_books` record per vehicle, opaque random IDs, no indexes. Benchmark 12 including archived and 384 KiB each against whole-backup limits. Include disjoint Garage membership in recovery, reset scope and previews for older bundles. Preserve unsupported ciphertext. Serialize writes per book with expected revisions. Refetch uncertain saves by mutation ID, compare conflicts and require explicit reapplication. Keep model choices private, use a common asset pack without vehicle-specific requests.

## 6 · Travel, the journey in section

**Trips** opens on the current or next journey above a chronological index. Each trip gets a small route print with labelled endpoints and schematic connections. One point gets a local map crop. Without coordinates, typeset dates and destination. Never invent geography.

**Plan** opens with destination and dates ready to type. Flight/date and single calendar booking can populate this same draft after preview. A typed city can stay text. Offer “Place on map” with candidate region and pin confirmation. Preserve one-way and undated details without charging leave. Bring the shared FlightAware editor back to the open leg. Manual entry always works.

**Trip** pairs a chronological strip with a Leaflet map. Select a stop to trace only its incoming leg, highlight the stay and open parking, plans, reminders, notes and costs by currency. Print local zones and overnight offsets at both ends. Keep schedule, estimate and actual legible together. On phone lead with next address, copy action and time, then a List / Map toggle preserving selection. Terminal’s board, booking desk, map and souvenir gallery open the same objects.

Calendar overlays leave in half-day steps. PTO and sick leave show accrual, cap, carryover and the projected hours before and after a trip. Separate saved allocations from policy setup. Travel remains usable locked. Keep posted spend linkage session-only. **Memories** lets a year slider reveal places visited more than once. Choose two visits to compare days side by side, then open the actual dates in Pixels. Derive a return postcard from saved trip facts, with a private photo only on explicit unlocked viewing.

## 7 · Media, a collection with a memory

Now, Library, Discover and Calendar are the destinations. Move the five kinds into Library filters. Keep All items, favorite, status, tags, provider search and manual Add. Now gives one continuing work a 160px cover and a broad text column. Beside it set the next three as ruled rows. Below 680px switch to a single list with 80px covers. Let the next episode or page be larger than metadata. Mark next supports Undo. Keep caught up separate from completed.

For absent, blocked or broken artwork, typeset the title against one of twelve commissioned two-ink patterns keyed to work identity. Give books cloth spines, albums square sleeves, games keyed edges. Reserve ratios before load. Put the owner’s note beside artwork, then progress, half-point rating, tags and history. Media notes are session data. Keep Save visible, recover eligible drafts and compare conflicts. Only confirmed changes reach Hub.

**Find something for tonight** narrows saved works by available time where duration is known, mood tags and unfinished status. Offer unknown runtimes separately. Rediscover through a year of actual completions with the note as written then, when available. Keep imprecise release dates in month/year bands. Preserve season detail, artist discographies and separate album/song saves. Give Theater, episode lounge, bookshelves, Music bar and Arcade distinct scale and lighting around these same controls. Never imply playback or invent rewatches.

## 8 · Town, a place with a working interior

Keep direct selection. Fill the space between buildings with evidence of use. Net floats under the pier, a patched awning at the Inn, the back of a clock through Hall glass. Compose three depth planes with paths wide enough to read at phone scale. Retire floating location dots where the roof itself can be picked. On desktop reserve 320px for Today or the selected building. Phone always shows the next unchecked habit and Today count above a pannable district crop. A named building list, district overview and reset stay one tap away.

**One continuous visit.** Select Library. The roof lifts just enough to show rafters, the street recedes and the cutaway aligns its tall window to the exterior opening. Touch the desk to enter Study. A saved concept has source, understood date and archive controls. Notebook opens connected notes read-only. Keep session concepts separate from vault excerpts. Back retraces the same desk, window and street. Preserve World redirects to Town or the exact Pixels visit.

Use morning raking light, midday short shadows, evening pools and a night silhouette with tiny interior occlusions. Have a resident wheel a book cart to the quay, disappear behind the Inn and appear later unloading in the Reading Hall. Time this to a deterministic local vignette. No attendance reward. After a qualifying trip, let its existing keepsake appear on the Inn shelf. A check-in raises the corresponding lot’s awning once, Undo lowers it. The server clock, caps, levels, XP and Stamps remain authoritative. No decay or guilt for absence.

At Home move furniture against real footprints with an entitlement and collision preview. Workshop shows the piece in place before purchase, price and refund eligibility. Preserve cosmetics, courtyard milestones and frame bindings. Hall’s quests use illustrated chapter fronts, Residents use miniature working portraits, Discoveries and Journal reveal annotated object studies. Memory Shelves uses actual shelf silhouettes and Harbor Rhythm uses signal arms with equivalent untimed cues. Preserve return boards and play receipts. Carry this craft through replay, exhausted dialogue and empty shelves.

**Health** opens directly at Clinic with Gym alongside. Put Add weight, the actual editable date, unit and last observation first. Let the illustrated room expand underneath. Separate measurement trends, labs and checkups. Show exact values and gaps without grading bodies. Gym leads with Resume or Start, then routines. During a set keep previous performance, load or assistance, reps, time or distance and local rest timer within thumb reach. Upstairs traces a record to its sets and distinguishes Health trophies from game medals. Preserve stored units. Weekly review has one private editor with a return to the inviting day. Town receives approved stages and counts only.

## 9 · Pixels, a life at four distances

Make Day, Year, Life and Photos equal destinations. Keep the mint night matrix. At desktop scale place Year’s 12×31 field beside a selected-day column. Cut impossible dates away, leave unrecorded cells open, use four solid intensities and a separate source view. Preserve the nine-point formula, tie rules and independent Finance coverage. A blank day says “Nothing recorded.” Never grade it.

On phone show the whole year as orientation, then a seven-column month with full targets and the same selected date. Tap a week in Life to unfold seven actual days. Use the Profile birthday editor in place with its existing guard. Preserve decade, optional age, leap days, distinct week conventions, equivalent tables and URL selection.

**Day** opens with a serif date and source links. Separate timed events from day-only records. Join learning, dated keepsakes and eligible notes and photos. Distinguish trip days from later Town credit. Offer Next recorded day and Same date another year. Browse Photos by capture month, retain original ratios and open originals in Immich. Open Obsidian explicitly with a readable fallback. Neither source scores. Ignore file modification dates.

**The long fold.** Select two dates and align their days vertically by source. Follow an album into Media or a return visit into Travel and come back to the same pair. On phone alternate dates in place. Compose this on demand from bounded reads. No copied journal, inferred milestones or public recap.

## 10 · Public portfolio, a working demonstration

Prerender a two-column opening. Vivek Panchagnula, role, a precise statement of work and direct contact occupy five columns. Seven hold **The Signal House**, a cutaway of two mechanical dispatch stations on opposite banks. Below, the first Work entry is already visible. Phone puts contact before a shallow illustrated elevation.

Send a numbered dispatch. A brass wheel indexes one tooth and a semaphore answers across the water. Interrupt one station. Dispatches collect visibly in numbered slots. Choose when to switch banks, then follow a receipt through the surviving queue. A synchronized event list explains ordering, duplicate suppression and what an operator must decide. Build a deterministic, keyboard-steppable simulation with a printable sectional diagram. Optional 3D exposes the ratchet and linkage. Clearly identify the fictional system. Use no employer topology, private records or live session checks.

Link to Work essays structured around constraint, intervention, evidence and remaining tradeoff. Preserve project anchors. Put embedded projects beside infrastructure to explain the machine. About combines chronology, education, interests and contact. Secrets shows the existing browser-only key exchange in two columns, input, ciphertext and recovered message, with Clear. Keep Workspace a deliberate document crossing.

## 11 · Trust and maintenance

Use a 400px reading column for sign-in, enrollment, setup and unlock. State which account, why the passphrase is needed and that nobody can reset it. Preserve paste, reveal, password managers, invitation rules, safe errors and retry timing. Distinguish session from vault lock. Show auto-lock, encrypted .vvr backup and merge versus typed REPLACE with affected collections before action.

Settings opens as an indexed register with current values. Appearance previews a real table, field and Town crop. Game separates sound and motion. Profile, account, security, leave, connections and About retain direct returns. Show FlightAware key precedence, read-only photo and note scope, test, disconnect and last result. Reveal calendar URLs once, Travel and Media only. If Site API lands, separate key issue, expiry and revoke from Finance opt-in. Explain server decryption and continued API access after browser lock. Never assume this branch shipped.

Admin puts service health, invitations, sessions and audit before destructive controls. Name the affected account and losses, protect self and last admin. Release notices wait for safe reload. Unknown document routes return designed HTTP 404 with Back, Home and Workspace, no private hints. Preserve API errors as JSON.

## 12 · Delivery and proof

1. **Establish the baseline.** Preserve the current checkout. Work from clean main in isolated worktrees. OPS-06 precedes QA-05 in the existing queue. This plan selects design priorities only. Map [coverage.json](coverage.json) IDs, nested dialogs, routes and aliases to owners and representative data. Keep current records, migrations and gates.
2. **Prove the system at its hardest edges.** First deliver Holdings, a failed import, Media without providers, a locked photo frame and phone navigation in both themes. Apply theme before paint under nonce CSP. Extend @vivek/ui with actual consumers, remove duplicated selectors together and update guidance. Keep Angular controls, CSS transitions and interruptible Web Animations small. Use container queries, semantic HTML, SVG and existing lazy Chart.js and Leaflet.
3. **Daily utility first.** Deliver Hub check-in, returns, scoped search, direct trip entry, Media save and Health capture before Day comparisons, month close and travel memories. Keep one Angular shell composing bounded owner APIs, one FastAPI factory, session and SQLite store. Lock invalidates vault work, drafts, charts, search results and thumbnails synchronously. Revoke URLs and reject late results. Logout or owner change clears all sources. Never cache decrypted records durably or send them to analytics.
4. **Earn the spectacle.** Ship illustrated HTML/SVG first. Commission art with licensed sources, scale, pivots, hit regions, palette, LODs and byte budgets in a versioned manifest. Use one Town coordinate system for drawing and picking. Lazy-load Three.js on explicit scene entry, same-origin hashed assets, template canvas, Trusted Types, no eval or blob workers. Render outside Angular on demand. Start phones at 1× resolution with baked light. Drop reflections then detail before falling back to the drawing. Dispose GPU resources on hide, exit, lock, owner change and context loss. Restore eligible selections only.
5. **Separate investments.** Start Garage only on selection. Keep Cards as a possible encrypted benefit and renewal register linked to existing liabilities, Sidequests as optional private ideas without deadlines. Defer both and SimpleFIN pending separate owner and recovery decisions.

### Acceptance is a demonstration

- Keep initial 650 kB warning and 1 MB error, Town 150 KiB lazy delta, 300 KiB SVG art delta, pan p95 ≤16.7ms and tasks ≤50ms. Measure optional WebGL separately in production and obtain review before changing a limit. No Three on initial Hub, unlock or prerender.
- Target p75 LCP ≤2.5s, INP ≤200ms and CLS ≤0.05 on a midrange Android phone over constrained 4G. Test ten cold runs and a ten-minute warm visit. Target 30fps minimum in optional phone scenes. Verify context loss mid-pick and no growth across repeated entries.
- From unlocked Hub, one tap checks a visible habit, two reach pinned Activity via Apps. Allow 15 seconds to log weight and 45 for a two-task visit with known mileage. Time five unprompted trials per flow. Four must pass, with no wrong-record saves.
- Review 320, 390×844, short landscape, tablet and 1280×800 at normal and 200% text, both themes. Require WCAG 2.2 AA, first-Tab skip, keyboard completion, screen reader evidence, forced colours and reduced motion. Test long names, zeros, offline providers, partial data and lock during save with two owners.
- Require paired screenshots, interruption video and working provenance links five levels deep. Reject clipped last rows, fractured words, repeated filler art, unexplained totals, flashes of private content and static mock interactions. Track every inventory ID as done, deferred with reason or out of scope. A token swap passes no journey.

**The finished experience.** At dusk the little launch is moored beneath the reading-room window. Vivek checks off reading on Hub, opens the book and follows its first recorded date into Pixels. There is the train journey, the photograph and a line he wrote in Obsidian. He locks the vault. The photograph and the line disappear immediately. The train, the book and the light in the window stay.
