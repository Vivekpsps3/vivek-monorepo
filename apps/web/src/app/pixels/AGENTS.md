# Pixels

[Data service](pixels-data.service.ts) owns source loading;
[pure score engine](../../../../../packages/ui/pixels/pixels-score.ts) owns scoring.
[Year model](pixels-model.ts) and [life model](life-model.ts) own their projections.
Reuse them instead of copying those calculations.

`GET /api/pixels/day` projects occurrence ids, civil dates, and coverage for the
selected day, plus active concept annotations. Day links concepts to the canonical
Library study. Year corrections use the same API and retract an archived, deleted
or moved annotation.
Channel counts stay on `GET /api/pixels`, which is all the score engine reads.

`/pixels/day` names a civil day. Year and Life stay numerical and carry the
originating year or Life span. Town visits preserve that date context and the
current layout. [Atlas labels](atlas.ts) describe Sunday, ISO and Life spans;
text previews never request thumbnails. The day page lists dated notes and opens Immich or Obsidian. Neither scores, and opening creates nothing. Concepts and review stay separate. Day joins Town's dated keepsakes by
trip identity. Completion and Town credit dates stay distinct from scored facts.
Keep each source's state independent, including unavailable Finance joins.

Keep calendar-day, Sunday-week and life-span meanings distinct. Preserve leap days,
partial spans and the existing birthday/privacy contract. Do not expose private
Finance amounts/names through server activity counts.

Bound a user action across all source windows and joins, cancel actual work where
supported, and prevent stale owner/route results from publication. Keep independent
source failures and locked/expired/absent states distinguishable. A grid/timeline
change must preserve its equivalent table, keyboard access, focus and details.
Year’s picker, calendar and table share one URL day selection.
Life’s poster and table share decade selection. Day links restore owner-bound focus.

The Karma entry under `packages/ui/src` loads the scoring suite. Preserve its
discovery when moving tests.
Run root web/shared gates and affected Pixels browser journeys. Use held-response
and request-count assertions for loading changes, and pure score/date vectors for math.
