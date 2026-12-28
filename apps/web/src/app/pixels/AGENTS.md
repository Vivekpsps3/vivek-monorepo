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
originating year or Life span. Legacy World dates redirect here with a validated
return. [Atlas labels](atlas.ts) describe Sunday, ISO and Life spans;
text previews never request thumbnails. The day page lists dated notes and opens Immich or Obsidian. Neither scores, and opening creates nothing. Concepts and review stay separate. Day joins Town's dated keepsakes by
trip identity.
Keep each source's state independent, including unavailable Finance joins.
The Photos tab browses the owner’s Immich timeline across all dates, by year,
or by capture month. It reuses the day grid and fetches one page at a time.

Keep civil days, Sunday weeks and Life spans distinct. Preserve leap days,
partial spans and birthday privacy. Server activity counts omit Finance amounts/names.

Bound source windows and joins. Cancel pending work where supported and discard
stale results. Keep failures, locked, expired and absent states distinct.
Preserve equivalent tables, keyboard access, focus and details.
Year’s picker, calendar and table share one URL day selection.
Phone Year shows the year overview, then a seven-column month with the same selected date.
Life’s poster and table share decade selection. Day links restore owner-bound focus.

Preserve scoring Karma discovery under `packages/ui/src`. Run web/shared gates
and affected browser journeys. Test held responses, request counts, and score/date vectors.
