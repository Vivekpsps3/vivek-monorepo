# World

The [Library study](ui/library-study.component.ts) at `/town/library/study` owns concepts.
The [concept sheet](ui/concept-sheet.component.ts) keeps names, notes, sources, understood
dates, and archive state on `/api/world/concepts`. The notebook desk opens an existing
note through platform. Source text is copied as text and is never fetched.

`/town/world` is a [platform redirect](../platform/legacy-world.guard.ts). A day, week,
or visit bookmark opens that Pixels day with Town return context. A life visit keeps
`from=life` and its span. A bare World URL opens Town. The route does not mount a renderer.

Town keepsakes still call `biomeFor` and the artifact map in
[normalize](engine/normalize.ts). Golden input keys for `normalizeWeek` stay with the
engine. Chunk generation, the camera, and the standalone World page are gone.

Route leave, session change, and lock still dispose the study's requests. A losing
response must not publish. Dated learning on a Pixels day links back to the same concept id.
