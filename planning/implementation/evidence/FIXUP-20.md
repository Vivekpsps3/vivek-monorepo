# FIXUP-20 — Make the Town Treasury door open its actual rooms

- Leaf [#608](https://github.com/Vivekpsps3/vivek-monorepo/issues/608). Parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole implementer on `agent/fixup-20` in `/tmp/vivek-fixup-20`. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/608#issuecomment-7290583709).
- Fresh main `04e9178ebc648a9185cfa53afbec8c0866e44323` includes FIXUP-19, SCENE-02 `b1c9d0ea`, NAV-02 `8126d6ef`, ROOM-01 `95e298d5`, and ROOM-02 `a64f25fa`. Verified the painted and accessible Town controls, shared return allowlist, and mounted Finance Accounts hall and Treasury gallery. GitHub showed no other claim or open PR at launch.
- Product `6a4278346a9cd405d70bd50fe9f5d6552c4015cf`.

## Acceptance

| Row | Browser evidence | Result |
| --- | --- | --- |
| FIXUP-20-A1 | Painted Treasury touch at 390×844 sends a missing vault to Setup with `next=/finance/have?t=hall&entry=town`. Create opens Accounts hall. Keyboard enters the same hall with no spending plan, no budget data, and 52+ kept weeks. Existing drawer records stay behind the gate. The locked picker routes to Unlock in both themes at 390×844 and 1280×800. Wrong passphrase leaves the same URL with the form alert. Back restores the Treasury control and retry opens the hall. Town XP and habit streaks stay independent while the Treasury stage changes to level 5 stage 3 and clears on lock. | PASS |
| FIXUP-20-A2 | Touch and keyboard inspect the actual encrypted synthetic account and posted ledger line. The hall offers Planning study with the canonical Planning action. Gallery keeps its date filter and record selection through reload and Back/Forward. Explicit return reaches Civic and focuses Treasury. Town contains neither the account nor transaction labels nor the account amount. Direct hall omits Town room navigation, direct Finance lock still returns to Accounts, and the legacy Transactions alias still reaches Activity. | PASS |
| FIXUP-20-VIEW | 390×844 and 1280×800 light and dark, plus 320×844 at 200% text. Navigation links retain at least 44 px in both dimensions and fit without page overflow. The room navigation has no serious or critical axe findings. Focus is restored by the real Town building picker after explicit return and native Back from Unlock. Reduced motion is enabled. | PASS |

Audited Chromium at `bb300824` confirmed the locked door linked to `/finance/vault/unlock?next=%2Ftown` at 390×844 and 1280×800 in both themes. A missing vault redirected to Setup with the same Town destination. The audited budget journey confirmed separate Planning and Activity destinations. Fresh main still had those branches plus Finance Home for the ready state.

Captures are in `/tmp/fixup-20-captures`, including the four audited exterior captures and `compat-focused-report` with hall, gallery and Civic return at all tested widths. The fixture uses a worker-local Town server and real synthetic encrypted Finance records created through the existing forms. The browser and server share October 29, 2026 in Los Angeles. The date filter covers the posted synthetic receipt and its existing ledger identity.

## Deletion and compatibility

| Candidate | Previous consumers | Disposition and current owner |
| --- | --- | --- |
| `treasuryFace.href` and `external`, including the bare Finance Home, Planning and Activity substitutions and the manual Unlock return to Town | Town map, its accessible picker, Today and the lot view | Finance navigation owns one entry. The Town model retains status and stage. The existing Finance guard owns Setup and Unlock and resumes the bounded room coordinate. |
| Duplicate string `ExteriorBuilding.href`, its serializer and external-control rendering | Town exterior model, map pointer activation, building picker and test assertions | The map and picker use the same router path and query. The standalone lot and Today use the same Finance entry. The Harbor path, native Back, and terminal focus stay available. |
| Gallery query serialization without a Town entry source | Gallery date filters and selected records | Preserves the fixed public entry marker beside existing filters. The shared vault return allowlist accepts a room tab paired with the fixed Town entry value. A direct Finance lock keeps its Accounts fallback. Private filter text, account fields and selected financial-record IDs are stripped. |

This navigation replacement adds 93 production lines and deletes 83 against fresh main. The additional lines provide explicit room navigation, bounded gate coordinates, direct Finance compatibility and focused return. Test diff is +251/-97 physical lines, including nesting the existing budget test for touch context. Guidance diff is +9/-4 before this evidence file. The same source requests, state owners, data model and budget calculation serve the new navigation. A future room label change goes through Finance’s room list. Changing the default Treasury room goes through the Finance entry exported to Town.

## Verification

The final product is `6a427834`. Chromium 157 runs Karma and Chromium 156 runs Playwright. Make Python commands use the worktree venv on PATH. The corrected browser build lives in the owned second worktree so it cannot replace the assets served by the first browser runs.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-20` | PASS. Docs, Web and Finance profiles. |
| `make test-fast` | PASS. Planning, document paths, shared boundaries, 135 Python and 21 Node script tests. |
| `make lint-web` | PASS. The four lint checks match their existing findings. Engine purity passes. |
| `make typecheck-web` | PASS. Seven TypeScript projects. |
| Audited `town.spec.ts` Treasury journeys | PASS. Four baseline viewport and theme captures and one full budget journey on `bb300824`. |
| `make build-frontends` | PASS. Release `7e364ac0d98e4a780fb7cdea147f30026a403e0992b1625399b28750af570888`. Initial bundle advisory of 737.39 kB against 650 kB. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests. Coverage 78.09% statements, 66.35% branches, 80.69% functions and 83.64% lines. |
| `npm test --prefix apps/finance/frontend -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 567 tests. Coverage 65.8% statements, 53.28% branches, 62.42% functions and 69.35% lines. |
| `npm run test:site -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 9 tests. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts --workers=1 town.spec --grep 'treasury follows'` | PASS. Real vault scenario including five viewport and theme combinations. |
| `npx playwright test --config apps/finance/frontend/playwright.config.ts --workers=1 accounts-hall planning-study treasury-gallery --grep 'lock\|late quote'` | PASS. Eight room lock and privacy cases on the corrected release, including the four existing direct Finance return assertions. |
| `make -o build-frontends e2e` | PASS. 308 Finance Playwright tests and five existing skips on the corrected production build. |
| `npx playwright test --project=suite --workers=1` | PASS. 88 suite browser tests on the corrected production build. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts --workers=2` | PASS. 362 Web Playwright tests on the corrected production build. |

The first focused attempt used separate real-vault scenarios on a shared worker. The Town reset clears Town, Travel, Media and World tables and retains Finance. The acceptance test now creates and reuses one real worker vault in the existing budget journey. It targets the Unlock form’s own alert for the wrong-passphrase message. The revised scenario passed with all original budget and privacy assertions retained. The first final fast run flagged the Finance and shared guidance word budgets. Consolidating the relevant paragraphs brought both under the limit and the rerun passed.

On the first product revision, the initial full Web run passed 361 and timed out in the existing Hall first scene tap at `town-hall.spec.ts:183` while waiting for the Rules board heading. The same assertion timed out in FIXUP-18’s initial Web run and passed its three isolated repeats. The Treasury journey passed the initial run. The unchanged Hall assertion passed all three isolated repeats here. The first Finance run passed 304 with five existing skips and found four direct room lock tests that expected the existing Accounts fallback. Binding the room tab to the Town entry coordinate restored that fallback. All eight focused room lock and privacy tests passed on the corrected release with the original Finance assertions.

## Handoff

- The implementation PR closes only #608. Its timeline records the merge and closure.
- Roadmap #134 receives the verified merge and evidence links. The integration owner reconciles the shared queue.
