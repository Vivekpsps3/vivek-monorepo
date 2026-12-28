# Design research

Agent 5 — Creative Research. Written 2026-12-25 for a later creative director.

This document studies exceptional contemporary products and interactive experiences, then extracts transferable principles for this personal software ecosystem. It does **not** recommend cloning another product, and it does **not** redesign or change production behavior.

The suite is one Angular web app, one FastAPI service, and one SQLite database. Public pages live at `/`. The private workspace starts at `/hub`. Finance is a browser-encrypted vault. Travel owns trips, PTO, flights, and maps. Media is a personal journal. Town is a 2.5D isometric projection of real activity. Pixels is a dated year/life/photos view. Settings owns account, appearance, connections, and one-time secrets. Search is Cmd/Ctrl-K. The existing visual direction is warm paper/ink, teal accent, ~72rem content, charts with nearby numeric summaries, and no hover-only tooltips ([docs/DESIGN_GUIDE.md](../docs/DESIGN_GUIDE.md)).

Research method: skimmed repository owners, routes, and `FEATURES.md`; studied public product pages, design writeups, and HIG/docs via web search and fetch; captured public marketing/docs pages as `redesign/screenshots/research-*.png` when the page rendered. Logged-in product UIs were not used. No private data was used.

---

## How to read this

| Label | Meaning |
| --- | --- |
| **Principle** | A reusable design idea, independent of brand. |
| **Apply here** | How the idea could serve this suite without copying the source product. |
| **Do not copy** | Surface, business model, or metaphor that would fight this suite. |
| **Screenshot** | Public-page capture under `redesign/screenshots/`. Marketing pages often show the product only in a device mock. |

A later redesign should treat these as constraints and opportunities, not as a moodboard to paste.

---

## 1. Cross-cutting principles

These apply to Hub, search, Settings, and every domain.

### 1.1 Purpose before chrome

Apple’s current HIG principles are Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, and Delight. Delight is not decoration. Agency includes staying out of the way, letting people explore, and making recovery cheap. Responsibility includes privacy and honest disclosure. ([HIG design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles))

Dieter Rams: useful, understandable, unobtrusive, honest, thorough, less but better. ([10 Principles](https://rams-foundation.org/foundation/design-comprehension/theses/))

**Apply here:** every page should answer one owner question first (net worth, next trip, continue watching, today’s habits, this day). Decorative Town scenes may exist; Finance, Travel, Media, and Hub stay tools.

**Do not copy:** Apple’s platform chrome, SF Symbols as identity, or Rams furniture aesthetics as a visual theme.

### 1.2 Density without noise

Linear’s 2024 redesign treated the inverted-L chrome as the thing that must recede so content can work. The 2026 refresh went further: sidebar a few notches dimmer than content; compact tabs; fewer and smaller icons; structure felt rather than seen, with softer borders. Density is kept; competition for attention is cut. ([2024 redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), [2026 refresh](https://linear.app/now/behind-the-latest-design-refresh))

Monarch’s 2024 refresh increased information density on dashboard, accounts, transactions, and budget; made groups collapsible; and raised contrast. ([Monarch refresh](https://www.monarch.com/blog/monarch-brand-refresh))

**Apply here:** Hub cards, Finance lists, Media library, and Settings indexes can be denser if hierarchy is carried by type, alignment, and quiet dividers rather than nested cards. The design guide already forbids nested cards and decorative icon badges.

**Do not copy:** Linear’s issue-tracker IA, agent workbench, or Inter-as-brand. Do not copy Monarch’s household sharing.

### 1.3 Search and command as a first-class surface

Raycast’s search bar is the product. The 2022 refresh made the bar larger, icons easier to scan, and put contextual actions plus shortcuts in a persistent action bar. Compact Mode hides everything except the query. Principles: fast, simple, delightful. ([Raycast refresh](https://www.raycast.com/blog/a-fresh-look-and-feel), [Raycast](https://www.raycast.com/))

Superhuman: Cmd-K everywhere; the palette teaches shortcuts; fuzzy match plus aliases; context-relevant commands; next action obvious; feedback under ~100ms. ([flow](https://blog.superhuman.com/how-to-design-for-flow/), [command palette](https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/))

Things Quick Find / Type Travel: start typing to go somewhere. ([Things features](https://culturedcode.com/things/features/))

**Apply here:** suite search already opens with Cmd/Ctrl-K, groups results, and keeps Finance names in-memory only while unlocked. Transfer: larger query field, grouped owners, visible keyboard path, recent destinations, and a short action row for the highlighted result (open, unlock Finance, mark next episode). Keep Media provider discovery separate from suite search, as the product already does.

**Do not copy:** dumping every Settings control into the palette; Superhuman’s hide-the-inbox single-tasking on Hub (this suite needs a glanceable overview); Raycast’s extension store.

### 1.4 Charts answer a question, then show the number

Stripe Apps chart layout: choose line / bar / meter / sparkline by the user’s question; constrain chart height; keep sibling charts the same height; pair a headline metric with the chart; loading, error, empty, and populated states share that height so the page does not jump. ([Stripe chart layout](https://docs.stripe.com/stripe-apps/patterns/chart-layout))

The suite already requires a nearby numeric summary and forbids hover tooltips. Stripe’s empty/loading height rule is the missing craft detail.

**Apply here:** Finance Home, Activity, Bills, Planning, Travel PTO, and Pixels summaries.

**Do not copy:** Stripe’s marketing gradient as product identity. The captured Stripe homepage is a payments brand page, not the Dashboard.

### 1.5 Empty, loading, error, locked, stale

Apple Familiarity: consistent feedback. Linear: most of what makes software feel good is what you do not notice. Hub already distinguishes loading, empty, locked, unavailable, stale, and expired per card.

**Apply here:** keep those states visually the same size as the populated card. Name the recovery (Retry, Unlock, Connect Immich) on the card. Never convert a failed source into a zero.

### 1.6 Motion with a job

Things: opening a to-do becomes a paper card; animations keep place. Family: morphs between transaction states. Superhuman: milliseconds matter. Apple spatial design: fade during large movement; keep text flat and readable.

**Apply here:** short state transitions for unlock, save, check-in, and sheet open. Honor reduced motion (Town already has a motion preference). Do not animate charts as decoration.

### 1.7 Keyboard, peek, and recovery

Arc/Dia Peek: inspect a link without losing place. Things: details tucked away until needed. Halide: muscle-memory gestures; one highlight for the active state; color alone is not enough to show mode. ([Halide Mark II](https://developer.apple.com/news/?id=x6bv1a36))

**Apply here:** search result peek into the owning page; Finance lock/unlock as a clear mode with text, not only a color; Undo already required by Travel/Media/Town.

---

## 2. Product studies

Each study lists URLs, what was actually observed, transferable patterns, and what not to copy.

### 2.1 Linear

- URLs: [linear.app](https://linear.app/), [2024 redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), [2026 refresh](https://linear.app/now/behind-the-latest-design-refresh)
- Observed: marketing hero plus inverted-L product chrome; 2026 article diagram of quieter app / location / view / content bars. Screenshot: `research-linear.png`, `research-linear-refresh.png`.
- Patterns: quieter chrome; compact tabs; fewer icons; LCH theme generation from base, accent, and contrast; keyboard and command menu; density without overwhelm.
- Apply: Hub/shell, Finance lists, Media library, Settings.
- Do not copy: issue workflow, cycles, agent sidebar.

### 2.2 Things 3

- URLs: [Things](https://culturedcode.com/things/), [features](https://culturedcode.com/things/features/)
- Observed: public site is a calm product page, not the live app. Screenshot: `research-things.png`. Feature writeup is the source for interaction.
- Patterns: content-first lists; to-do expands into a paper card; extra fields tucked away; Today / This Evening; headings; Magic Plus drag-to-place; Quick Find; progress pies; Upcoming with drag to reschedule.
- Apply: Hub agenda, Travel reminders, Town habits, Library study lists.
- Do not copy: turning Finance ledgers or Media journals into a task manager.

### 2.3 Raycast

- URLs: [raycast.com](https://www.raycast.com/), [fresh look](https://www.raycast.com/blog/a-fresh-look-and-feel)
- Observed: marketing page “Your shortcut to everything.” Screenshot: `research-raycast.png`. Action-panel manual returned HTTP 500.
- Patterns: search as center; larger leading icons; action bar with shortcuts; Compact Mode; learnable shortcuts.
- Apply: suite search and Hub Quick add.
- Do not copy: launcher-as-OS, extension marketplace.

### 2.4 Apple HIG, Fitness, Wallet, Photos, Vision

- URLs: [HIG principles](https://developer.apple.com/design/human-interface-guidelines/design-principles), [Close Your Rings](https://www.apple.com/watch/close-your-rings/), [Fitness+](https://www.apple.com/apple-fitness-plus/), [Wallet](https://www.apple.com/wallet/), [Vision Pro](https://www.apple.com/apple-vision-pro/), [spatial design WWDC23](https://developer.apple.com/videos/play/wwdc2023/10072/), [Photos people/Memories research](https://machinelearning.apple.com/research/recognizing-people-photos), [Memories design notes](https://jackyi.com/apple-photos-memories), [iOS 15 Memories](https://sixcolors.com/post/2021/09/whats-new-in-photos-in-ios-15-and-macos-monterey/)
- Observed: HIG docs page; Wallet stacked passes; Fitness+ marketing; Vision Pro hardware page. Screenshots: `research-apple-hig.png`, `research-apple-wallet.png`, `research-apple-fitness.png`, `research-apple-vision.png`. `apple.com/iphone/photos/` returned 404; Photos patterns come from Apple ML research and designer notes.
- Patterns:
  - Activity rings: three quotas, not twelve metrics; a closed ring is a different shape from an open arc; glanceable in half a second. Three ways to win.
  - Wallet: limited fields on the front; details on the back; pass style by kind; context can surface a boarding pass at the airport; only necessary identity is shared.
  - Photos Memories: group by people, places, events, On This Day; mood is a simple dial; playback can pause on one photo.
  - Spatial: familiar windows and search; important content in the center; controls layered so they stay reachable; text stays flat; start in a window, go immersive only for a key moment; always a way out.
- Apply: Town/Pixels glance states; Travel trip/flight cards; Pixels On This Day from real dates; Town inspectors as readable 2D sheets over the scene.
- Do not copy: Activity ring branding, Apple Pay, HealthKit, Vision Pro immersion, or inventing Memories from missing photo dates.

### 2.5 Arc (historical) and Dia

- URL: [arc.net](https://arc.net/) — farewell page. Arc was deprecated 2026-12-22. Screenshot: `research-arc-farewell.png`.
- Patterns still cited on that page: Spaces/Profiles with optional color identity; Peek without losing place; pinned items; split view.
- Apply: quiet per-app accent in the shell; Peek from search.
- Do not copy: browser chrome, or forcing a new navigation model.

### 2.6 Flighty

- URLs: [flighty.com](https://flighty.com/), [Behind the Design](https://developer.apple.com/news/?id=970ncww4)
- Observed: marketing page with airport-board notifications and a phone mock. Cookie banner present. Screenshot: `research-flighty.png`.
- Patterns: “boringly obvious”; one line per flight, like an airport board; most important fact above the fold; context states (check-in, taxi, delay, landed, bags); assume offline after takeoff; Passport recap of a flying life.
- Apply: Travel Terminal, Hub next-trip, flight status rows. Keep scheduled / estimated / actual times separate, as Travel already does.
- Do not copy: Live Activities, Dynamic Island, friend sharing, or social airport rankings.

### 2.7 Stripe

- URLs: [stripe.com](https://stripe.com/), [chart layout](https://docs.stripe.com/stripe-apps/patterns/chart-layout)
- Observed: marketing homepage; docs page with the chart rules. Screenshots: `research-stripe.png`, `research-stripe-charts.png`.
- Patterns: see §1.4.
- Apply: Finance and any metric page.
- Do not copy: Stripe marketing motion as the suite’s identity.

### 2.8 Spotify and Wrapped

- URLs: [open.spotify.com](https://open.spotify.com/), [Wrapped 2024](https://newsroom.spotify.com/2024-12-04/10-years-spotify-wrapped/), [Wrapped 2025 design](https://spotifyselects.substack.com/p/designing-2025-wrapped-turning-a), [2025 campaign](https://newsroom.spotify.com/2025-12-03/wrapped-marketing-campaign/)
- Observed: logged-out web player with library column, search, and artwork rows. Screenshot: `research-spotify.png`.
- Patterns: artwork-first rows; persistent player; Wrapped turns a year of personal data into a portrait, not a spreadsheet. Recurring Wrapped ideas: lead with the person’s data, make it feel personal, include people with thin data.
- Apply: Media Music bar; Pixels Life poster / year recap using only recorded facts.
- Do not copy: algorithmic home, social sharing, or Wrapped Party.

### 2.9 Letterboxd

- URLs: [letterboxd.com](https://letterboxd.com/)
- Access: WebFetch timed out. Headless capture hit Cloudflare. The Cursor browser loaded the public homepage: dark cinema chrome, poster strip, “Track films you’ve watched.” The captcha screenshot was discarded.
- Patterns from the live page and secondary design notes ([cinema as social object](https://blakecrosley.com/guides/design/letterboxd)): poster as the dense object; diary date-watched distinct from date-posted; half-star ratings; logging should be effortless and on the item.
- Apply: Media movies/series; Theater room; Media calendar with posters or titles on real watch dates.
- Do not copy: social feed, likes, follower graph, or dark-only cinema chrome for the whole suite. The suite is warm paper/ink.

### 2.10 Copilot Money

- URLs: [copilot.money](https://www.copilot.money/), [FAQ](https://www.copilot.money/faq)
- Observed: calm marketing page; phone mock of budget remaining and a spend line. Screenshot: `research-copilot.png`.
- Patterns: data-first; merchant-readable transactions; recurring charges; net worth; budget overage as a tradeoff (“shift $50”) rather than a scolding; assistant never acts without approval.
- Apply: Finance Activity merchant + original description; Bills/subscriptions; Planning suggestions that require explicit acceptance (already a Finance invariant).
- Do not copy: bank-link automation, household sharing, conversational money assistant, or personality modes. This Finance is CSV/manual and encrypted.

### 2.11 Monarch

- URLs: [monarch.com](https://www.monarch.com/), [brand refresh](https://www.monarch.com/blog/monarch-brand-refresh)
- Observed: marketing hero with a laptop dashboard mock. Cookie banner. Screenshot: `research-monarch.png`.
- Patterns: density; contrast; collapsible groups; chart click filters the list on the same page; breadcrumbs; recurring summary of income, cards, and expenses.
- Apply: Finance Activity already drills from charts to filtered lists. Strengthen same-page filter, collapsible account groups, and a Bills/recurring summary.
- Do not copy: partner/household model, or Sankey as a required chart.

### 2.12 Automotive configurators

- URLs: [Porsche USA model start](https://www.porsche.com/usa/modelstart/), [Studio Hans Porsche overview case](https://studiohans.agency/cases/porsche-model-overview)
- Observed: live configurator with model cards, starting price, key specs, filters, and “Load saved build.” Cookie modal. Screenshot: `research-porsche.png`. Tesla configurator fetch returned 403.
- Patterns: orientation; visible price and specs before configure; clear next action; returning users can resume a saved build; staged choices; live preview.
- Apply: Town Workshop furniture (preview, confirm, refund rules already exist); Finance Planning scenarios with persistent totals and labeled assumptions.
- Do not copy: 3D car configurator UX onto ledger pages.

### 2.13 Architectural visualization and interactive Three.js

- URLs: [Bruno Simon](https://bruno-simon.com/), [Lusion](https://lusion.co/), [Active Theory 2024](https://www.commarts.com/webpicks/active-theory-2), [Active Theory v5](https://www.commarts.com/webpicks/active-theory-1)
- Observed: Lusion homepage is a framed 3D scene with HTML headline and “scroll to explore.” Screenshot: `research-lusion.png`. Bruno Simon loaded in the Cursor browser as a start gate (“CLICK TO START”) over a driveable world, with HTML behind-the-scenes, quality, unstuck, and reset. Headless WebGL never left the loading ring, so that screenshot was discarded. Active Theory fetch returned an empty body; Communication Arts writeups describe WebGL environments, a simple work/contact path, and optional AI navigation.
- Patterns: one idea; content never more than a tap or HTML fallback away; start gate for heavy scenes; quality / reduced motion / reset; keyboard plus pointer.
- Apply: Town and the public site. Town already forbids avatar movement; keep direct building/object selection.
- Do not copy: making Hub a game, or requiring WebGL to read portfolio work.

### 2.14 Family

- URL: [family.co](https://family.co/)
- Observed: warm marketing page; human activity labels. Screenshot: `research-family.png`.
- Patterns: readable activity instead of raw chain events; state morphs; self-custody explained in plain language; details that matter.
- Apply: Finance lock/unlock, import receipts, Settings key disclosure.
- Do not copy: crypto wallet IA or playful mascot overload.

### 2.15 Cron / Notion Calendar

- URL: [Notion Calendar](https://www.notion.com/product/calendar)
- Observed: marketing page with a week view mock, mini-month, and calendar list. Screenshot: `research-notion-calendar.png`.
- Patterns: keyboard calendar; command menu; time zones; docs beside events; work and personal calendars in one place.
- Apply: Travel calendar, Finance calendar, Hub agenda. Keep Travel PTO charges and Media imprecise dates honest.
- Do not copy: meeting scheduling links or Notion database editing.

### 2.16 Are.na

- URL: [are.na](https://www.are.na/)
- Observed: text-first homepage; capture / arrange / search / connect; no algorithmic feed. Screenshot: `research-arena.png`.
- Patterns: channels as editable containers; reuse a block in a new context; intentional network.
- Apply: Library study, Media lists, concept notes.
- Do not copy: a social network or public channels.

### 2.17 Criterion Channel

- URL: [criterionchannel.com](https://www.criterionchannel.com/)
- Observed: repertory lobby, programmed collection, gold accent, film stills. Cookie modal. Screenshot: `research-criterion.png`.
- Patterns: programmed rows with a curatorial sentence; collection as a first-class object; stills over generic cards.
- Apply: Media Theater programming of *saved* films; Now as a personal program, not a catalog.
- Do not copy: streaming catalog, subscription wall, or Criterion gold as suite identity.

### 2.18 Peakto

- URLs: [Peakto](https://cyme.io/peakto/), [interface](https://desk.cyme.io/portal/en/kb/articles/peakto-3-02-the-peakto-interface)
- Observed: marketing page (French locale). Screenshot: `research-peakto.png`. Interface docs describe one window: sidebar scope, filter bar, grid, inspector, optional timeline; master / version / variant; Finder-like back/forward; hideable regions.
- Apply: Pixels Photos and Media library: scope, filter, grid, inspector. Keep Immich keys in the vault.
- Do not copy: cloud or uploaded AI search of private photos. Peakto’s own claim is local AI; this suite should stay local/owner-scoped.

### 2.19 Halide

- URLs: [introducing Halide](https://www.lux.camera/introducing-halide/), [Behind the Design](https://developer.apple.com/news/?id=x6bv1a36)
- Observed: 2017 launch essay. Screenshot: `research-halide.png`.
- Patterns: “we made a camera,” not an app; complexity without intimidation; muscle memory; one yellow active state; color alone failed a RAW-mode test, so labels/shape had to carry mode.
- Apply: Finance import/unlock; Gym rest timer; any mode switch.
- Do not copy: camera UI.

### 2.20 Teenage Engineering OP-1 / OP-Z

- URLs: [OP-1 layout](https://teenage.engineering/guides/op-1/original/layout), [teenage.engineering](https://teenage.engineering/), [Sound on Sound OP-1](https://www.soundonsound.com/reviews/teenage-engineering-op1)
- Observed: company homepage is a 2026 advent calendar, not product UI. Screenshot: `research-teenage-engineering.png`. OP-1 guide: four color-coded encoders map to matching on-screen elements; modes take the screen; groups of controls.
- Patterns: few primary actions; color links control to object, plus a non-color cue; two-press depth; playful but immediate feedback.
- Apply: Town rooms — few actions, object-specific inspectors.
- Do not copy: hardware opacity, or a no-undo tape metaphor. This suite requires Undo.

### 2.21 Read.cv (historical)

- URL: [read.cv](https://read.cv/) returned HTTP 402. The product shut down in 2025.
- Historical pattern: show work, don’t tell; flexible profile primitives; editorial restraint.
- Apply: public Work and About.
- Do not copy: a social graph.

### 2.22 Cosmos

- URL: [cosmos.so](https://www.cosmos.so/)
- Observed: search-first visual discovery; color search; collections; hide AI images. Screenshot: `research-cosmos.png`.
- Apply: Media and Photos browsing by color/collection only if it stays owner-scoped.
- Do not copy: shopping, public inspiration marketplace, or social proof.

### 2.23 Granola

- URL: [granola.ai](https://www.granola.ai/)
- Observed: calm notepad mock; jot first; private by default; no bot in the meeting. Screenshot: `research-granola.png`.
- Apply: Media notes, Town weekly review, Library study. Keep the person’s words primary.
- Do not copy: meeting transcription AI.

### 2.24 Superhuman

- URLs: [superhuman.com](https://www.superhuman.com/), [flow](https://blog.superhuman.com/how-to-design-for-flow/), [command palette](https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/)
- Observed: current marketing is an AI suite, not the classic inbox. Screenshot: `research-superhuman.png`. Design essays remain the source.
- Apply: search, import review, mark-next episode.
- Do not copy: hiding Hub overview, or Inbox Zero as a life metaphor.

### 2.25 Amie

- URL: [amie.so](https://amie.so/)
- Observed: now an AI note taker. Screenshot: `research-amie.png`. Original joyful calendar UI is not on the current site.
- Historical lesson still useful: calendar + tasks in one day view; opening a calendar should not feel stressful.
- Apply: Hub agenda / Travel day.
- Do not copy: meeting agents or auto-scheduling.

### 2.26 Structured

- URL: [structured.app](https://structured.app/)
- Observed: visual day timeline with duration, icons, and labeled blocks. Screenshot: `research-structured.png`.
- Patterns: inbox vs committed day; duration as a span; free gaps labeled.
- Apply: Hub Up next, Travel day itinerary, Town Today.
- Do not copy: AI day planner that invents a schedule.

### 2.27 Gentler Streak

- URL: [gentlerstories.com/gentlerstreak](https://gentlerstories.com/gentlerstreak)
- Observed: Activity Path mock; rest as valid; monthly recap vs own history. Screenshot: `research-gentler-streak.png`.
- Patterns: no judgment; rest is a recommendation; compare to your history, not a global leaderboard.
- Apply: Town habits, Gym, Pixels. Pair with Apple’s “three ways to win,” without rings branding.
- Do not copy: mascot Yorhart, HealthKit, or Apple Watch workout chrome.

### 2.28 Rise

- URL: [risescience.com](https://www.risescience.com/)
- Observed: one thesis — sleep debt and circadian rhythm — plus a phone mock. Cookie banner. Screenshot: `research-rise.png`. `rise-app.com` was a parked domain.
- Patterns: one actionable metric; first morning tells you what today means; schedule over a dashboard of sleep stages.
- Apply: Health Clinic and Hub: one next action, not twelve vitals at equal weight.
- Do not copy: sleep-debt product, wearable requirement, or medical claims.

### 2.29 Day One

- URL: [dayoneapp.com](https://dayoneapp.com/)
- Access: WebFetch succeeded. Headless capture hit a human check. Cursor browser loaded the public page: “Your journal for life,” On This Day, encryption. Captcha screenshot discarded.
- Patterns: private journal; On This Day; multimodal entries; encryption and export.
- Apply: Media notes, Travel memories, Pixels day notes. Finance/Health already encrypt.
- Do not copy: streak pressure or Gold upsell.

### 2.30 Polarsteps

- URL: [polarsteps.com](https://www.polarsteps.com/)
- Observed: trip mapped as a path with day pins. Cookie banner. Screenshot: `research-polarsteps.png`.
- Patterns: globe/map of trips; day carousel tied to pins; privacy controls; recap.
- Apply: Travel memories and trip map. Keep the textual place list if tiles fail.
- Do not copy: automatic GPS tracking or friend-follow.

### 2.31 Wanderlog

- URL: [wanderlog.com](https://wanderlog.com/)
- Observed: itinerary and map in one view; flight card with confirmation, terminals, gates. Screenshot: `research-wanderlog.png`.
- Patterns: lists vs booked items; map pins match itinerary rows; reservations stay attached to the day.
- Apply: Travel trip detail.
- Do not copy: email scraping or AI autofill that invents plans.

### 2.32 Sofa, Serializd, TV Time alternatives

- URLs: [sofa.watch](https://sofa.watch/), [serializd.com](https://serializd.com/), [Serializd UX thread](https://www.reddit.com/r/Serializd/comments/1t8cuy8/how_do_people_feel_about_the_uiux_of_serializd/)
- Observed: Sofa is a self-hosted movie/TV tracker with Continue Watching and Ctrl-K. Screenshot: `research-sofa.png`. Serializd marketing is community-first. Screenshot: `research-serializd.png`. User critiques: too many clicks, wasted desktop space, four status buttons that should be one control, Continue Watching not first.
- Apply: Media Now / Hub mark-next; one status control on the item; Continue Watching first.
- Do not copy: social TV community, or Sofa’s media-server stack.

### 2.33 Felt and Mapbox storytelling

- URLs: [felt.com](https://felt.com/), [Mapbox storytelling](https://labs.mapbox.com/storytelling/)
- Observed: Felt marketing map with legend, coordinates, and a comment thread on the map. Mapbox demo explains scroll-driven camera, layer toggles, and authored stops. Screenshots: `research-felt.png`, `research-mapbox-storytelling.png`.
- Patterns: legend and list beside the map; authored camera stops; layers on/off.
- Apply: Travel map room. Travel already requires a textual fallback if tiles fail.
- Do not copy: enterprise GIS, live collaboration, or AI that answers by drawing on the map.

### 2.34 Braun / Rams

- URLs: [Rams theses](https://rams-foundation.org/foundation/design-comprehension/theses/). `braun-audio.com` 10 principles timed out.
- Apply: suite-wide anti-decoration rule already in the design guide.
- Do not copy: Braun product styling.

---

## 3. Transferable ideas by application

### 3.1 Public site (`/`, `/home`, `/work`, `/about`, `/secrets`)

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Lusion / Active Theory | One framed interactive moment; HTML work list always available | Secrets or a single Work moment may be interactive; Work/About stay readable with JS/WebGL failure |
| Read.cv (historical) | Show the work | Work cards lead with the artifact and a plain sentence |
| Rams / HIG | Understandable, unobtrusive | Public pages stay independent of private tracking |
| Bruno Simon | Start gate, quality, reset | Only if a heavy scene exists; never block reading |

Empty/loading/error: prerendered public routes should not flash private chrome. Secrets should explain that keys stay in the browser.

Do not copy: agency portfolio spectacle as the whole site.

### 3.2 Hub, shell, and search

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Linear | Dim chrome; content wins | Shell quieter than Hub cards |
| Raycast / Superhuman | Search is a place, with actions | Cmd-K: grouped results, shortcut hints, unlock row when Finance is locked |
| Things | Today / This Evening | Hub Up next can separate now vs later today without becoming a task app |
| Structured | Day as a timeline | Agenda as a time-ordered strip of Travel, Media, Town, Finance due items |
| Notion Calendar | One calendar of commitments | Agenda already composes owners; keep source labels |
| Arc Peek | Inspect without losing place | Optional peek of a search hit |
| Rise | One next action | Each Hub card: one primary action |

Empty/loading/error: keep per-card states. A locked Finance card must not blank Travel.

Do not copy: Linear inbox, Superhuman single-thread mail, Raycast extensions.

### 3.3 Finance

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Stripe charts | Metric then chart; stable empty height | Home, Activity, Planning |
| Copilot | Readable merchants; original description kept | Activity rows |
| Monarch | Chart filters the list; collapsible groups; recurring summary | Activity, Have, Bills |
| Family | Human-readable events; honest custody | Import receipts, lock/unlock, “server cannot recover passphrase” |
| Halide | Mode is labeled, not only colored | Locked vs unlocked vs importing |
| Wallet | Front fields limited; details behind | Account row vs account detail |
| Porsche configurator | Saved scenario, persistent total | Planning scenarios |

Empty/loading/error: empty vault first steps already exist. Import errors stay on the receipt. Locked search shows unlock, not decrypted names.

Do not copy: bank linking, AI money coach, household net worth, Mint-style shame.

### 3.4 Travel and PTO

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Flighty | One line per flight; status in words | Terminal and Hub next trip |
| Wallet | Boarding-pass hierarchy | Trip/flight card: when, where, confirmation; rest on detail |
| Wanderlog | Itinerary + map together | Trip detail |
| Polarsteps | Day tied to place | Memories; no auto GPS |
| Notion Calendar | Time zones visible | Flight local times already required |
| Felt / Mapbox | Legend, list, authored stops | Map room; textual fallback |
| Structured | Day spans | Trip day itinerary |

Empty/loading/error: missing FlightAware credentials, timeout, and no match stay distinct. Map tile failure keeps the place list. PTO chart failure leaves tiles and forms usable (already specified).

Do not copy: Live Activities, friend flight sharing, Polarsteps social follow.

### 3.5 Media catalog and journal

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Letterboxd | Poster/cover as the object; diary date | Library and calendar |
| Criterion | Programmed rows of *your* films | Theater / Now |
| Sofa | Continue Watching first; Ctrl-K | Now and Hub mark-next |
| Serializd critiques | One status control; logging on the item | Detail and library rows |
| Spotify | Artwork rows; year as a portrait | Music bar; optional year recap from saved history |
| Peakto | Scope, filter, grid, inspector | Library |
| Granola / Day One | Notes stay yours | Item notes |
| Cosmos | Color/collection browse | Optional library facet, owner-only |

Empty/loading/error: provider search already distinguishes timeout, throttle, missing key, and no results. Saved library reads stay database-only.

Do not copy: social feeds, algorithmic discovery home, dark cinema chrome for the suite.

### 3.6 Town, Health, Library study, World

World’s standalone map is retired. `/town/world` bookmarks open a Pixels day. Library study owns concepts.

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Town’s own rule | Direct selection, no avatar walk | Keep |
| OP-1 | Few actions; inspector for the selected object | Rooms |
| Vision spatial | Readable 2D sheets over a scene | Habit, Health, furniture inspectors |
| Gentler Streak | Rest is valid; compare to own history | Habits, Gym |
| Apple rings | Terminal visual state, not an endless number | Optional daily completion marks, not ring branding |
| Rise | One next health action | Clinic |
| Are.na | Manual context | Library study concepts |
| Porsche | Preview then confirm | Workshop |
| Things | Checklists for packing-like steps | Trip reminders if Town surfaces them |
| Halide | Rest timer stays out of the way | Gym timer already disposes on leave/lock |

Empty/loading/error: first-run habit invite; locked Treasury with no amounts; Health lock clears plaintext.

Do not copy: Bruno Simon driving, Gentler mascot, XP that rewrites Finance/Health truth. Stamps stay game-only.

### 3.7 Pixels

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Apple Photos | On This Day from real dates | Day page already joins dated notes/photos |
| Spotify Wrapped | Year as a portrait of recorded facts | Year/Life recap; no invented history |
| Peakto | Timeline of capture dates | Photos tab |
| Gentler / rings | Intensity glance + table alternative | Year already has a table |
| Day One | Day as a journal page | Day notes |

Empty/loading/error: future days, empty history, unavailable sources, locked Finance, and missing birthday stay distinct. Photos never score.

Do not copy: GitHub contribution-graph branding, life-expectancy posters, or Memories movies that invent a story.

### 3.8 Settings

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Family / Wallet | Secrets shown once, then prefix only | API keys and calendar feed URLs already work this way |
| Halide | Dangerous mode is obvious | Finance lock, key mint, vault passphrase |
| Linear | Settings recede | Index groups; no marketing |
| HIG Responsibility | Say what is collected | Immich key, notes directory, ticker disclosure |

Empty/loading/error: expired session returns to Hub. Revealed secrets clear on lock, identity change, and leave.

Do not copy: dumping Settings into the command palette as the only path.

---

## 4. Anti-patterns for this ecosystem

1. **Clone a category leader’s IA.** Linear is not Hub. Copilot is not Finance. Letterboxd is not Media.
2. **Social graphs.** Friends, follows, Wrapped parties, Polarsteps followers.
3. **Automation that writes private truth.** Bank sync, email trip scraping, AI that invents itineraries or budget moves without acceptance.
4. **Hover-only meaning.** The design guide already forbids chart hover tooltips.
5. **Color-only state.** Halide’s RAW lesson. Locked, stale, delayed, and dropped need words.
6. **Layout jump.** Stripe’s equal-height chart states.
7. **Game chrome on tools.** Hub and Finance stay glanceable and numeric.
8. **Heavy 3D without a way out.** Town needs HTML lists (already present). Public Work must remain readable.
9. **Judgment copy.** Budget overage, missed habits, and rest days are facts, not moral scores.
10. **Invented dates.** Media month-only releases, Pixels future days, and Photos without capture dates stay imprecise or absent.
11. **Nested cards and bento decoration.** Already forbidden.
12. **Hiding recovery.** Undo, Retry, Unlock, and Restore stay visible.

---

## 5. Screenshot inventory

Public pages captured 2026-12-25. Viewport 1440×900. Cookie banners appear on some marketing sites. These are reference captures, not product UI audits of logged-in apps.

| File | URL | Notes |
| --- | --- | --- |
| `research-linear.png` | https://linear.app/ | Marketing + product chrome |
| `research-linear-refresh.png` | https://linear.app/now/behind-the-latest-design-refresh | 2026 refresh article |
| `research-raycast.png` | https://www.raycast.com/ | Marketing |
| `research-things.png` | https://culturedcode.com/things/ | Marketing; app UI not public |
| `research-flighty.png` | https://flighty.com/ | Marketing; cookie banner |
| `research-copilot.png` | https://www.copilot.money/ | Marketing + phone mock |
| `research-monarch.png` | https://www.monarch.com/ | Marketing; cookie banner |
| `research-stripe.png` | https://stripe.com/ | Brand homepage |
| `research-stripe-charts.png` | https://docs.stripe.com/stripe-apps/patterns/chart-layout | Chart rules |
| `research-criterion.png` | https://www.criterionchannel.com/ | Lobby; cookie modal |
| `research-arena.png` | https://www.are.na/ | Text-first home |
| `research-lusion.png` | https://lusion.co/ | Framed 3D scene |
| `research-family.png` | https://family.co/ | Marketing |
| `research-granola.png` | https://www.granola.ai/ | Notepad mock |
| `research-polarsteps.png` | https://www.polarsteps.com/ | Trip map mock; cookies |
| `research-notion-calendar.png` | https://www.notion.com/product/calendar | Week-view mock |
| `research-felt.png` | https://felt.com/ | Map + legend |
| `research-mapbox-storytelling.png` | https://labs.mapbox.com/storytelling/ | Storytelling demo intro |
| `research-teenage-engineering.png` | https://teenage.engineering/ | Advent calendar, not OP-1 UI |
| `research-apple-wallet.png` | https://www.apple.com/wallet/ | Stacked passes |
| `research-apple-fitness.png` | https://www.apple.com/apple-fitness-plus/ | Fitness+ marketing |
| `research-apple-vision.png` | https://www.apple.com/apple-vision-pro/ | Hardware page |
| `research-apple-hig.png` | https://developer.apple.com/design/human-interface-guidelines/design-principles | HIG principles |
| `research-gentler-streak.png` | https://gentlerstories.com/gentlerstreak | Activity Path mock |
| `research-rise.png` | https://www.risescience.com/ | Marketing; cookies |
| `research-wanderlog.png` | https://wanderlog.com/ | Itinerary + map mock |
| `research-serializd.png` | https://serializd.com/ | Marketing |
| `research-structured.png` | https://structured.app/ | Day timeline mock |
| `research-porsche.png` | https://www.porsche.com/usa/modelstart/ | Configurator; cookie modal |
| `research-cosmos.png` | https://www.cosmos.so/ | Search-first home |
| `research-arc-farewell.png` | https://arc.net/ | Deprecation page |
| `research-spotify.png` | https://open.spotify.com/ | Logged-out web player |
| `research-halide.png` | https://www.lux.camera/introducing-halide/ | Launch essay |
| `research-peakto.png` | https://cyme.io/peakto/ | Marketing, French |
| `research-superhuman.png` | https://www.superhuman.com/ | Current AI marketing |
| `research-amie.png` | https://amie.so/ | Current note-taker marketing |
| `research-sofa.png` | https://sofa.watch/ | Self-hosted tracker marketing |

**Count: 37** `research-*.png` files.

Not saved, because the capture was a bot check or an unfinished WebGL load:

- Letterboxd — studied in the Cursor browser; cite https://letterboxd.com/
- Day One — studied via fetch and Cursor browser; cite https://dayoneapp.com/
- Bruno Simon — studied in the Cursor browser (start gate + world); cite https://bruno-simon.com/

---

## 6. Research access limits

| Limit | Effect |
| --- | --- |
| Logged-in apps not used | Finance, travel, and media *product* UIs for Copilot, Monarch, Flighty, Things, Raycast, and others were studied from public marketing, docs, and design essays, not from private accounts. |
| Letterboxd | WebFetch timed out. Headless Chrome hit Cloudflare. Cursor browser loaded the public homepage. No Letterboxd screenshot saved. |
| Day One | Headless Chrome got HTTP 403 / human check. Fetch and Cursor browser succeeded. No Day One screenshot saved. |
| Bruno Simon | Cursor browser rendered the start gate and world. Headless WebGL stayed on the loading ring after 45s. No Bruno screenshot saved. |
| Tesla configurator | WebFetch 403. Porsche used instead. |
| Active Theory | Site fetch returned an empty body. Communication Arts writeups used. |
| Read.cv | HTTP 402; product shut down. Historical pattern only. |
| Arc | Live Arc UI gone; farewell page only. |
| Amie | Current product is an AI note taker; original calendar UI not on the live site. |
| Superhuman | Current homepage is an AI suite; flow/palette essays used for interaction principles. |
| Raycast action panel manual | HTTP 500. Refresh essay used. |
| Braun 10 principles page | Timed out. Rams Foundation theses used. |
| Apple Photos product URL | `/iphone/photos/` 404. Memories patterns from Apple ML research and designer notes. |
| Rise | `rise-app.com` parked; `risescience.com` used. |
| Teenage Engineering homepage | Advent calendar, not OP-1/OP-Z UI. OP-1 guide used. |
| Peakto marketing | Served in French in this environment. Interface docs are English. |
| Sofa | `sofa.watch` is a self-hosted tracker, not the older Sofa downtime app. |
| No private suite data | Research did not open the owner’s Finance, Health, Immich, or notes. |

---

## 7. What a later redesign can take from this

Keep the suite’s own owners and privacy split. Borrow:

- quieter chrome and denser, labeled lists (Linear, Monarch);
- search as a fast, grouped, actionable surface (Raycast, Superhuman);
- metric-then-chart with stable empty states (Stripe);
- one-line status for time-critical travel (Flighty, Wallet);
- artwork and continue-watching for media (Letterboxd, Sofa, Criterion);
- rest-friendly habit feedback (Gentler Streak) without mascots or ring clones;
- readable 2D inspectors over Town (Vision, OP-1);
- public-site craft with an HTML path through any 3D moment (Lusion, Bruno Simon).

Leave behind social graphs, bank aggregation, AI that writes the user’s life, and any interaction that needs a native island, watch, or headset.
