# Settings

The [registry](settings.registry.ts) mounts sections. Link existing app editors
and security/export controls. Keep the grouped `/settings` index and manifest
deep links. Flight schedules use Travel’s transport editor.
Account and Imports carry owner-bound ReturnContext through sections.
Keep explicit returns alongside navigation. Direct or expired entries return to Hub.
Finance `task` links select backup, restore or passphrase across unlock.
Navigation never submits forms. Clear drafts when tasks change.

[Calendar subscriptions](calendar-section.component.ts) manage the identity-owned
`/api/account/calendar-feeds` lifecycle. Raw URLs are one-time disclosures: keep
them out of the permanent feed list, storage, route parameters and logs. Clear
revealed URLs on session clearing, identity change and route destruction; obsolete
requests and scheduled focus must not publish into a new owner. Preserve selection
on a failed operation and use the existing confirmation and button controls.

The Finance vault stores the Immich key and a note directory. Reads omit them
from URLs, logs, and storage. Disconnect, lock, and owner change drop caches
and excerpts. Failure keeps the draft. Excluded and dot paths stay hidden.
A confirmed daily folder or date property counts, not file time. Missing dates create nothing.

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
HTTPS origin. Fixtures stay synthetic.
