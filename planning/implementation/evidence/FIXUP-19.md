# FIXUP-19 — Keep Town appearance preview and Apply together

- Leaf [#607](https://github.com/Vivekpsps3/vivek-monorepo/issues/607). Parents [#578](https://github.com/Vivekpsps3/vivek-monorepo/issues/578) and [#304](https://github.com/Vivekpsps3/vivek-monorepo/issues/304).
- Sole implementer on `agent/fixup-19` in `/tmp/vivek-fixup-19`. [Issue claim](https://github.com/Vivekpsps3/vivek-monorepo/issues/607#issuecomment-7283667430).
- Fresh main `645823759c175b6473f0fdf99ad055efa2af70ac` includes FIXUP-18. NAV-04 `2e4a6013` and SCENE-08 `3ca43de6` are ancestors. The Settings registry, owner-bound return, Appearance preview, and owner-keyed scene service are mounted. GitHub showed no other claim or open PR at launch.
- Product commit `e80f73d8fd5f645eed33f4803ce9710745e694cb`.

## Acceptance

| Row | Browser evidence | Result |
| --- | --- | --- |
| FIXUP-19-A1 | At 390×844 in both themes the season picker and Apply are entirely in the first viewport. A touch on Town sound alone enables Apply. With Summer and sound selected, another touch attempts a synthetic blocked device write. The alert receives focus, Apply remains enabled, and the two selected settings remain in the unsaved preview. Retrying focuses the device confirmation. Town shows Summer and sound on. Reduced motion keeps ambience still and the audio spy records zero contexts. | PASS |
| FIXUP-19-A2 | Keyboard selects Winter, discards with focus returned to the picker, previews Town, and applies with Enter at 1280×800. Reload discards the uncommitted preview and retains the applied setting across the month boundary. Owner 2's key keeps its independent setting while owner 1 is active. The component test switches the actual session owner and checks the old confirmation or failed draft clears. At 320×844 with 200% text, touch discards, the picker regains focus, theme changes independently, and the link opens Town with the saved Automatic setting. At 1280×800 dark, keyboard also toggles sound and discards. | PASS |
| FIXUP-19-VIEW | Matched 390×844 and 1280×800 captures in light and dark. The 320×844 enlarged-text layout fits horizontally. Picker, sound label, Apply, Discard and Town link retain 44 px targets. Appearance axe scans found no serious or critical violations. | PASS |

The production bundle from audited main `bb3008249f2f97d88ce89a32a1715fda4c00ab46` put the Automatic radio at y701 and Save season at y1357 in both 390×844 themes. At 1280×800 the same controls began at y612 and y1182. In the final 390×844 light capture the picker starts around y325 and Apply around y449. The test verifies the enabled action is still fully visible after a change. Captures, focused reporter attachments, and exact command logs are retained in `/tmp/fixup-19-captures`. Tests use Chromium 156, worker-local `town` seed, the fixed October 29, 2026 server clock and Los Angeles browser time. Client dates are fixed explicitly for the month boundary and day/night cases. The separate owner art review remains with the roadmap.

## Deletion and compatibility

| Candidate | Disposition and current owner | Proof |
| --- | --- | --- |
| Six full-width season radios and their repeated help linkage | One labeled native picker renders all six existing choices from the Appearance component. The opt-in disclosure owns the complete Automatic month mapping, date meaning, and sound gesture rule. | Keyboard End selection, touch sound, reload, and retained dates and Town XP. |
| Save season and its bespoke action styles | The shared button renders Apply appearance and Discard preview. Appearance restores the picker on Discard and focuses confirmation or the existing storage error. | Real device write, blocked storage, retry, and correct focus. |
| Separate leading color theme panel | Color theme follows the Town appearance panel and writes through its independent theme service. See on Town opens the current preview. The Settings task return goes back to its source task. | Theme switch and native Back journeys in Web, Travel, Finance and the shared suite. |

This presentation replacement adds 126 physical production lines and removes 90 from the complete HTML, CSS, and component diff against `64582375`. Tests add 146 and delete 46. Guidance changes one line. The additional layout rules support wrapping controls, the short preview block, and the disclosure at narrow and enlarged widths. The scene preference service owns device storage, draft state, and errors for Appearance and Game. Appearance still exposes one picker and one sound toggle, with one Apply and one Discard. A scoped effect clears the local nonpersistent confirmation on owner change. A new season choice updates the existing model and option list. Existing Town and Game consumers continue using the same preference service.

## Verification

All final verification runs use product `e80f73d8`. The isolated worktree links the repository’s Node dependencies and Python venv. Make's Python commands use the venv on PATH. Karma uses Chromium 157 and Playwright Chromium 156.

| Command | Result |
| --- | --- |
| `python3 planning/implementation/plan.py launch FIXUP-19` | PASS. Docs and Web verification profiles. |
| `make test-fast` | PASS. Planning, doc and shared-boundary checks, 135 Python tests, and 21 Node tests. |
| `make lint-web` | PASS. Existing lint baselines and engine purity check. |
| `make typecheck-web` | PASS. Seven TypeScript projects. |
| `npm run test:web -- --watch=false --browsers=ChromeHeadlessCI` | PASS. 810 tests. Coverage 78.09% statements, 66.36% branches, 80.69% functions, and 83.64% lines. |
| `make build-frontends` | PASS. Release `70cc822e341659b79813b0b036d8fd04ebdae778ad6e2665e1e7004f150bd1f3`. Initial bundle advisory of 737.14 kB against the 650 kB threshold. |
| Audited Appearance capture via the Town Playwright fixture, `--workers=1` | PASS. Four baseline captures on `bb300824`. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts town-scene --workers=1` | PASS. Six focused tests and five initial Appearance captures. |
| `npx playwright test --config apps/web/e2e/playwright.config.ts --workers=3` | PASS. 362 tests. |
| `npx playwright test --project=suite --workers=1` | PASS. 88 tests. |
| `make -o build-frontends e2e` | PASS. 308 Finance tests and five existing skips on the completed production build. |
| `npx playwright test --workers=2` in `apps/travel/e2e` | PASS. 232 Travel tests on the standalone full retry. |

The first focused run caught a CSP-blocked inline test style. The zoom scenario now uses the same CSSOM method as the existing Finance browser suite. The final six-test run passed with CSP active. The first concurrent Travel run passed 231 tests and failed the last desktop Terminal link activation at `terminal-hall.spec.js:247` after the theme and trip-day assertions passed. The same keyboard navigation assertion passed three isolated repeats.

## Handoff

- The implementation PR closes leaf #607. See its timeline for merge and closure.
- Roadmap #134 receives links to the PR and this evidence after verified merge and closure.
- The integration owner reconciles the shared queue and completion registry.
