# Settings

The [registry](settings.registry.ts) owns mounted sections. Link existing app-owned
editors and security/export controls rather than copying their forms. Keep the
grouped index at `/settings` and its deep links in the document manifest.
Flight schedules mount the Travel-owned settings editor used by transport.
Account-menu entry carries the allowlisted, owner-bound ReturnContext through
section links. Keep the explicit task return alongside section navigation.
Direct or expired entries return to Hub. Keep connector and scene links distinct.

[Calendar subscriptions](calendar-section.component.ts) manage the identity-owned
`/api/account/calendar-feeds` lifecycle. Raw URLs are one-time disclosures: keep
them out of the permanent feed list, storage, route parameters and logs. Clear
revealed URLs on session clearing, identity change and route destruction; obsolete
requests and scheduled focus must not publish into a new owner. Preserve selection
on a failed operation and use the existing confirmation and button controls.

The Finance vault stores the Immich key and a note directory. Reads omit them
from URLs, logs, and storage. Disconnect, lock, and owner change drop caches
and excerpts. Failure keeps the draft. Excluded and dot paths stay hidden.
A filename is not a confirmed date.

Town season, sound, volume, motion, and decoration are one owner-keyed device
preference in [scene appearance](../platform/scene-appearance.ts). Appearance
keeps season and sound in one device preview until Apply appearance.
Automatic uses March-May, June-August, September-November, and December-February. Game writes mute, volume, motion, and
decoration immediately and does not commit an open season preview. Sound stays
off and does not autoplay. Reduce motion is a static light or color change.
Decoration off hides optional marks; rooms, objects, and Today stay usable.
A failed write keeps the change. Preferences stay on the device.

The server composes saved Travel/Media calendars. Settings must not fetch providers,
copy event data or include Finance/Health. Supported feed URLs require a configured
HTTPS origin. Browser fixtures use synthetic capabilities only.
