# Public site

This app owns public pages. Web composes the private workspace. Keep public
rendering independent of private tracking data and account state.
Use the existing [public API](src/public-api.ts) when composing routes.

Reuse shared UI/tokens and existing page structure. Prefer removing an obsolete
style override to adding a stronger one. Keep keyboard/focus, responsive layout and
light/dark behavior intact.

Use [FRONTEND](../../docs/FRONTEND.md) for affected conventions and root instructions
for Site Karma plus browser journeys that open the changed page. Changing shared
styles also requires the affected consumers' gates.
