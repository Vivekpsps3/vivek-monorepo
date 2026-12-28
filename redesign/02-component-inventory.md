# Component inventory

Agent 2 — complete component inventory. Written 2026-12-25 for a later redesign. This document lists every user-facing surface found in the repository. It does not redesign the product and it does not change production code.

Machine-readable source of truth: [`coverage.json`](coverage.json).

The earlier visual audit remains at [`02-visual-audit.md`](02-visual-audit.md). A later visual audit should write `03-visual-audit.md`.

## How to use `coverage.json`

1. Load `components[]`. Each record has `id`, `name`, `source`, `consumers`, `purpose`, `existingImplementation`, `applicableStates`, `deficiencies`, `mobileBehavior`, `visualConsistency`, and `migrationStatus`.
2. Treat `summary.componentCount` as the coverage total. After a redesign pass, every `id` should be marked done, deferred, or out of scope.
3. Use `routes` to check that every shipping URL still has an owning page record.
4. Filter by `app` (`finance`, `town`, `shared-ui`, …) or `kind` (`page`, `overlay`, `chart`, `illustration`, …).
5. `applicableStates` is a source-keyword checklist (loading, empty, error, locked, disabled, expired, stale, setup). It is not proof that each state was photographed.
6. `migrationStatus` is a holding label, not a design decision. Almost every surface is `restyle` or `unknown`. The only `replace` is the public JSON 404, because that response has no designed UI.
7. Nested Finance editors that live inside a page template (for example the Activity transaction dialog) have their own extra records so a redesign cannot stop at the parent page.
8. `packages/browser` and `packages/auth` are recorded as non-UI so they are not mistaken for missing screens.

Regenerate from source with `python3 redesign/_build_component_inventory.py` if the tree changes. Do not treat the generator as product code.

## Counts

| Bucket | Count |
| --- | ---: |
| Total records | 196 |
| Angular component records | 165 |
| Extra surfaces (overlays, CSS kit, SVG families, nested dialogs, legacy, proposed) | 31 |
| Angular source files | 164 |

`music-bar.component.ts` exports two components (`media-music-stage`, `media-music-rooms`), so Angular records are one more than component files.

### By app

| App | Records |
| --- | ---: |
| town | 35 |
| finance | 35 |
| shared-ui | 24 |
| pixels | 21 |
| travel | 18 |
| media | 17 |
| settings | 12 |
| shell | 8 |
| hub | 7 |
| site | 6 |
| world | 5 |
| auth | 2 |
| admin | 1 |
| search | 1 |
| server | 1 |
| shared-browser | 1 |
| shared-auth | 1 |
| proposed | 1 |

Apps covered: public site, auth, private shell, Hub, search, admin, Settings, Finance, Travel, Media, Town/Health, Pixels, World/study, shared UI, and the server 404.

## Shared versus local

**Shared kit** (`packages/ui`): `ui-button`, `ui-input`, `ui-select`, `ui-field` / `uiFieldControl`, `ui-card`, `ui-dialog`, `ui-confirm-dialog`, `ui-menu` / `uiMenuItem`, `ui-page-header`, `ui-section-nav`, `ui-data-table`, `ui-state`, `ui-empty-state`, `ui-skeleton`, `ui-badge`, `ui-icon`, `ui-segmented`, plus tokens, `kit.css`, `controls.css`, chart theme, toast/confirm services, and return-link.

**Also global, not Angular components:** toast host and release notice in `app.component`, skip links, native `.btn`, native `input[type=date]`.

**Local systems that a redesign must still visit:**

- Public editorial layout and theme control
- Private app switcher and account menu (custom, not `ui-menu`)
- Finance layout banners, tutorial, Treasury rooms, Chart.js hosts, Activity/import dialogs
- Travel section layout, trip postcards, Leaflet map, Terminal harbor rooms, PTO SVG chart
- Media Now/library/detail, theater, lounge, book shelf, music bar, game cabinet, arcade launch
- Town SVG map, lots, rooms, cosmetics, Health scenes, minigames
- Pixels year/life grids, tables, day cards, photo grids
- Settings shell and section forms
- Library study (current World surface)

There is **no shared date-picker**. Civil dates use the browser control, sometimes wrapped in `ui-input` or `ui-field`.

There are **two button systems**: `ui-button` and native `.btn`.

## Surface map

### Public and identity

Home, Work, About, encryption demo, public nav/theme, sign-in, signup. Unknown URLs currently return JSON `{"detail":"Not found"}` with no site chrome.

### Shell

Private layout, app switcher, search dialog (phone bottom sheet), account menu, admin health chip, session-ended state, dated memory gallery, toasts, confirm dialog, release notice.

### Hub and admin

Hub, Up next / agenda, shortcuts, Quick add, `/hub/admin` account administration.

### Settings

Index plus Account, Profile, Appearance, Game, Finance, API keys, Calendar subscriptions, Photos, Notes, Travel time off, Flight schedules.

### Finance

Vault setup/unlock, Home and charts, Accounts/Holdings/Hall/Gallery/Study, Activity and Calendar, Imports, Bills, Pay, Planning tools, Projection, Stock research, embed, Finance not-found.

### Travel

Trips, new trip, trip detail, map, costs, transport, PTO and forecast chart, calendar, memories, Terminal/harbor rooms, settings presentations.

### Media

Now, library kinds, search/add, detail, discography, calendar, next-episode control, artwork cards.

### Town, Health, World

Map, Today, habit dialogs, Home rooms, Library, Hall, journal, quests, residents, discoveries, workshop, keepsakes, Memory Shelves, Harbor Rhythm, Clinic, Gym, weekly review, Library study / concept sheet / notebook. `/town/world` redirects; leftover World SVGs remain.

### Pixels

Year, Life, Photos, Day (route without a tab), grids, tables, legends, notes, photos.

## Known gaps and risks

These are coverage risks for the later redesign, not a punch list of code changes.

1. Public unknown URLs have no designed error page.
2. `/hub/admin` is inventoried from source; the visual audit could not open it with a non-admin synthetic user.
3. Loading skeletons exist in source (`ui-skeleton`, delayed `ui-state`) but were not held for dedicated screenshots.
4. Immich, Obsidian, TMDB/RAWG artwork, and FlightAware were disconnected in the e2e harness, so live provider chrome is unverified.
5. Clinic and Gym interiors need a vault; locked gates are the reachable state without one.
6. Media Now card layout and artwork fallbacks are known visual failures.
7. Town Quests and Residents drop the illustration language used by the map and rooms.
8. Finance Home can show an empty chart well; Holdings Price collides with freshness badges.
9. Travel trip cards reuse one harbor drawing.
10. Legacy World sprites remain after the renderer was removed; confirm remaining consumers before restyling them.
11. `planning/garage/preview.html` is an untracked proposal, not a shipping screen.
12. Nested Finance import and transaction editors live inside page templates; they are extra records in `coverage.json` so they are not skipped.
13. Tooltip support exists as a `ui-button` input; there is no separate tooltip overlay component.
14. Context menus are mostly `ui-menu` or custom popovers; there is no suite-wide right-click menu.

## What this inventory does not claim

- It does not rank a visual redesign.
- It does not prove every empty/error/locked state in a browser.
- It does not include Karma/Playwright fixtures, planning SVGs, or `node_modules`.
- It does not inventory FastAPI JSON as UI, except the user-visible 404.

## File index

| File | Role |
| --- | --- |
| `redesign/coverage.json` | Full machine-readable inventory |
| `redesign/02-component-inventory.md` | This companion |
| `redesign/02-visual-audit.md` | Prior visual audit, left unchanged |
| `redesign/_build_component_inventory.py` | Regenerator used to build `coverage.json` |
