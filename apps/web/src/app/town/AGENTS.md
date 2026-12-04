# Town and private Health

The [Town server](../../../../server/town/) owns habits, XP, rewards, and day
rules. Use its [clock](../../../../server/town/clock.py). Treasury stages use
Finance budget-kept weeks. The door always opens the guarded Finance Accounts
hall, where the Town return restores Civic and its Treasury control.

The [Health store](health/health-store.service.ts) uses the browser vault.
Check owner and generation before publishing plaintext. Keep owner-scoped
drafts on save failure and clear private state on lock or invalidation. Town
receives only approved [Health stages](health/index.ts) and counts.

Clinic owns private measurements, labs, and checkups. Preserve expected
revisions, logged dates, corrupt rows, and exact-phrase deletion. Units change
presentation and preserve stored values. Gym sessions, exercises, and routines
use `health_workouts` with kilograms, metres, and seconds. Archived exercises
keep past sets. Gym Upstairs derives progress once from sets and supported
`health_prs` records. Dispose the local rest timer on leave or lock. Weekly
review has one editor at `/town/review`.

Use the y-down [frame](library-room.scene.ts) for paint and pick bounds. Home
projects one layout and checks revision and entitlement before writes. Preserve
unsupported records. Clear check-in marks on Undo, owner, or day change where
the lot no longer applies. Chairs, models, and other samples create no records.
Decorative frame references live in `frame_bindings`. Dated Home and Terminal
galleries read the same photo and note projections. The public layout keeps
only the opaque frame id. Lock or disconnection clears titles, excerpts, and
thumbnails without deleting the layout or source.

Town game state owns chapters, residents, discoveries, the Hall journal, and
play receipts. Welcome grants 2 Stamps once. A finished chapter grants 10 and a
keepsake once. The first daily win of each minigame grants 5. Discoveries and
repeat plays grant no Stamps. Keep the board and return destination when Arcade
or Music opens a minigame. [Workshop](workshop.component.ts) confirms fixed prices
and refunds unused furniture.
