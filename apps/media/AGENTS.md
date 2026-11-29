# Media

- [Journal router](backend/routers/journal.py) calls [record services](backend/services/records.py).
  Shared catalog identity and an owner's personal entry are different entities.
- [Providers](backend/services/providers.py) owns public metadata transport/parsing;
  [metadata](backend/services/metadata.py) owns explicit refresh behavior.
- [Detail](frontend/src/detail.component.ts), [library](frontend/src/library.component.ts),
  and [search](frontend/src/search.component.ts) own the screens, including manual add.

Saved reads stay bounded and database-only: do not contact providers
or repair saved state during a GET. Keep provider I/O outside write transactions.
Preserve source identity, MusicBrainz release-group versus pressing, and owner
isolation for notes, ratings, progress and Undo. Films use recorded watch dates.
Theater links saved Media. Pixels Day links the owned Series entry and exact episode.
Album and song saves group by canonical artist id, without a follow, a copied rating, or a discography import. The Music bar is an artist wall, album racks, and a songbook; loose songs stay outside an unsaved album. The Music bar opens Town’s Harbor Rhythm or an external music link.
Compilations, featured credits, unknown credits, and similar names stay distinct.
A group read is this user's saved rows only.
The Arcade opens Town’s Memory Shelves and Harbor Rhythm. A game box opens Media detail. Unopened means the user has recorded no start. Preserve independent progress updates.

Reuse the shared pacing and client helpers. Do not add a provider plugin
framework or merge transport and cache semantics. TMDB movie and series detail share
one authenticated fetch. Public movie HTML and series
network, lifecycle, and episode fields stay in their adapters. API payloads with
similar fields can represent different privacy/identity contracts; prove
equivalence before combining serializers.

[membership.py](backend/services/membership.py) holds migration SQL imported by applied revisions. Preserve that SQL and its imports.

Use [MEDIA](../../docs/MEDIA.md) for affected behavior and root gates for changed
frontend/backend/screens. Provider tests use offline fixtures; add request-count,
owner, rollback and no-op assertions where behavior changes.
