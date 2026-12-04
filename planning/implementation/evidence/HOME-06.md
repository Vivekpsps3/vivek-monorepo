# HOME-06 — implementation evidence

- Leaf [#469](https://github.com/Vivekpsps3/vivek-monorepo/issues/469). Parent scopes [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304) and [#312](https://github.com/Vivekpsps3/vivek-monorepo/issues/312).
- Sole issue worker on `agent/home-06` in `/tmp/vivek-home-06`. Base `93299f832a7d6c3853cb4f4163277874ef642fdb` (NOTE-03 merge, PR #706). Tested product `4eac4877fc874cfe4198a592174e17f13814b873`. These checks ran on that tree.
- Fresh `origin/main` also contains the NOTE-03 archive `868be302` (PR #707). This branch was not rebased onto it. Open PR #708 is NOTE-04 and does not edit these files. [Claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/469#issuecomment-7419491653).

## Acceptance

| Row | Observed outcome and proof | Result |
| --- | --- | --- |
| HOME-06-A1 | A synthetic note `12:34` ("Harbor morning note") and photo `asset-a` on `2024-03-10` bind to `living-frame`. The vault row stores the frame id and source id only. Lock Finance, then reopen the frame: neutral sample art, "Sample coastal print", "No photo is saved.", and no title, excerpt, clock, or image. The same clear happens in the frame Karma test after `lockFinance`. | PASS |
| HOME-06-A2 | Removing the binding deletes only that `frame_bindings` row. The note delete count stays 0 and the living layout GET still contains `living-frame` with no layout PUT. A missing note on a complete read, and a missing photo after the day read, show an empty frame and do not show the old title or "Second harbor". | PASS |
| HOME-06-LIFE | An ordinary save failure and a revision conflict keep the typed source id. A held save whose vault session changes before the write does not store the row or paint the title. Lock and session clear drop the resolved title, excerpt, and thumbnail. A truncated note read stays neutral and does not claim the source is gone. | PASS |
| HOME-06-VIEW | `tests/e2e/home-frames.spec.ts` ran the bind, lock, and deleted-source journey at 390×844 touch and 1280×800 keyboard, in light and dark, with reduced motion. Source, save, and kind controls are at least 44px. Axe on `app-frame-binding` reported no violations. The page does not scroll sideways. Save focuses the status line. Initial open does not steal the room's focus return. | PASS |

Synthetic titles and excerpts are fixtures. The public layout keeps the opaque frame id. Resolved text and the photo blob exist only while the vault is unlocked and the current read still contains the source.

## Deletion and compatibility

| Candidate | Previous consumers | Surviving owner | Disposition |
| --- | --- | --- | --- |
| Static sample figure inside the Home frame action | Home room template and Town Home Playwright | `app-frame-binding` neutral face | Replaced the figure with the frame component. Locked and unbound frames still show the sample title and "No photo is saved." |
| No prior frame binding store | None | Finance vault collection `frame_bindings` through `openFrameBindings` | Added. The record is a frame id plus a photo or note source id. Titles, excerpts, thumbnails, paths, and API keys are rejected by the parser. |

- Feature addition on `93299f83`. Production added 559 lines and removed 5. Tests added 694 lines. Guidance and data docs added 19 lines and removed 9, before this evidence file. No generated bundle or screenshots are committed.
- One binding owner. Home reads the public layout as before and resolves a binding only through the Finance vault. Lock clears the live view. Removing a frame does not delete the photo or note.
- Health collections stay `health_stats`, `health_prs`, `health_workouts`, and `town_reviews`. `frame_bindings` is a Finance owner collection.

## Verification

- `PATH="$PWD/.venv/bin:$PATH" make test-fast` — PASS. Planning validation, shared boundaries, 135 Python unit tests, and 21 Node tests. Suite discovery lists 16 files.
- `make lint-web` and `make typecheck-web` — PASS on this tree before the evidence file.
- `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` — PASS, 863 tests. Statements 77.83% (15017/19294), branches 66.01%, functions 81.09%, lines 83.38%.
- `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` — PASS, 571 tests. Statements 65.84% (8804/13371), branches 53.56%, functions 62.56%, lines 69.42%.
- `python3 -m pytest apps/finance/backend/tests/test_frame_binding_owner.py -q` — PASS, 1 test. Ciphertext has no title. Another owner cannot list or delete the row.
- `python3 scripts/check_collection_policy.py` — PASS.
- `make build-frontends` — PASS. Release `313301dc393f2251c98bc97fede1615137a1aba761ae2a5ec9b5e8506ada79a4`. The existing initial-bundle advisory remains at 728.15 kB.
- `npx playwright test --config apps/web/e2e/playwright.config.ts` — PASS, 376 tests.
- `npx playwright test --project=suite` — PASS, 114 tests, including the four frame viewports.
- `make e2e` — PASS, 326 Finance Playwright tests passed and 4 skipped.

The first frame browser run failed on a strict-mode locator because the empty sentence is both the empty face and the status line. The assertion now uses `[data-frame-empty]`. The product copy is unchanged.

## Handoff

- The implementation PR body closes only #469.
- Parents #304 and #312 stay open. #277 stays open. Roadmap #134 receives a status comment after the merge.
- Queue archive is a separate PR after this merge is on `origin/main`.
