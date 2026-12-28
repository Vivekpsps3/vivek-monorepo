# Design research, second pass

Agent 6 — External Design Research. Written 2026-12-25 for a later creative director.

This document studies exceptional contemporary products and interactive experiences, then extracts transferable principles for this personal software ecosystem. It does **not** recommend cloning another product, and it does **not** redesign or change production behavior.

The first pass is [05-design-research.md](05-design-research.md). That document already maps Linear, Raycast, Things, Flighty, Stripe, Arc, Spotify, Letterboxd, Copilot, Porsche, Lusion, and many adjacent apps onto Hub, Finance, Travel, Media, Town, Pixels, and Settings. This pass goes deeper on **actual interaction grammar, motion choreography, graphical technique, and layout craft**. It reuses still-valid `research-*.png` captures and adds `research2-*.png` captures of public pages.

The suite remains one Angular web app, one FastAPI service, and one SQLite database. Public pages live at `/`. The private workspace starts at `/hub`. Finance is a browser-encrypted vault. Travel owns trips, PTO, flights, and maps. Media is a personal journal. Town is a 2.5D isometric projection of real activity. Pixels is a dated year/life/photos view. Settings owns account, appearance, connections, and one-time secrets. Search is Cmd/Ctrl-K. Visual direction is warm paper/ink, teal accent, ~72rem content, charts with nearby numeric summaries, and no hover tooltips on charts ([docs/DESIGN_GUIDE.md](../docs/DESIGN_GUIDE.md)). Three.js is currently absent; adding it is a CSP, bundle, and accessibility problem. Town pan budget is p95 ≤ 16.7 ms.

Research method: read 05 and the ASTRA brief; fetched public product pages, HIG/docs, design essays, and award writeups; captured public marketing/docs pages as `redesign/screenshots/research2-*.png` when the page rendered. Logged-in product UIs were not used. No private suite data was used. Captcha and unfinished-load screenshots were discarded.

---

## How to read this

| Label | Meaning |
| --- | --- |
| **Principle** | A reusable design idea, independent of brand. |
| **Apply here** | How the idea could serve this suite without copying the source product. |
| **Do not copy** | Surface, business model, or metaphor that would fight this suite. |
| **Screenshot** | Public-page capture under `redesign/screenshots/`. Marketing pages often show the product only in a device mock. |

Treat these as constraints and opportunities. Do not paste another product’s chrome onto this suite.

---

## 1. What this pass adds beyond 05

05 established quieter chrome, search as a place, metric-then-chart, one-line flight status, artwork-first media, and HTML fallbacks for 3D. This pass adds:

1. **Interaction grammar.** Linear’s command menu starts from the current object. Raycast’s two-keystroke grammar is Enter for the likely action and a second chord for the rest. Geist specifies empty-state recents, page stacks, and `aria-live` result counts.
2. **Motion with a job, including cancelability.** Apple HIG Motion (updated 2025-09-09) requires purposeful, optional, brief, cancelable motion. Moonlitt uses page transitions that teach where a control lives. Things keeps place with short in-place expansion.
3. **Materials as layers.** Apple Liquid Glass belongs on navigation and controls, not on content. This suite already allows restrained glass on navigation/overlays and opaque content surfaces.
4. **Chart questions.** Stripe’s chart-layout docs pick line / bar / meter / sparkline by the user’s question, lock height across loading/error/empty/populated, and put the headline number above the chart. NYT annotation and default-view completeness sit beside that.
5. **Configurator staging.** Lucid shows a live preview, staged trim choices, persistent price, and Save Design. Porsche’s model start uses stills, filters, starting prices, and Load saved build; a January 2026 teardown found stills first and optional 3D on demand. Scout’s home is cinematic but still puts Reserve and fine print in view. Rivian’s configure URL redirected to an inventory shop in this environment.
6. **Award-site craft.** Lando Norris (Awwwards SOTY 2025), Messenger (Developer SOTY 2025), Scout Motors (E-commerce of the Year 2025), and Bruno Simon treat motion as subject-specific and keep a way out.
7. **Mobile craft.** iA Writer, Mela, Moonlitt, Flighty, Things, Overcast, and Apple Design Award 2026 winners show focus modes, cook-mode contrast, glanceable celestial tools, and discoverable actions.
8. **Money homes.** Mercury’s public demo is a calm document: one large balance, thin trend, accounts that add up to it, next actions as pills. Copilot’s 2026 marketing now leads with an assistant; the transferable idea remains “what changed,” with explicit approval.

---

## 2. Cross-cutting interaction, motion, and graphics

### 2.1 Command surfaces start from context

Linear’s command menu, studied in a 2026 teardown, opens on the issue in front of you. The issue title stays visible. The first group is actions on that issue, so the menu never asks which issue you meant. Backspace on an empty field drops the issue and switches to workspace commands. Sub-actions replace the list in place instead of opening a sideways submenu, so the eyes stay still. Number keys pick status or priority only while the field is empty; once you type, numbers are text. Focus never leaves the input. A held arrow stops at the end; a single press wraps. ([Linear command menu teardown](https://www.raphaelsalaja.com/work/command-menu), [Linear first-use walkthrough](https://www.timothyyang.dev/methods/design-critiques/linear))

Raycast’s Action Panel is the same idea at OS scale. Enter runs the primary action. Cmd/Ctrl-K opens every other action for the highlighted item, with shortcuts on the right so the panel teaches itself. Actions are grouped; search flattens them. Submenus and inline recorders stay inside the panel. Esc goes back. ([Action Panel manual](https://manual.raycast.com/action-panel), [two-keystroke grammar](https://bearliu.com/blog/raycast-the-interaction-model)) Screenshot: `research2-raycast-actions.png`. 05 could not load this manual (HTTP 500); this pass did.

Vercel Geist’s Command Menu is a public spec for the same pattern: bind Cmd/Ctrl-K globally; open on a root page; show recents when the query is empty; preserve the query when returning from a sub-page; trap focus and restore it on close; group into pages when a flat list would exceed ~30 items; show keybinds; announce result counts with `aria-live`; Backspace on an empty field pops the page stack. ([Geist Command Menu](https://vercel.com/geist/command-menu)) Screenshot: `research2-geist-command.png`.

A 2026 teardown of Linear’s menu adds motion numbers worth treating as a ceiling for frequent overlays: open ~265 ms, close ~134 ms, height change ~108 ms, no overshoot, because a pointer is often resting on a row. Focus stays in the field; the list is its active descendant. ([Linear command menu teardown](https://www.raphaelsalaja.com/work/command-menu))

**Apply here:** suite search already opens with Cmd/Ctrl-K. Transfer the grammar: empty query shows recent destinations; a highlighted Travel trip or Media item offers a short action row (open, mark next, unlock Finance); a locked Finance hit offers Unlock rather than a dead name. Keep Media provider discovery separate. Do not dump every Settings control into the palette.

**Do not copy:** Raycast’s extension store, Linear’s issue workflow, or Geist’s developer-tool density as a visual theme.

### 2.2 Familiar first, novelty on a budget

Dia’s 2025 design essay names a “Tuesday morning” test: a person switching tools at 10am should already know how to move. Familiar patterns are elevated with craft, not replaced. Novelty is spent only where established patterns do not exist. One obvious path per task. Calm chrome: some controls appear when intent is shown. ([Dia design strategy](https://browsercompany.substack.com/p/the-strategy-behind-dias-design)) Screenshot: `research2-dia-design.png`.

Arc’s historical Peek remains the inspect-without-losing-place pattern. Arc itself was deprecated; Dia’s 2025 essay says the team wants to bring Arc ideas such as sidebar tabs back later, through Dia’s own principles, rather than pasting Arc’s chrome. ([Arc oral history](https://every.to/p/an-oral-history-of-arc-we-made-a-browser-that-people-care-so-much-about), [Peek](https://tidbits.com/2023/05/01/arc-will-change-the-way-you-work-on-the-web/), [Dia design strategy](https://browsercompany.substack.com/p/the-strategy-behind-dias-design)) 05 capture: `research-arc-farewell.png`.

**Apply here:** Hub, Finance, Travel, Media, and Settings should stay immediately understandable. Spend novelty on Town, Pixels, and at most one public-site moment. Search peek can inspect a hit without leaving Hub.

**Do not copy:** Arc’s sidebar-tab religion, or Dia’s AI chat as the suite’s identity.

### 2.3 Density by receding chrome, not by hiding facts

Linear’s March 2026 refresh: do not compete for attention you have not earned; structure should be felt, not seen. Sidebar a few notches dimmer; compact tabs; fewer and smaller icons; softer borders. Headers made consistent so share / copy / open sit in predictable places. If most people do not notice what changed, that is a good sign. ([2026 refresh](https://linear.app/now/behind-the-latest-design-refresh), [changelog](https://linear.app/changelog/2026-03-12-ui-refresh)) Screenshot: `research2-linear-2026.png`. 05 capture: `research-linear-refresh.png`.

The 2024 redesign treated the inverted-L chrome as the thing that must recede. Theme generation from base, accent, and contrast in LCH. Stress-test environment, appearance, and hierarchy before implementation. ([2024 redesign](https://linear.app/now/how-we-redesigned-the-linear-ui)) Screenshot: `research2-linear-2024.png`. 05 capture: `research-linear.png`.

Figma UI3 made the same move for a canvas tool: strip chrome until it is missed, then restore only what work needs; resizable panels; tools within reach; labels optional. ([UI3](https://www.figma.com/blog/behind-our-redesign-ui3/)) Screenshot: `research2-figma-ui3.png`.

Linear Method: purpose-built tools, simple first then powerful, aim for clarity, say no to busy work. ([Method](https://linear.app/method/introduction)) Screenshot: `research2-linear-method.png`.

**Apply here:** shell quieter than Hub cards. Finance lists, Media library, and Settings indexes can be denser if type, alignment, and quiet dividers carry hierarchy. The design guide already forbids nested cards and decorative icon badges.

**Do not copy:** Linear’s issue IA, Figma’s canvas, or Inter-as-brand.

### 2.4 Motion: brief, cancelable, informative

Apple HIG Motion (Liquid Glass guidance added 2025-09-09): add motion purposefully; make it optional; keep feedback brief and precise; avoid motion on frequent interactions; let people cancel motion; never use motion as the only carrier of meaning. Frequent UI should not make people wait. ([HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion)) Screenshot: `research2-apple-motion.png`.

Apple HIG Materials: Liquid Glass is a functional layer for controls and navigation that floats above content. Do not put it in the content layer. Use it sparingly. Regular glass blurs for legibility; clear glass is only for rich media backgrounds. Accessibility settings can reduce transparency or increase contrast, so a solid fallback is required. ([HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials)) Screenshot: `research2-apple-materials.png`.

HIG principles, reintroduced 2026-06-08: Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight. Delight is not decoration. Agency includes cheap recovery. ([HIG principles](https://developer.apple.com/design/human-interface-guidelines/design-principles)) Screenshot: `research2-apple-principles.png`. 05 capture: `research-apple-hig.png`.

Moonlitt, 2026 Apple Design Award for Interaction: Apple cites easy onboarding and Liquid Glass. An independent UI breakdown describes the interaction craft: touching a slider slides chrome off-screen, then returns it in the same order; closing Details shrinks the page into the Full Moon pill, teaching location without copy. The same breakdown notes later performance drop, a review prompt interrupting Details, and Liquid Glass that bounces too much — craft can still fail. ([ADA 2026](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/), [Moonlitt](https://www.flippinghues.com/moonlitt), [Moonlitt UI breakdown](https://dailydesignchallenge.com/breakdowns/moonlitt/), [ADA Q&A](https://developer.apple.com/news/?id=v1nphz91)) Screenshots: `research2-apple-ada-2026.png`, `research2-moonlitt.png`.

Things: opening a to-do becomes a paper card in place; extra fields stay tucked away; animations keep place. Magic Plus drag-to-place is delightful on touch; the transferable idea is create-where-you-mean, not the floating button. ([Things features](https://culturedcode.com/things/features/)) Screenshot: `research2-things-features.png`. 05 capture: `research-things.png`.

Overcast’s redesign history is a warning: hidden gestures fail. Overcast 3 brought actions into the open because people asked for features that already existed. Later versions replaced hidden cards with visible controls. ([Overcast 3](https://marco.org/2017/02/20/overcast3), [Overcast](https://overcast.fm/)) Screenshot: `research2-overcast.png`.

**Apply here:** short transitions for unlock, save, check-in, sheet open, and search. Honor reduced motion (Town already has a motion preference). Do not animate charts as decoration. Prefer visible actions over hover-only or swipe-only paths. The design guide already forbids hover tooltips on charts.

**Do not copy:** Liquid Glass as a suite-wide skin, SF Symbols as identity, or Things’ paper metaphor on Finance ledgers.

### 2.5 Charts answer a question, then show the number

Stripe Apps chart layout, fetched this pass: choose line / bar / meter / sparkline by the user’s question; constrain height; keep sibling charts the same height; pair a headline metric with the chart; loading, error, empty, and populated states share that height so the page does not jump. Line charts show direction; bars compare totals from zero; meters show a snapshot breakdown; sparklines show shape beside a KPI. Do not put more than three charts in a row. ([Stripe chart layout](https://docs.stripe.com/stripe-apps/patterns/chart-layout)) Screenshot: `research2-stripe-charts.png`. 05 capture: `research-stripe-charts.png`.

NYT graphics: annotate the pattern; the default view should tell the complete story, because most readers never interact. Words on a graphic should highlight the relevant pattern, not merely say “here is some data.” ([Amanda Cox interview](https://simplystatistics.org/posts/2012-06-01-interview-with-amanda-cox-graphics-editor-at-the-new/))

The Pudding: one point, one chart; scrollytelling only when the transition itself carries meaning; on mobile, stack charts if animation would fatigue or hide content; replace hover with fixed annotation. ([responsive scrollytelling](https://pudding.cool/process/responsive-scrollytelling/), [storytelling](https://pudding.cool/process/how-to-make-dope-shit-part-3/), [The Pudding](https://pudding.cool/)) Screenshot: `research2-pudding.png`.

Apple Weather: glance modules first; tap a module for the hourly chart; 10-day range bars plus the numbers. Progressive disclosure, not a wall of charts. ([iOS 16 Weather](https://www.macrumors.com/guide/ios-16-weather/))

**Apply here:** Finance Home, Activity, Bills, Planning, Travel PTO, and Pixels summaries. Keep nearby numeric summaries. Empty wells should be a deliberate empty of the same height as the chart, not a stranded button.

**Do not copy:** Stripe marketing gradients, NYT news chrome, or Pudding scrollytelling on ledger pages.

### 2.6 Glance, then depth

Flighty: one line per flight, like an airport board; most important fact above the fold; context states; assume offline after takeoff. “Boringly obvious.” ([Behind the Design](https://developer.apple.com/news/?id=970ncww4), [Flighty](https://flighty.com/)) Screenshot: `research2-flighty.png`. 05 capture: `research-flighty.png`.

Google Flights: calendar cells carry a price; date grid and price graph make flexible dates comparable; price insight uses words (“low / typical / high”) plus a history graph, not a confidence percentage. Hover popovers exist; this suite should keep the price visible without hover. ([Google Flights](https://www.google.com/travel/flights), [date picker pattern](https://noti.st/mrmurphy/Zy3ib6/pattern-library-google-flights-date-picker)) Screenshot: `research2-google-flights.png` shows the search home, not the date grid.

iA Writer: chrome gets out of the way; Focus Mode highlights the current sentence or paragraph and fades the rest. Features earn their place by increasing focus. 2025 Apple Design Award Interaction finalist. ([iA Writer](https://ia.net/writer), [ADA 2025 finalist essay](https://ia.net/topics/apple-design-award-2025)) Screenshot: `research2-ia-writer.png`.

Mela cook mode: current step in full contrast; neighbors dimmed but visible; large type; tap to advance; timers in the same view. ([Mela](https://mela.recipes/)) Screenshot: `research2-mela.png`.

**Apply here:** Hub cards, Travel Terminal, Media Now, Town Today, Pixels Day. One primary fact, then depth. Gym rest timer and Finance unlock are mode changes that should stay labeled.

**Do not copy:** Live Activities, Dynamic Island, or a writing-app aesthetic on dashboards.

### 2.7 Configurators: preview, stage, persist, resume

Porsche model start: filter, compare starting price and specs, configure, load a saved build. Cookie modal was dismissible this pass. ([Porsche USA model overview](https://www.porsche.com/usa/modelstart/)) Screenshot: `research2-porsche.png`. 05 capture: `research-porsche.png`.

Independent January 2026 teardown: Porsche 911 configurator loaded 46 pre-rendered studio images and zero WebGL on the default path, with an optional “Open 360° View” for 3D on demand. Fast stills first; immersion second. ([12 configurators](https://podifai.com/blog/we-reverse-engineered-12-product-configurators))

Lucid Air configure: live vehicle preview, trim list with prices, exterior/interior thumbnails, persistent total, Save Design. ([Lucid Air configure](https://www.lucidmotors.com/air/configure)) Screenshot: `research2-lucid.png`.

Scout Motors, Awwwards E-commerce of the Year 2025: one sentence, one reserve action, cinematic product, fine print in view. Immersion that delays the decision fails. ([Scout](https://www.scoutmotors.com/), [Locomotive case](https://locomotive.ca/en/work/scout-motors)) Screenshot: `research2-scout.png`.

Rivian configurator URLs redirected in this environment to an inventory shop (`https://rivian.com/configurations/r1t` landed on the R1S shop). The shop still shows filters, delivery estimates, and saved preferences, but it is not the staged builder. Configurator patterns above come from Porsche, Lucid, Scout, and published teardowns. Screenshot: `research2-rivian.png`.

**Apply here:** Town Workshop furniture (preview, confirm, refund rules already exist); Finance Planning scenarios with persistent totals and labeled assumptions; Travel plan-a-trip with visible fields instead of a mode gate.

**Do not copy:** 3D car configurator UX onto ledger pages, or a purchase funnel.

### 2.8 Interactive 3D: one idea, HTML always available

Lusion: framed 3D scene, HTML headline, scroll to explore. DOM still owns layout; canvas is a layer. Independent reviews note missing reduced-motion and weak focus treatment — a lesson in what not to ship. ([Lusion](https://lusion.co/), [Lusion v3 teardown](https://rickcreates.com/design/r/2023-10-02-lusion-v3)) Screenshot: `research2-lusion.png`. 05 capture: `research-lusion.png`.

Bruno Simon: start gate, driveable world, HTML behind-the-scenes, quality, unstuck, reset. Headless Chromium this pass rendered the world after a long wait; the Cursor browser showed the start gate. ([Bruno Simon](https://bruno-simon.com/)) Screenshot: `research2-bruno-simon.png`.

Messenger (abeto), Awwwards Developer Site of the Year 2025: a tiny Three.js planet with a delivery character. Heavy 3D and performance can coexist when performance is a design requirement. Headless capture reached the title/begin screen. ([Messenger](https://messenger.abeto.co/)) Screenshot: `research2-messenger.png`.

Lando Norris, Awwwards Site of the Year 2025: one visual thread (the helmet), labeled interactions, motion that matches the subject. Headless capture showed the contour field and chrome; the portrait/WebGL layer did not fully paint in that environment. ([Lando Norris](https://landonorris.com/), [teardown](https://rickcreates.com/design/r/2025-11-20-lando-norris)) Screenshot: `research2-lando.png`.

Active Theory: headless Chromium received the WebGL-unsupported fallback. The Cursor browser later rendered the live scene: dark field, chrome mark, Work/Contact pill, “scroll down.” The studio’s own stance, as reported in teardowns: 3D earns its place only when it deepens involvement. Text drawn only in canvas is the anti-pattern. ([Active Theory](https://activetheory.net/)) Screenshot of the fallback: `research2-activetheory.png`.

Accessible 3D portfolio rules: real HTML text; canvas `aria-hidden` if decorative; still fallback; detect WebGL before loading the engine; honor reduced motion; skip link past the scene. ([3D portfolio requirements](https://threejsresources.com/blog/3d-portfolio-websites-three-js), [accessible interactive portfolios](https://getaltwise.com/guides/interactive-portfolio-website-canvas-3d-game-custom-cursor-accessibility))

**Apply here:** Town and at most one public-site moment. Town already forbids avatar movement; keep direct building/object selection and HTML lists. Public Work must remain readable if a heavy scene fails. Three.js is not currently in the bundle; SVG/DOM Town, Chart.js, and Leaflet remain the safe insertion points.

**Do not copy:** making Hub a game, requiring WebGL to read Work, custom cursors, or ignoring reduced motion.

### 2.9 Personal data as a portrait, not a feed

Spotify Wrapped 2025: a year of listening as a portrait, filtered through the person’s own rhythm. Design system driven by personal data; motion adapts to millions of variations. Sharing and Wrapped Party are Spotify’s business, not this suite’s. ([Wrapped 2025 design](https://spotifyselects.substack.com/p/designing-2025-wrapped-turning-a), [Rive writeup](https://rive.app/blog/spotify-used-rive-for-spotify-wrapped-2025)) Screenshot: `research2-spotify-wrapped-2025.png`. 05 capture: `research-spotify.png`.

Letterboxd: poster as the dense object; diary date-watched distinct from date-posted; logging on the item. Headless Chromium hit Cloudflare; the Cursor browser loaded the public homepage: dark cinema chrome, poster strip, “Track films you’ve watched.” No Letterboxd screenshot saved. ([Letterboxd](https://letterboxd.com/), [cinema as social object](https://blakecrosley.com/guides/design/letterboxd))

Day One: private journal, On This Day, encryption, export. Headless Chromium got a human check; the Cursor browser loaded “Your journal for life.” No Day One screenshot saved. ([Day One](https://dayoneapp.com/))

**Apply here:** Pixels year/life recap and Media year views using only recorded facts. Media library can be artwork-first with honest fallbacks when covers are missing.

**Do not copy:** social feeds, Wrapped parties, streak pressure, or dark cinema chrome for the whole suite.

---

## 3. Product studies

Each study lists URLs, what was actually observed, transferable patterns, and what not to copy. Products already covered in 05 are restudied here for interaction and motion, not repeated as mood.

### 3.1 Linear

- URLs: [linear.app](https://linear.app/), [2024 redesign](https://linear.app/now/how-we-redesigned-the-linear-ui), [2026 refresh](https://linear.app/now/behind-the-latest-design-refresh), [Method](https://linear.app/method/introduction)
- Observed: marketing chrome; 2024 and 2026 essays; Method principles. Screenshots: `research-linear.png`, `research-linear-refresh.png`, `research2-linear-2024.png`, `research2-linear-2026.png`, `research2-linear-method.png`.
- Patterns: quieter chrome; command menu starts from context; shortcuts taught inline; LCH themes; purpose-built tools.
- Apply: Hub/shell, Finance lists, Media library, Settings, search.
- Do not copy: issue workflow, cycles, agent sidebar.

### 3.2 Raycast

- URLs: [raycast.com](https://www.raycast.com/), [Action Panel](https://manual.raycast.com/action-panel), [fresh look](https://www.raycast.com/blog/a-fresh-look-and-feel)
- Observed: marketing page; Action Panel manual loaded this pass. Screenshots: `research-raycast.png`, `research2-raycast-actions.png`.
- Patterns: Enter / more-actions grammar; shortcuts visible; grouped then searchable actions.
- Apply: suite search and Hub Quick add.
- Do not copy: launcher-as-OS, extension marketplace.

### 3.3 Apple HIG, Design Awards, Weather, Wallet

- URLs: [principles](https://developer.apple.com/design/human-interface-guidelines/design-principles), [motion](https://developer.apple.com/design/human-interface-guidelines/motion), [materials](https://developer.apple.com/design/human-interface-guidelines/materials), [ADA 2026](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/), [ADA 2025](https://developer.apple.com/design/awards/2025/)
- Observed: HIG docs; 2026 winners page. Screenshots: `research2-apple-principles.png`, `research2-apple-motion.png`, `research2-apple-materials.png`, `research2-apple-ada-2026.png`. 05: `research-apple-hig.png`, `research-apple-wallet.png`, `research-apple-fitness.png`, `research-apple-vision.png`.
- Patterns: purpose and agency; cancelable motion; glass only on chrome; 2026 Interaction winner Moonlitt; 2026 Visuals winner Tide Guide (hour-by-hour charts anyone can read); 2025 Interaction finalists iA Writer and Mela.
- Apply: suite-wide motion and materials; Town inspectors as readable 2D sheets; Pixels glance + table.
- Do not copy: Liquid Glass as identity, Activity rings, Vision immersion.

### 3.4 Things 3

- URLs: [Things](https://culturedcode.com/things/), [features](https://culturedcode.com/things/features/)
- Observed: features page with Today / This Evening mocks. Screenshots: `research-things.png`, `research2-things-features.png`.
- Patterns: in-place expansion; tucked fields; Today vs Evening; Quick Find / Type Travel; progress pies.
- Apply: Hub agenda, Travel reminders, Town habits.
- Do not copy: turning Finance or Media into a task manager.

### 3.5 Flighty and Google Flights

- URLs: [Flighty](https://flighty.com/), [Behind the Design](https://developer.apple.com/news/?id=970ncww4), [Google Flights](https://www.google.com/travel/flights)
- Observed: Flighty marketing with phone mock; Google Flights search home. Screenshots: `research-flighty.png`, `research2-flighty.png`, `research2-google-flights.png`.
- Patterns: one line per flight; status in words; date flexibility as a grid or graph; price insight with a history chart.
- Apply: Travel Terminal, Hub next trip, PTO calendar. Keep scheduled / estimated / actual distinct.
- Do not copy: Live Activities, friend sharing, or Google’s booking funnel.

### 3.6 Stripe and Mercury

- URLs: [Stripe charts](https://docs.stripe.com/stripe-apps/patterns/chart-layout), [Mercury demo](https://demo.mercury.com/dashboard)
- Observed: Stripe docs; Mercury public demo dashboard with sample company “Jane.” A “try Mercury” panel overlays the right side. Screenshots: `research-stripe.png`, `research-stripe-charts.png`, `research2-stripe-charts.png`, `research2-mercury-demo.png`.
- Patterns: question-matched charts; stable empty height; Mercury’s one large balance, thin 30-day line, graph/table toggle, accounts that add up, action pills, cents smaller than dollars.
- Apply: Finance Home and any metric page. Money gets the largest type. Nearby numbers stay.
- Do not copy: Stripe marketing motion, Mercury’s bank-account IA, or the demo overlay.

### 3.7 Arc / Dia

- URLs: [Dia design](https://browsercompany.substack.com/p/the-strategy-behind-dias-design), [arc.net](https://arc.net/)
- Observed: Dia essay; Arc farewell remains the live Arc URL. Screenshots: `research2-dia-design.png`, `research-arc-farewell.png`.
- Patterns: Tuesday-morning familiarity; novelty budget; Peek; one path per task.
- Apply: shell familiarity; search peek; Town/Pixels as the novelty spend.
- Do not copy: browser chrome.

### 3.8 Spotify, Letterboxd, Criterion, Sofa

- URLs: [Wrapped 2025 design](https://spotifyselects.substack.com/p/designing-2025-wrapped-turning-a), [Letterboxd](https://letterboxd.com/), [Criterion](https://www.criterionchannel.com/), [Sofa](https://sofa.watch/)
- Observed: Wrapped essay; Letterboxd in the Cursor browser only; Criterion and Sofa from 05. Screenshots: `research2-spotify-wrapped-2025.png`, `research-spotify.png`, `research-criterion.png`, `research-sofa.png`.
- Patterns: artwork rows; year as portrait; poster grid; programmed rows of *your* films; Continue Watching first.
- Apply: Media Now, library, calendar, Theater.
- Do not copy: social graph, algorithmic home, dark cinema chrome for the suite.

### 3.9 Copilot Money and Monarch

- URLs: [Copilot](https://www.copilot.money/), [Copilot transactions](https://help.copilot.money/en/articles/9554412-transactions-tab-overview), [Monarch refresh](https://www.monarch.com/blog/monarch-brand-refresh)
- Observed: Copilot marketing now leads with an assistant, budget leftover, and “never acts without approval.” Screenshots: `research-copilot.png`, `research2-copilot.png`, `research-monarch.png`.
- Patterns: readable merchants; original description kept; overage as a tradeoff; suggestions require acceptance; charts answer “what changed.”
- Apply: Finance Activity, Bills, Planning. Explicit acceptance is already a Finance invariant.
- Do not copy: bank linking, household sharing, personality modes, conversational money coach.

### 3.10 Automotive configurators

- URLs: [Porsche](https://www.porsche.com/usa/modelstart/), [Lucid](https://www.lucidmotors.com/air/configure), [Scout](https://www.scoutmotors.com/), [Rivian shop](https://rivian.com/configurations/r1t)
- Observed: Porsche model overview; Lucid live configure; Scout cinematic home; Rivian inventory shop after configurator redirect. Screenshots: `research-porsche.png`, `research2-porsche.png`, `research2-lucid.png`, `research2-scout.png`, `research2-rivian.png`.
- Patterns: staged choices; live preview; persistent price; save/resume; stills first, 3D on demand.
- Apply: Workshop, Planning, trip planning.
- Do not copy: car-sales UX.

### 3.11 Three.js / WebGL and award sites

- URLs: [Lusion](https://lusion.co/), [Bruno Simon](https://bruno-simon.com/), [Messenger](https://messenger.abeto.co/), [Lando Norris](https://landonorris.com/), [Active Theory](https://activetheory.net/), [Awwwards winners](https://www.awwwards.com/annual-awards/winners)
- Observed: see §2.8. Screenshots: `research-lusion.png`, `research2-lusion.png`, `research2-bruno-simon.png`, `research2-messenger.png`, `research2-lando.png`, `research2-activetheory.png`.
- Patterns: one idea; start gate; HTML path; quality/reset; performance as design.
- Apply: Town and public site.
- Do not copy: spectacle as the whole product.

### 3.12 Beautifully designed mobile applications

| App | URLs | Observed | Transfer | Do not copy |
| --- | --- | --- | --- | --- |
| iA Writer | [ia.net/writer](https://ia.net/writer) | Marketing page with Focus Mode mock. `research2-ia-writer.png` | Focus the current sentence; hide chrome while writing | A writing app as Hub |
| Mela | [mela.recipes](https://mela.recipes/) | Marketing page. `research2-mela.png` | Current step in contrast; neighbors visible | Recipe IA |
| Moonlitt | [Moonlitt](https://www.flippinghues.com/moonlitt) | Marketing with phone/watch mocks. `research2-moonlitt.png` | Transitions that teach location; content immersive, chrome familiar | Moon-tracker product |
| Overcast | [overcast.fm](https://overcast.fm/) | Simple marketing page. `research2-overcast.png` | Visible actions beat hidden gestures | Podcast player chrome |
| Things | [features](https://culturedcode.com/things/features/) | See §3.4 | In-place cards | Task-manager IA |
| Flighty | [flighty.com](https://flighty.com/) | See §3.5 | Board-line status | Native islands |
| Day One | [dayoneapp.com](https://dayoneapp.com/) | Cursor browser only | On This Day; encryption | Streaks, Gold upsell |
| Gentler Streak | [gentlerstories.com/gentlerstreak](https://gentlerstories.com/gentlerstreak) | 05 capture `research-gentler-streak.png` | Rest is valid; compare to own history | Mascot, HealthKit |
| Halide | [Behind the Design](https://developer.apple.com/news/?id=x6bv1a36) | 05 capture `research-halide.png` | Mode labeled, not only colored | Camera UI |

### 3.13 Additional references found independently

- **Vercel Geist** — command-menu spec. `research2-geist-command.png`.
- **Figma UI3** — canvas-first chrome. `research2-figma-ui3.png`.
- **The Pudding** — visual essays; hover replaced by annotation. `research2-pudding.png`.
- **Google Flights** — date grid / price graph. `research2-google-flights.png`.
- **Mercury demo** — calm money home. `research2-mercury-demo.png`.
- **Scout Motors** — immersive commerce that still converts. `research2-scout.png`.
- **Lucid** — live configure with persistent total. `research2-lucid.png`.
- **Linear Method** — purpose-built, simple first. `research2-linear-method.png`.
- **NYT graphics** — annotation and default-view completeness. No screenshot; essay sources above.
- **Apple Weather** — glance modules then hourly depth. No screenshot; MacRumors guides above.

05 studies that remain valid and are not restudied at length: Family, Notion Calendar, Are.na, Peakto, Teenage Engineering, Cosmos, Granola, Superhuman, Structured, Rise, Polarsteps, Wanderlog, Serializd, Felt, Mapbox storytelling, Rams. Their captures remain `research-*.png`.

---

## 4. Motion and graphics techniques worth transferring

| Technique | Source | Transfer here | Limit |
| --- | --- | --- | --- |
| In-place expansion | Things | Open a Hub agenda row or Media item without losing the list | Do not expand Finance ledger rows into paper cards |
| List-replace, not submenu | Linear command menu | Search sub-actions replace the result list | Keep Esc / Backspace recovery |
| Spatial return | Moonlitt | Closing a Town inspector or search peek returns toward the control that opened it | Honor reduced motion with a fade |
| Stable chart well | Stripe | Loading/empty/error/populated share height | Do not animate the series as decoration |
| Headline then chart | Stripe, Mercury | Net worth, next flight, continue watching | Nearby numbers required |
| Annotation on the graphic | NYT, Pudding | Label the spike, the due bill, the trip day | No hover-only values |
| Glance module, tap for depth | Apple Weather, Flighty | Hub cards, Terminal, Pixels Day | One primary action per card |
| Contrast for the current step | Mela, iA Writer | Import review, cook-like sequences, Gym rest | Keep neighbors visible |
| Stills first, 3D on demand | Porsche, Lucid | Workshop preview; optional Town enhancement | HTML list always present |
| Start gate and reset | Bruno Simon | Only if a heavy public scene exists | Never block reading Work |
| Data-driven motion system | Wrapped 2025 | Optional Pixels year recap from recorded facts | No invented history |
| Subject-matched motion | Lando Norris, Scout | Town weather/time of day; public site one moment | Motion in one place at a time |
| Glass on chrome only | Apple Materials, design guide | Nav, search overlay, sheets | Content surfaces stay opaque |
| Visible actions | Overcast, Serializd critiques | Media status on the item; Travel trip actions | No swipe-only delete |

Timing, from the Linear command-menu teardown rather than invented: frequent overlays should open in roughly a quarter-second and leave faster than they arrived; height changes can be near-instant; no looping decoration. Apple HIG: keep feedback brief, and let people cancel motion. Town pan remains under the existing 16.7 ms budget.

---

## 5. Principles by domain

### 5.1 Public site (`/`, `/home`, `/work`, `/about`, `/secrets`)

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Dia | Tuesday-morning familiarity | Public pages stay readable and quiet |
| Lusion / Messenger / Bruno | One framed interactive moment | Secrets or a single Work moment may be interactive; Work/About stay readable if JS/WebGL fails |
| Scout / Lando | One sentence, labeled interaction, motion in one place | Home already has editorial craft; keep it |
| Active Theory fallback | A scene that cannot run must still say so | Prefer HTML content over a “not supported” dead end |
| iA Writer | Show the work, hide chrome | Work cards lead with the artifact |

Empty/loading/error: prerendered public routes should not flash private chrome. Secrets should explain that keys stay in the browser.

Do not copy: agency-portfolio spectacle as the whole site.

### 5.2 Hub, shell, and search

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Linear 2026 | Dim chrome; content wins | Shell quieter than Hub cards |
| Linear / Raycast / Geist | Context-first command surface | Empty query: recents. Highlighted hit: open + one owner action |
| Dia | Familiar shell, novelty elsewhere | Switcher and search stay obvious |
| Things / Structured | Today vs later | Hub Up next can separate now vs later today |
| Rise / Flighty | One next action | Each Hub card: one primary action |
| Arc Peek | Inspect without losing place | Optional peek of a search hit |
| Mercury | One large number, then the parts | Unlocked Finance chip: net worth, then split |

Empty/loading/error: keep per-card states. A locked Finance card must not blank Travel. First paint should not look failed.

Do not copy: Linear inbox, Raycast extensions, Superhuman single-thread mail.

### 5.3 Finance

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Stripe / Mercury | Metric then chart; graph/table toggle; stable empty height | Home, Activity, Planning |
| Copilot | What changed; merchant + original description; approve suggestions | Activity, Bills, Planning |
| Mercury | Cents smaller than dollars; accounts add up to the total | Home and Accounts |
| Wallet / Halide | Front fields limited; mode labeled | Account row vs detail; locked vs unlocked |
| Porsche / Lucid | Saved scenario, persistent total | Planning scenarios |
| Family (05) | Human-readable events; honest custody | Import receipts, “server cannot recover passphrase” |

Empty/loading/error: empty vault first steps already exist. Import errors stay on the receipt. Locked search shows unlock, not decrypted names. The empty Home well should become a chart or a deliberate empty of chart height.

Do not copy: bank linking, AI money coach, household net worth, shame copy.

### 5.4 Travel and PTO

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Flighty | One line per flight; status in words | Terminal and Hub next trip |
| Google Flights | Flexible dates as a comparable grid; insight in words | Optional date exploration; keep prices visible without hover |
| Wallet | Boarding-pass hierarchy | Trip/flight card: when, where, confirmation |
| Wanderlog / Polarsteps (05) | Itinerary + map; day tied to place | Trip detail; no auto GPS |
| Notion Calendar (05) | Time zones visible | Flight local times already required |
| Felt / Mapbox (05) | Legend, list, authored stops | Map room; textual fallback |

Empty/loading/error: missing FlightAware credentials, timeout, and no match stay distinct. Map tile failure keeps the place list.

Do not copy: Live Activities, friend flight sharing, email scraping.

### 5.5 Media catalog and journal

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Letterboxd | Poster/cover as the object; diary date | Library and calendar; honest fallbacks when art is missing |
| Criterion / Sofa (05) | Programmed rows of *your* films; Continue Watching first | Theater / Now |
| Overcast / Serializd critiques | Visible actions; one status control on the item | Detail and library rows; Save should not hide progress |
| Spotify | Artwork rows; year as a portrait | Music bar; optional year recap from saved history |
| Peakto (05) | Scope, filter, grid, inspector | Library |
| Day One / Granola (05) | Notes stay yours | Item notes |
| iA Writer | Focus the current item | Detail reading, not a second editor chrome |

Empty/loading/error: provider search already distinguishes timeout, throttle, missing key, and no results. Saved library reads stay database-only. Now’s crushed cards are a layout bug independent of providers.

Do not copy: social feeds, algorithmic discovery home, dark cinema chrome for the suite.

### 5.6 Town, Health, Library study, World

World’s standalone map is retired. `/town/world` bookmarks open a Pixels day. Library study owns concepts.

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Town’s own rule | Direct selection, no avatar walk | Keep |
| OP-1 / Moonlitt | Few actions; inspector for the selected object; chrome steps aside | Rooms |
| Vision / Apple spatial (05) | Readable 2D sheets over a scene | Habit, Health, furniture inspectors |
| Gentler Streak (05) | Rest is valid; compare to own history | Habits, Gym |
| Mela | Current step in contrast | Weekly review, Gym rest |
| Porsche | Preview then confirm | Workshop |
| Bruno / Lusion | Start gate, HTML path, reset | Only if a heavier scene is added |

Empty/loading/error: first-run habit invite; locked Treasury with no amounts; Health lock clears plaintext.

Do not copy: Bruno Simon driving, mascots, XP that rewrites Finance/Health truth.

### 5.7 Pixels

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Apple Photos / Day One | On This Day from real dates | Day page already joins dated notes/photos |
| Spotify Wrapped | Year as a portrait of recorded facts | Year/Life recap; no invented history |
| Apple Weather | Glance then depth | Year squares plus table |
| Pudding | One point, one chart; stack on mobile | Life poster; no scrollytelling that hides the table |
| Peakto (05) | Timeline of capture dates | Photos tab |

Empty/loading/error: future days, empty history, unavailable sources, locked Finance, and missing birthday stay distinct. Photos never score.

Do not copy: GitHub contribution-graph branding, life-expectancy posters, or Memories movies that invent a story.

### 5.8 Settings

| From | Idea | Apply without cloning |
| --- | --- | --- |
| Family / Wallet (05) | Secrets shown once, then prefix only | API keys and calendar feed URLs already work this way |
| Halide | Dangerous mode is obvious | Finance lock, key mint, vault passphrase |
| Linear | Settings recede | Index groups; no marketing |
| HIG Responsibility | Say what is collected | Immich key, notes directory, ticker disclosure |
| Dia | One obvious path | Do not hide Settings only in a clever gesture |

Empty/loading/error: expired session returns to Hub. Revealed secrets clear on lock, identity change, and leave.

Do not copy: dumping Settings into the command palette as the only path.

---

## 6. Anti-patterns

1. **Clone a category leader’s IA.** Linear is not Hub. Copilot is not Finance. Letterboxd is not Media. Mercury is not a personal vault.
2. **Social graphs.** Friends, follows, Wrapped parties, Polarsteps followers.
3. **Automation that writes private truth.** Bank sync, email trip scraping, AI that invents itineraries or budget moves without acceptance.
4. **Hover-only meaning.** Chart hover tooltips are already forbidden. Google Flights hover prices and Dia’s hover-revealed bookmark button are reminders, not models for this suite.
5. **Hidden gestures as the only path.** Overcast’s own redesign history.
6. **Color-only state.** Locked, stale, delayed, and dropped need words.
7. **Layout jump.** Stripe’s equal-height chart states.
8. **Game chrome on tools.** Hub and Finance stay glanceable and numeric.
9. **Heavy 3D without a way out.** Town needs HTML lists. Public Work must remain readable. Active Theory’s unsupported page is not an acceptable Work fallback.
10. **Canvas-only text.** Lusion/Active Theory teardowns. Keep real HTML.
11. **Ignoring reduced motion.** Lusion v3 and Active Theory teardowns both flag this.
12. **Judgment copy.** Budget overage, missed habits, and rest days are facts, not moral scores. Copilot’s “Roast me” personality is the opposite of this suite.
13. **Invented dates.** Media month-only releases, Pixels future days, and Photos without capture dates stay imprecise or absent.
14. **Nested cards and bento decoration.** Already forbidden.
15. **Hiding recovery.** Undo, Retry, Unlock, and Restore stay visible.
16. **Spending the novelty budget on navigation.** Dia’s lesson. Do not reinvent the switcher to look original.
17. **Glass on content.** Apple Materials and the design guide both keep content opaque.
18. **Motion on frequent actions.** Apple HIG. Checking a habit or opening search should not wait on choreography.

---

## 7. Opportunities for original work

These are research opportunities, not a redesign and not a recommendation to implement now.

1. **Harbor-quiet Hub.** Linear-dim shell, Mercury-like one number per unlocked money chip, Flighty-like next trip line, Things-like today vs later. Original because the owners stay separate and Finance stays locked until asked.
2. **Search as a grammar.** Geist/Raycast/Linear: recents, grouped owners, one action row, unlock when needed. Original because Finance names stay in-memory and Town/Pixels/Health can join later without server-side vault search.
3. **Finance Home well.** Stripe height + Mercury headline + nearby numbers. Original because there is still no stored net-worth series; do not invent one.
4. **Travel board.** Flighty line + Google Flights comparable dates, without hover-only prices. Original because scheduled/estimated/actual already stay distinct.
5. **Media shelf.** Letterboxd density with warm paper, honest missing-art fallbacks, Continue Watching first, one status control. Original because this is a private journal, not a social diary.
6. **Town inspectors.** Moonlitt spatial return + Vision 2D sheets + OP-1 few actions. Original because the harbor illustration already exists.
7. **Pixels portrait.** Wrapped’s “portrait of recorded facts” without sharing, doodles, or invented story. Keep the table.
8. **Public one-moment.** If a heavy scene is ever added, follow Porsche’s stills-first rule and Bruno’s start gate, with HTML Work always present.
9. **Planning as a saved build.** Lucid/Porsche resume, persistent total, labeled assumptions, explicit acceptance.
10. **Settings as a connection board.** Quiet index, secrets once, dangerous modes labeled.

Refuse: universal activity score; server-side Finance/Health search; Town XP for spending or unlock; social sharing of Pixels/Town/Health; AI that writes the owner’s life.

---

## 8. Screenshot inventory

### 8.1 Reused from 05 (`research-*.png`)

Still-valid public-page captures from 2026-12-25. Count: **37**. See [05 §5](05-design-research.md) for the full table. Representative files: `research-linear.png`, `research-raycast.png`, `research-things.png`, `research-flighty.png`, `research-copilot.png`, `research-stripe-charts.png`, `research-lusion.png`, `research-porsche.png`, `research-spotify.png`, `research-arc-farewell.png`.

### 8.2 New this pass (`research2-*.png`)

Public pages captured 2026-12-25. Viewport 1440×900. Cookie banners were dismissed when a matching control was found. These are reference captures, not logged-in product audits.

| File | URL | Notes |
| --- | --- | --- |
| `research2-linear-2024.png` | https://linear.app/now/how-we-redesigned-the-linear-ui | 2024 redesign essay |
| `research2-linear-2026.png` | https://linear.app/now/behind-the-latest-design-refresh | 2026 refresh essay with chrome diagram |
| `research2-linear-method.png` | https://linear.app/method/introduction | Method principles |
| `research2-raycast-actions.png` | https://manual.raycast.com/action-panel | Action Panel manual; 05 had HTTP 500 |
| `research2-apple-principles.png` | https://developer.apple.com/design/human-interface-guidelines/design-principles | HIG principles |
| `research2-apple-motion.png` | https://developer.apple.com/design/human-interface-guidelines/motion | HIG Motion |
| `research2-apple-materials.png` | https://developer.apple.com/design/human-interface-guidelines/materials | HIG Materials / Liquid Glass |
| `research2-apple-ada-2026.png` | https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/ | 2026 ADA newsroom |
| `research2-things-features.png` | https://culturedcode.com/things/features/ | Today / This Evening mocks |
| `research2-flighty.png` | https://flighty.com/ | Marketing; cookie banner dismissed |
| `research2-stripe-charts.png` | https://docs.stripe.com/stripe-apps/patterns/chart-layout | Chart rules |
| `research2-dia-design.png` | https://browsercompany.substack.com/p/the-strategy-behind-dias-design | Dia design essay |
| `research2-spotify-wrapped-2025.png` | https://spotifyselects.substack.com/p/designing-2025-wrapped-turning-a | Wrapped 2025 design essay |
| `research2-copilot.png` | https://www.copilot.money/ | Marketing + phone mock |
| `research2-mercury-demo.png` | https://demo.mercury.com/dashboard | Public demo dashboard; overlay panel |
| `research2-porsche.png` | https://www.porsche.com/usa/modelstart/ | Model overview after cookie dismiss |
| `research2-lucid.png` | https://www.lucidmotors.com/air/configure | Live Air configure |
| `research2-scout.png` | https://www.scoutmotors.com/ | Cinematic home |
| `research2-rivian.png` | https://rivian.com/configurations/r1t | Redirected inventory shop, not the builder |
| `research2-lusion.png` | https://lusion.co/ | Framed 3D scene |
| `research2-bruno-simon.png` | https://bruno-simon.com/ | Headless world after long wait |
| `research2-messenger.png` | https://messenger.abeto.co/ | Title / begin screen |
| `research2-lando.png` | https://landonorris.com/ | Opening chrome; portrait/WebGL incomplete in headless |
| `research2-activetheory.png` | https://activetheory.net/unsupported | Headless fallback; live scene seen later in Cursor browser |
| `research2-geist-command.png` | https://vercel.com/geist/command-menu | Command Menu spec |
| `research2-ia-writer.png` | https://ia.net/writer | Focus Mode marketing |
| `research2-mela.png` | https://mela.recipes/ | Marketing |
| `research2-google-flights.png` | https://www.google.com/travel/flights | Search home |
| `research2-pudding.png` | https://pudding.cool/ | Visual-essay index |
| `research2-figma-ui3.png` | https://www.figma.com/blog/behind-our-redesign-ui3/ | UI3 essay |
| `research2-moonlitt.png` | https://www.flippinghues.com/moonlitt | Marketing with device mocks |
| `research2-overcast.png` | https://overcast.fm/ | Marketing |

**New count: 32** `research2-*.png` files.  
**Reused count: 37** `research-*.png` files.  
**Total reference captures cited: 69.**

Not saved, because the capture was a bot check, a remote-browser file that could not be copied onto this Linux workspace, or an unfinished load:

- Letterboxd — Cursor browser loaded the public homepage; headless Chromium hit Cloudflare. Cite https://letterboxd.com/
- Day One — Cursor browser loaded the public page; headless Chromium got a human check. Cite https://dayoneapp.com/
- Active Theory live scene — Cursor browser rendered the WebGL home after load; only the headless fallback was saved to disk.
- Bruno Simon start gate — Cursor browser showed “CLICK TO START”; the saved headless capture is the later world view.

---

## 9. Research access limits

| Limit | Effect |
| --- | --- |
| Logged-in apps not used | Finance, travel, and media *product* UIs for Copilot, Mercury (beyond the public demo), Flighty, Things, Raycast, Linear, and others were studied from public marketing, docs, demos, and design essays. |
| Letterboxd | Headless Cloudflare. Cursor browser loaded the homepage. No file saved under `redesign/screenshots/`. |
| Day One | Headless human check / HTTP 403. Cursor browser loaded the homepage. No file saved under `redesign/screenshots/`. |
| Active Theory | Headless received `/unsupported`. Cursor browser rendered the live scene. Saved file is the fallback. |
| Lando Norris | Headless capture incomplete: contour field and chrome, portrait/WebGL not fully painted. |
| Rivian configurator | Requested configure URLs redirected to an inventory shop. |
| Tesla configurator | Not retried this pass; 05 recorded HTTP 403. |
| Apple developer ADA 2026 index | Earlier WebFetch returned 403. Newsroom article was captured. A later search/fetch of `developer.apple.com/design/awards/` succeeded and confirmed Moonlitt (Interaction) and Tide Guide (Visuals). |
| Google Flights date grid | Search home captured; date-grid interaction taken from published pattern writeups. |
| Mercury demo | Public sample data; a promotional overlay covers part of the right column. |
| Cursor browser screenshots | Letterboxd, Day One, Bruno start gate, and Active Theory live scene were visible in the IDE browser, but those image files live on the browser host and could not be copied into `redesign/screenshots/` on this Linux workspace. |
| No private suite data | Research did not open the owner’s Finance, Health, Immich, or notes. |
| Production unchanged | No application files were edited. |

---

## 10. What a later redesign can take from this pass

Keep the suite’s own owners and privacy split. Borrow:

- context-first search grammar with visible actions (Linear, Raycast, Geist);
- dim chrome and felt structure (Linear 2026, Figma UI3);
- Tuesday-morning familiarity, novelty spent on Town/Pixels (Dia);
- brief, cancelable, informative motion (Apple HIG, Moonlitt, Things);
- glass on overlays only (Apple Materials, existing design guide);
- question-matched charts with stable wells and nearby numbers (Stripe, Mercury, NYT);
- one-line travel status and comparable dates (Flighty, Google Flights);
- artwork-first private media with visible actions (Letterboxd, Sofa, Overcast);
- staged preview and saved scenarios (Porsche, Lucid);
- one interactive moment with an HTML path (Lusion, Bruno, Messenger, Scout);
- year as a portrait of recorded facts (Wrapped, Day One, Pixels).

Leave behind social graphs, bank aggregation, AI that writes the user’s life, hidden-only gestures, canvas-only text, and any interaction that needs a native island, watch, or headset.
