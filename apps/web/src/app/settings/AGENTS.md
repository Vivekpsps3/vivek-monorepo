# Settings

The [registry](settings.registry.ts) groups existing editors and security/export
controls under `/settings`. Preserve manifest links. Connections reuses Travel’s
Flight schedules editor. Preferences includes Travel time off.
Carry owner-bound ReturnContext across sections. Keep explicit task returns.
Direct and expired entries return to Hub.
Finance `task` links select backup, restore or passphrase across unlock.
Navigation never submits forms. Clear drafts when tasks change.

[API keys](keys-section.component.ts) live at `/settings/keys`. Mint, rotate, and
Finance enable need the vault passphrase. The raw key is a one-time disclosure.
Lists show prefix and last4 only. Clear revealed keys on session clearing,
identity change, and route destruction.

[Calendar subscriptions](calendar-section.component.ts) manage the identity-owned
`/api/account/calendar-feeds` lifecycle. Raw URLs are one-time disclosures: keep
them out of the permanent feed list, storage, route parameters and logs. Clear
revealed URLs on session clearing, identity change and route destruction; obsolete
requests and scheduled focus must not publish into a new owner. Preserve selection
on a failed operation and use the existing confirmation and button controls.

The Finance vault stores the Immich key and a note directory. Reads omit them
from URLs, logs, and storage. Disconnect, lock, and owner change drop caches
and excerpts. Failure keeps the draft.

Town appearance is one owner-keyed device preference in
[scene appearance](../platform/scene-appearance.ts). Sound stays off.

The server composes saved Travel/Media calendars. Settings must not fetch providers,
copy event data or include Finance/Health. Supported feed URLs require a configured
HTTPS origin. Fixtures stay synthetic.
