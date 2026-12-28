# Decisions

## D1. Isolated worktree

Implementation lives on `feat/visual-redesign` at `/home/vivek/Deployments/vivek-visual-redesign`, branched from `303564d4`. The owner checkout stays on dirty `feat/site-api`. Site API files are neither merged nor discarded.

## D2. Soundings tokens replace the coastal teal kit in place

`packages/ui/tokens.css` is the only palette. Legacy names remain aliases so existing CSS keeps compiling. New work should prefer `--ground`, `--work`, `--ink`, `--action`, and `--mark`.

## D3. Hit targets stay 44px

The masterplan allows a 36px visual button on desktop. Repository guidance requires 44px targets at every size. Controls keep a 44px minimum hit area. Visual density comes from type, rules, and 3px corners.

## D4. Self-hosted variable fonts

Source Sans 3 and Source Serif 4 ship as latin and latin-ext woff2 under `/fonts/`. CSP already allows `font-src 'self'`. Italic is reserved for personal quotations; the italic files are present for that use.

## D5. Theme before paint on the private shell

The public site already set `data-theme` before paint. The private `index.html` now does the same, reading `suite-theme` then `ft-theme`. The public script also reads `suite-theme` first so a workspace choice carries to `/`.

## D6. Garage is selected for this execution

The owner execution request names Garage as the flagship. G01–G07 stay sequential. The inspection bay waits for core acceptance. Cards, Sidequests, and SimpleFIN stay deferred.

## D7. Pixels keep the mint night matrix

`--pixel-*` tokens stay independent of the action blue so Year remains a recorded-fact field rather than a Soundings chrome sample.

## D8. No repeating shimmer

Loading placeholders are static lines, matching the masterplan wait language.

## D9. Gallery exclusion

The component gallery must not enter the production bundle. It will be a development-only entry, not a `routes.json` document path.

## D10. Vermilion is reserved

`--mark` is for the cut. Actions and focus use `--action`. Destructive actions keep `--danger`.

## D11. Page titles are sans; dates and public names are serif

`ui-page-header` defaults to the 26/32 sans page role. Hub dates and other title-role headings opt into `titleRole="title"`.

## D12. Hub habit writes stay inside Hub

Hub check-in and Undo call `/api/town/habits/...` from Hub-owned code. Hub must not import `town.api`.

## D13. Gallery is a separate Angular project

`apps/gallery` is served only in development. The production `web` project does not include it.

## D14. Garage is a switcher destination

`/garage` is a private document path, a switcher home, and a Hub pin. Vehicle names stay out of the URL. Query-only vehicle changes re-run the dirty-draft guard.

## D15. Disposable town fixtures may occupy `:8000`

In this session `:8000` and `:8881` are worktree `tests/e2e/server.py --suite town` processes with synthetic users. They are not the owner production database. `ng serve` still does not set the fixture session cookies.

## D16. Hub phone previews open habits

At 390px Hub shows the first two open habits and a **Show all N habits** control. Desktop still lists every habit. This keeps the next departure on the first phone screen without removing check-in or Undo.

## D17. Hub habit writes use Town’s civil day

`checked_today` is Town’s day. Hub check-in and Undo send `GET /api/town/summary` `today`, not the browser calendar date. The Hub edition date can still follow the viewer clock. Against the disposable Town fixture, that Town day is `2026-10-29`.

## D18. Password-only vaults skip KDF wrap upgrade

`GET /api/auth/passwordless/credentials` returns 404 when wraps are not enrolled. Background `upgradeKdfIfNeeded` treats that 404 as “nothing to upgrade” and does not toast. A real rotation failure still toasts and retries on the next unlock.

