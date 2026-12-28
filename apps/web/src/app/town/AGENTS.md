# Town and private Health

The [Town server](../../../../server/town/) owns habits, XP, rewards, and day
rules. Treasury stages use Finance budget-kept weeks. The door opens the
guarded Finance Accounts hall, and the Town return restores Civic.

The [Health store](health/health-store.service.ts) uses the browser vault.
Check owner and generation before publishing plaintext. Keep owner-scoped
drafts on save failure and clear private state on lock or invalidation. Town
receives only approved [Health stages](health/index.ts) and counts.

Clinic owns private measurements, labs, and checkups. Preserve expected
revisions, logged dates, corrupt rows, and exact-phrase deletion. Units change
presentation and preserve stored values. Phone stations stay tappable.
Gym sessions, exercises, and routines use `health_workouts` with kilograms,
metres, and seconds. Archived exercises keep past sets. Gym Upstairs derives
progress once from sets and supported `health_prs` records. Dispose the rest
timer on leave or lock. Weekly review has one editor at `/town/review`.

Use the y-down [frame](library-room.scene.ts) for paint and pick bounds.
Painted misses stay put. Phone overview stays 64px; framed districts grow
for captions. Town shares the Hub shoreline. Home projects one layout and
checks revision and entitlement before writes. Preserve unsupported records.
Clear check-in marks on Undo, owner, or day change. Chairs, models, and
samples create no records.
Decorative frame references live in `frame_bindings`. Dated Home and Terminal
galleries read the same photo and note projections. The public layout keeps
the opaque frame id. Lock or disconnection clears titles, excerpts, and
thumbnails and keeps the layout and source.

Town game state owns chapters, residents, discoveries, the Hall journal, and
play receipts. Welcome grants 2 Stamps once. A finished chapter grants 10 and a
keepsake once. The first daily minigame win grants 5. Discoveries and
repeat plays grant no Stamps. Keep the board and return when Arcade or Music
opens a minigame. [Workshop](workshop.component.ts) confirms prices and
refunds unused furniture.
