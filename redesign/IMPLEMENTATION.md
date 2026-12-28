# Soundings implementation

Coordinating plan for the visual and product transformation. Resume from this file, then `PROGRESS.md`, `DECISIONS.md`, and `ISSUES.md`.

## Checkout

| Item | Value |
| --- | --- |
| Implementation worktree | `/home/vivek/Deployments/vivek-visual-redesign` |
| Branch | `feat/visual-redesign` |
| Base | `303564d4` (`main`, Merge PR #797) |
| Dirty owner checkout | `/home/vivek/Deployments/vivek-monorepo` on `feat/site-api` with uncommitted Site API work. Do not reset, stash, or develop Soundings there. |
| Production data | Untouched. No deploy, publish, or external merge. |

`node_modules` and `.venv` in the worktree are symlinks to the owner checkout.

## Ownership

One design system lives in `packages/ui`. Apps consume tokens and shared controls. Domain data stays in the owning app. Garage, if built, owns `apps/web/src/app/garage/` and the `garage_books` vault collection through Finance's public record capability.

Do not create a second token sheet, a second vault, or a second Finance store.

## Dependency graph

```text
Phase 1 tokens, fonts, theme-before-paint
  -> Phase 2 motion tokens and reduced-motion
    -> Phase 3 shared controls
      -> Phase 4 phone chrome
        -> Phase 5 representative screens
          -> Phase 6 applications
            -> Garage G01 -> G02 -> G03 -> G04 -> G05 -> G06 -> G07
              -> inspection bay / Three.js (after G07)
              -> G08–G15 extensions
          -> Phase 7 usability
            -> Phase 8 visual QA loop
              -> Phase 9 performance
                -> Phase 10 ASTRA-REVIEW.md
```

Shared foundations must land before application restyles. Garage storage (G01) can proceed beside visual work because it does not share UI files. Garage UI waits for G01 and the shared control language.

## Workstreams

| ID | Stream | Owner files | Status |
| --- | --- | --- | --- |
| W1 | Design system and visual foundations | `packages/ui/tokens.css`, `fonts.css`, `layout.css`, `kit.css` | In progress |
| W2 | Typography, iconography, illustration | `packages/ui/fonts.css`, `ui-icon`, Hub/Town/public drawings | Started |
| W3 | Motion | `packages/ui/motion.css`, overlay CSS | Started |
| W4 | Shared interactive components | `packages/ui/src/ui-*`, `controls.css` | In progress |
| W5 | Responsive and mobile | shell CSS, dialog sheet, page gutters | In progress |
| W6 | Shell, navigation, search | `private-layout`, search dialog | In progress |
| W7 | Hub | `apps/web/src/app/hub/` | In progress |
| W8 | Garage domain | `apps/web/src/app/garage/`, vault policy | G01–G02 proven; G03 in progress |
| W9 | Garage Three.js | lazy scene after G07 | Pending |
| W10 | Finance | `apps/finance/frontend/` | In progress |
| W11 | Travel | `apps/travel/frontend/` | In progress |
| W12 | Media | `apps/media/frontend/` | In progress |
| W13 | Town | `apps/web/src/app/town/` | In progress |
| W14 | Health | `apps/web/src/app/town/health/` | In progress |
| W15 | Pixels | `apps/web/src/app/pixels/` | In progress |
| W16 | Public portfolio | `apps/site/` | In progress |
| W17 | Backend and persistence | vault policy, 404 documents | G01 and 404 proven |
| W18 | Graphics performance | Town pan, optional WebGL | Pending |
| W19 | Accessibility | focus, names, reduced motion, 44px | Continuous |
| W20 | Independent visual QA | `redesign/evidence/` | Pending |
| W21 | Functional regression | root gates | Continuous |
| W22 | Coverage consistency | `redesign/coverage.json` | Continuous |

Cards (#195), Sidequests (#194), and SimpleFIN stay deferred.

## Phase tasks

### Phase 1 — Shared visual foundations

- [x] Isolated worktree from `303564d4`
- [x] Soundings tokens with legacy aliases
- [x] Self-hosted Source Sans 3 and Source Serif 4
- [x] Layout primitives and the cut mark
- [x] Theme before first paint on private and public shells
- [x] Development-only component gallery excluded from production bundles
- [x] DESIGN_GUIDE / FRONTEND alignment
- [ ] Token consumers inspected on real screens
- [x] Garage listed in root and web `AGENTS.md`

### Phase 2 — Motion

- [x] Timing and easing tokens from the masterplan
- [x] Press, overlay, sheet, reduced-motion CSS
- [ ] Interruptible overlay and route transitions in components
- [x] Application motion preference wired to `data-motion`

### Phase 3 — Components

Use `coverage.json`. Shared `ui-*` first, then native `.btn` consumers, then app screens. Implementation and verification stay separate.

### Phase 4 — Mobile

Phone bottom destinations, sheets, 360–390px workflows, safe areas, keyboard.

### Phase 5 — Representative screens

Hub, dense Finance, complex mobile editor, Garage inspection, Town or Pixels, public home, auth, settings. Desktop and 390px. Independent critique before propagating.

### Phase 6 — Applications

Follow `MASTERPLAN.md` sections 3–11. Garage follows issues #755–#770. Inspection bay after G07. No invented maintenance advice.

### Phases 7–10

Usability measurements, visual QA loop, performance against existing budgets, then `ASTRA-REVIEW.md`.

## Gallery

The Soundings component gallery is a separate Angular application in `apps/gallery`. It imports production `@vivek/ui` controls and uses synthetic fixtures only. It is not imported by `apps/web/src/main.ts` or `apps/web/src/app/routes.ts`.

Open it from the worktree root:

```bash
npm run gallery
```

or `ng serve gallery`. Then visit http://localhost:4300/. The page has light/dark theme, a reduced-motion toggle, viewport notes for 390 and 1280, and sections for tokens, type, buttons, fields, choice controls, badges, cards, empty/error/loading states, dialogs, menus, tables, skeletons, segmented controls, the cut mark, and motion samples.

Production `ng build web` uses `apps/web/src/main.ts` and `apps/web/tsconfig.app.json`. Those graphs do not include `apps/gallery`.

## Resume instructions

1. Work only in `/home/vivek/Deployments/vivek-visual-redesign`.
2. Read `PROGRESS.md` for the last completed task and the next one.
3. Do not modify the dirty `feat/site-api` checkout.
4. Run the gates listed in root `AGENTS.md` for files actually changed.
