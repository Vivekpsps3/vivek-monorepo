# Shared code

[ui](ui/src/public-api.ts) owns shared Angular controls and interaction contracts;
[browser](browser/src/index.ts) owns browser utilities;
[auth](auth/src/index.ts) exposes auth utilities. Check the existing public entry
before creating another helper or adding a cross-app import.

Share repeated behavior with actual consumers. Keep app validators, financial math,
provider identity and persistence policy with their domain. A new shared abstraction
must replace real copies in the same PR and have a bounded public API and clear
disposal/error ownership. Use a plain function before a configurable framework.

Angular controls own their styles. Menu triggers reuse the button stylesheet;
do not copy component rules into the global kit. Keep global tokens and native
control utilities separate from component presentation.

For UI changes, preserve accessible names, linked errors, keyboard/focus return,
dialog scroll, 44px targets at every size and theme tokens. Keep overlay labels
opaque during motion and use the shared frame-shadow tokens. Resolve cascade
ownership instead of stacking specificity overrides. Migrate consumers and remove their old selectors.
Menus fit the viewport and hide before restoring focus. The next keyboard
command must see the updated expanded state.
Section navigation wraps its real links. Its current-state match prefers a matching
query-backed view over the default path and ignores unrelated query parameters.
ReturnContext validates owner-bound history coordinates for vault and Settings returns.
Vault return URLs carry allowlisted Treasury rooms and the public Town entry marker.
The compact data table owns dense cell spacing and the narrow row layout. Keep
column headers and row identity in semantic table markup; let the table attach
narrow labels. A shared selector change requires inspecting actual consuming apps.

Verify config, lazy, test, and downstream consumers before changing public exports
or discovery entry points. The Pixels scoring import under `ui/src` loads its suite
into Karma.

Use root shared UI/consumer test gates. Read [FRONTEND](../docs/FRONTEND.md) or
[DESIGN_GUIDE](../docs/DESIGN_GUIDE.md) only for affected UI behavior.
