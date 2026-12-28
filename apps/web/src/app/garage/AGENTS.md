# Garage

[Store](garage-store.service.ts) owns `garage_books` through Finance
`openVaultRecords`. One v2 book per vehicle, `gar_` ids, no indexes.
Keep plaintext and drafts in memory. Clear them on lock, sign-out, owner
change, route leave and disposal.

The private route is `/garage`. Page titles stay `Garage`. URLs may carry
only an opaque vehicle id and the implemented `overview`, `schedule` or
`history` tab.
Names, VINs, plates, notes and prices stay out of navigation.

Confirm empty only after a successful read. Locked, absent, expired,
unavailable and incomplete stay distinct. Preserve unreadable ciphertext.
Require name, mi/km, currency and zone. VIN is optional. Never invent a
maintenance interval or recommendation.

Store each reading’s original value and unit plus canonical millimetres.
Compare integers, reject decreases, and keep unknown meter continuity as a
gap. A unit preference change leaves measurements unchanged.

Keep reminder intervals unset until the owner enters them. Project date and
distance from the book; never invent a baseline or forecast a date from
mileage. A visit advances only selected reminders. Undo restores the prior
book against the confirmed revision.

Saves use a stable mutation id and expected revision. Refetch before retrying
an unknown outcome.
Reject books over 384 KiB and a 13th book. Hub must not import Garage
internals.

Run web Karma and the Garage vault tests. No Three.js in this owner.
