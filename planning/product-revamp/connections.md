# Connections, dates and authoritative records

Connection contract supporting the [selected design](design.md) and
[application journeys](applications.md). The small connector-survey issues establish
installed versions and real hosting/reachability before their dependent adapters.
Source ownership and read-only intent are selected; actual owner credentials and
vault access are never assumed by this planning delivery.

## Ownership model

| Fact | Authority | Other experiences may do |
| --- | --- | --- |
| Balances, holdings, transactions, budgets and calculations | Finance's existing encrypted store/services | Render through approved browser APIs; use the same mutations; clear on lock |
| Trip itinerary, destinations, PTO and Travel cost lines | Travel's existing server/services | Open the actual trip/day; derive souvenirs; show a separately labeled spend projection |
| Media catalog identity and personal saves/progress/notes | Media's catalog and owner-scoped entries | Group and display the same canonical entry; update through Media |
| Measurements and existing PR history | Existing encrypted Health store | Show full private values only after unlock; publish only approved stages/counts to exterior Town |
| Habit checks and existing Town progression | Town server/clock | Render committed responses and derived stages; do not replay rewards from component mounts |
| Photo files, original metadata and album membership | Immich | Read selected metadata/thumbnails and keep stable source references; open originals |
| Personal notes, backlinks, people/place knowledge | Obsidian vault | Read an owner-selected projection and open the exact note; do not establish a competing note editor |
| Existing World concepts | Existing concepts storage until a selected migration | Present elsewhere, export or link deliberately; preserve name/note/source/understood date and IDs |
| Decorative layout and fictional play state | A separately specified app-owned cosmetic/game record | Store positions/choices and game-only outcomes; link facts by identity rather than copying their meaning |

Single source of truth means each fact has an explicit owner, not that every field
must be forced into one giant model. A cached projection is replaceable and has
source identity, freshness, eligibility and invalidation. Server-owned summaries
must not absorb decrypted Finance or Health values.

## Linking contract

Use stable source references, conceptually `{source, kind, id}` plus optional
occurrence/date and a resolvable destination. This is a proposed link shape, not
authorization for a universal record warehouse or event bus. Keep source-specific
fields and permission decisions in the source owner. Store a relation only when
needed by an actual selected feature.

Examples: an Immich asset displayed in a home frame; an Obsidian note explicitly
attached to a trip; a Finance transaction tagged to a Travel trip; a Media item
selected for a shelf. References survive a title rename. Missing/deleted/locked
sources get clear local states. Removing a frame or link never deletes the source.
Removing the source must not leave a false finished-trip/book display behind.

Editing through a room and the direct application changes the same record. Define
refresh/invalidation between mounted views and across tabs without inventing a
second store. Keep optimistic revisions, correction conflicts, Undo and owner
checks on the authoritative write path.

## Immich discovery and proposed flow

Observed facts below are from this host on 2026-12-03. The contract is not a live
API result. No key was read or created. Database credentials in the host env were
not used. Nothing in this repo configures Immich.

### Observed deployment

A compose project named `immich` lives outside this repo. The server image tag is
`ghcr.io/immich-app/immich-server:release`. The image present locally is v3.3.5,
OCI revision `8303cb117e197c700332b33b61b45314c9cc5bb4`, created 2026-10-21,
digest `sha256:485d546a2e31d6a8b4db8423fcba5c109de8c218d93410af115fd1ccfc4352a6`.
`IMMICH_VERSION` is the floating tag `release`, so a later pull is not this
survey. `immich_server` is stopped: exit 255 at 2026-10-31T15:59:38Z, error
`mkdir /mnt/2tb_hdd: file exists` while mounting `/mnt/2tb_hdd/data`. Port 2283
was not listening. `GET http://127.0.0.1:2283/api/server/ping` and
`/api/server/version` failed to connect. Postgres, Redis, and machine-learning
containers were up and were not queried. The env file sets no API key and leaves
`TZ` commented. No phone path was tested.

**External prerequisite (PHOTO-01-A2).** The owner brings the server back and
creates a read-only API key with the permissions in the contract. Next actor: the
owner. PHOTO-02 must not start the container or invent a key. A successful public
version response is still not production activation.

### Connector contract

The initial survey used [v3.3.5](https://github.com/immich-app/immich/tree/v3.3.5).
On 2026-12-07 the running server reported 3.4.2 and answered from the site
container. A disposable instance of the same Immich image accepted a scoped
key, returned a selected-day synthetic asset and thumbnail, and served the
asset's web route. The adapter supports 3.3.x and 3.4.x. Repeat the compatibility
check before enabling another minor version. The ping and version endpoints are
public. Each owner still saves their own scoped key through Settings.

**Permissions.** The key is not `all`. Minimum is `asset.read`, `asset.view`, and
`user.read`. `asset.read` is the timeline route permission. `asset.view` is
`GET /api/assets/{id}/thumbnail`. `user.read` exists only so `GET /api/users/me`
can return the key owner's id. That same permission also allows `GET /api/users`;
the adapter must not call it. Omit download, upload, update, delete, archive,
partner, pin, session, and admin permissions. `asset.read` can reach more routes
than this contract uses. The adapter's filters are the subset, not the key alone.

**Eligible subset.** One owner, all of that owner's timeline, not a chosen album.
`GET /api/timeline/bucket` with `userId` set to that id, `visibility=timeline`,
`isTrashed=false`, `withStacked=true`, `orderBy` omitted or `takenAt`, and
`withPartners` omitted. Omitting `userId` does not filter `ownerId`. Omitting
`visibility` uses `withDefaultVisibility`, which is archive plus timeline.
`withStacked=true` keeps unstacked assets and stack primaries only. Do not send
`withCoordinates`. Do not call `POST /api/search/metadata` for the day: its
`takenAt` field is `fileCreatedAt` (UTC), and the v3.2 scope adds partner ids
unless the filter is album-confined.

The timeline bucket is a month (`date_trunc('month', localDateTime)`), not a day.
Request `YYYY-MM-01T00:00:00.000Z`. A 10-character `YYYY-MM-DD` key is the wrong
shape. The `Z` marks the bucket key; it is not a claim that captures happened at
UTC midnight. This route returns the whole month in one body and has no cursor.
That is not permission to thumbnail every asset in the month.

**Visibility.** Synthetic rows, not returned by a server. `hidden` on v3.3.5 is
the Live/Motion video part, not a separate privacy folder.

| Fixture | State | Disposition |
| --- | --- | --- |
| hidden-motion-1 | `visibility=hidden`, owner, not trashed | Exclude. The timeline still is the card. Never request `visibility=hidden`. |
| archive-1 | `visibility=archive`, owner, not trashed | Exclude until the owner opts in. Opt-in is a second request with `visibility=archive` and `withPartners` omitted. This version rejects that pair. |
| partner-1 | `visibility=timeline`, other owner, not trashed | Exclude until the owner opts in. Opt-in adds `withPartners=true` and still sets `visibility=timeline` and `isTrashed=false`. Label `ownerId` that is not the key owner as partner. Keep that asset's own civil date. |
| locked-1 | `visibility=locked` | Always exclude. Do not send `visibility=locked` and do not open a PIN session. |
| trash-1 | timeline, trashed | Always exclude. `isTrashed=false` on every request. |
| timeline-1 | timeline, key owner, not trashed, offset placing 2024-03-10 00:30 | Include on 2024-03-10 only. |
| missing-date-1 | timeline, key owner, `localOffsetHours` absent | `missing-capture-date`. Not on any day. Not the same as a successful empty day or an unreachable server. |

**Civil date.** For each bucket row, add `localOffsetHours` to `fileCreatedAt`
and read the UTC calendar date of that sum. The timeline defines the offset as
`localDateTime` interpreted as UTC minus `fileCreatedAt`. Do not parse either
timestamp with the browser zone. Do not use upload `createdAt`, file modification,
the server zone, or the viewer zone. The host env does not set `TZ`.
The timeline serializes UTC `fileCreatedAt` without a zone suffix on 3.4.2.
Read that timestamp in UTC before applying the capture offset.

`fileCreatedAt` `2024-03-10T08:30:00.000Z` and `localOffsetHours` `-8` is
2024-03-10 even in a browser set to `Asia/Kolkata`. Offset `0` stays on the
resulting date; it is not a missing zone. A 02:30 local time on a DST gap or
overlap keeps the stored offset. The connector does not pick another one. Two
captures whose dates are 2024-03-10 and 2024-03-11 stay on those dates when a
trip crosses the date line. Trip dates are a different field. Inside one day,
order by `fileCreatedAt`, then the original file name, as the bucket already does.

The bucket row has no `dateTimeOriginal`. A present offset is the day, including
when Immich filled it from file time. A later detail read may label the clock as
file time instead of camera time. That label must not move the day. An absent
`localOffsetHours` is `missing-capture-date`. Assets with no exif row never enter
this bucket; do not scan the library for them.

**Transport.** The browser does not store the key and does not call Immich. The
server adapter calls only the configured base URL. Thumbnails use header
`x-api-key` and `size=thumbnail` with `edited=false`. Never put the key in a query
(`apiKey` is accepted by Immich), a URL, a log, or browser storage. Do not request
`size=original` or the original-file route. Open-in-Immich is navigation to the
Immich UI without the key. Loopback port 2283 is not assumed to work from a phone.
Disconnect, lock, and owner change drop cached thumbnails. Those controls are
PHOTO-02.

PHOTO-02 stores the key in the existing Finance vault and checks the version
before any asset read. That storage is vault ciphertext, and the version check
in this tree is synthetic: the live Immich server was not reached. PHOTO-03
reads one selected civil day from this filter. The month bucket is not stored.
The day is paged by stable asset id. Thumbnails use `size=thumbnail` and
`edited=false` for ids on the requested page only. Unreachable, zero photos, a
missing capture zone, a failed thumbnail, and excluded locked or trash assets
stay different states. The live Immich API was not called. The Pixels day shows
this same strip and opens an asset in the Immich UI without the key. A photo
count does not change an activity score.
Unavailable is not zero photos. A revoked key stops further reads. The fixture
above is synthetic.

## Obsidian discovery and proposed flow

Observed facts below are from this host and this repo on 2026-12-03. The date
convention and the exact-open rules are a contract. They were not read from a
live vault. No note body was opened. No sync account, plugin, or hosted note
service was created.

### Observed access

This host has no Obsidian install. On 2026-12-03 no vault the hosted app could
read was known. The owner named a directory on 2026-12-04; see Owner selection.

- No `obsidian` binary on `PATH`, and no apt, snap, or Flatpak package.
- No Obsidian process. No `~/.config/obsidian` registry.
- No `.obsidian` directory under the home directory, `/mnt`, `/opt`, or `/srv`.
  The only `obsidian.json` paths were game data, not a vault list, and were not
  read as notes. One unreadable database directory under Deployments was
  skipped. It is not a vault.
- No environment variable and no `.env.example` key names a vault, a sync
  endpoint, or a note token.
- Docker has no Obsidian, Sync, or note-bridge container. Nothing listened on
  ports 27123 or 27124. Checking those ports does not mean a local REST plugin
  is installed.
- Syncthing is not configured. Official Obsidian Sync and Publish were not
  configured. Sync help describes device sync, not a read API this app called.
- A phone-only vault would not appear here. None was assumed.

The bullets above are the 2026-12-03 install survey. On 2026-12-04 the owner
named `/home/vivek/Deployments/obsidian-vault`. That directory contains
`.obsidian/app.json`. It is still not an Obsidian installation: there is no
`obsidian` binary or process. The config file stays excluded.

The repo's only Obsidian behavior before NOTE-02 is the weekly review's optional link in
`apps/web/src/app/town/health/review.ts`. The owner can type an `http`,
`https`, or `obsidian:` URI. The encrypted review stores that string. It does
not list, read, or create notes. This survey leaves that field alone.

**External prerequisite (NOTE-01-A1).** On 2026-12-03 a local-only vault was
not readable by the hosted app. `obsidian://` and an absolute `path=` URI are
device navigation. They do not return note text to a remote server. No HTTPS
bridge, plugin, or browser import was found. None of those is selected.
Obsidian itself is still not installed.

**Owner selection (2026-12-04).** The owner named this local directory and
selected it as the vault root:

`/home/vivek/Deployments/obsidian-vault`

It is a filesystem read-only export, not an Obsidian install, not an HTTPS
plugin, and not a browser import. NOTE-02 reads that directory. It does not
invent a port, a key, or a plugin, and it does not write the directory.
Dot-segment paths and the `Excluded` folder stay out of excerpts. Notes
outside that directory are not read. The published `YYYY-MM-DD` Daily Notes
default was not read from an Obsidian config. Obsidian is not installed, so
this is not an observed Daily Notes setting. For this directory only, the
owner said a file under `Daily Notes/` named `YYYY-MM-DD.md` and an explicit
`date:` property of `YYYY-MM-DD` are memory dates. A filename elsewhere that
looks like a date stays undated. Modification time is not a date. NOTE-03
applies a daily folder only when the connection sends one. Disconnect, lock, and owner
change drop cached excerpts and do not change the files. The directory path
is stored as Finance vault ciphertext, the same way the photo connection
stores its key. The path is configuration, not a note body.

### Contract (not observed on a live vault)

Public help, read 2026-12-03, not executed against a vault:
[Obsidian URI](https://obsidian.md/help/uri),
[Daily notes](https://obsidian.md/help/Plugins/Daily%2Bnotes),
[Properties](https://obsidian.md/help/properties),
[Settings](https://obsidian.md/help/settings),
[Sync settings](https://obsidian.md/help/sync/settings).

Obsidian stays the editor. This app does not write notes. Do not call
`obsidian://new` or `obsidian://daily`. `daily` creates or opens today's note
and can append. `new` creates or adds. Community write URIs are out of scope.

**Date convention.** Civil-date memberships add. They do not override each
other. Creation time, modification time, and `file.ctime` / `file.mtime` are
never the date a memory happened. No Daily Notes folder or format was stored
in a vault. The published unset default (format `YYYY-MM-DD`, new-file
location the vault root, file `YYYY-MM-DD.md`) is only the synthetic
configuration for the rows below. It is not this owner's setting. A filename
that merely looks like a date stays `undated` until the owner confirms that
format and folder. NOTE-03 must not ship the default as if it had been read.
The owner folder above is that confirmation for one directory, not the
published vault-root default.

A property value counts only when it is a date `YYYY-MM-DD` or a date-time
`YYYY-MM-DDTHH:mm:ss`, which is how Obsidian stores those property types. The
help's keys `date` and `time` are examples, not required names. The civil date
of a date-time is its date part. Do not shift it by a browser or server zone.
No zone was observed. Prose, tags, and wiki-links are not dates. One note may
belong to several dates. A list of those values is several memberships, not a
range.

**Exact open.** The only open form is
`obsidian://open?vault=<name-or-id>&file=<vault-relative-path>`.
Percent-encode reserved characters. A trailing `.md` may be omitted. Do not
send `path=`. That parameter overrides `vault` and `file`, searches a local
disk, and is not a hosted read. Documented `open` assumes the file exists, and
this survey did not test a missing file. Do not emit `open` for `missing-note`.
The URI returns no body. `x-success` requires Allow URI callbacks and is not a
content channel. Pixels return context stays in this app. The day page emits
this URI only for a note the day query already returned, and the day stays on
this page. The weekly review link remains a typed URI, not this opener.

**Private and excluded notes (NOTE-01-A2).** On 2026-12-03 no folder and no
frontmatter key were selected, so the owner-selected set was empty. A note
outside the selected set is `private-unselected` and is not excerpted. On
2026-12-04 the owner selected the vault root named above. Paths outside that
directory stay unread. Excluded files (Settings, Files and links),
Sync excluded folders, and any path segment that starts with `.` (including
`.obsidian`) are `excluded`. Do not excerpt them and do not offer them in the
app open list. `publish: false` is an Obsidian Publish flag. It was not
observed, and it is not this app's exclusion key. No boolean frontmatter key
is inferred. A key such as `exclude` neither excludes nor includes by itself.

The rows are synthetic. They were not loaded from a vault.

| Fixture | State | Disposition |
| --- | --- | --- |
| daily-filename-1 | `2024-03-10.md` at the vault root, no date property | `daily-filename` on 2024-03-10 only |
| frontmatter-date-1 | `notes/trip.md`, one date property `2024-03-10`, not a daily path | `frontmatter` on 2024-03-10 only |
| two-dates-1 | daily path for 2024-03-10 and a date property `2024-03-11` | both dates, two sources |
| datetime-1 | date-time property `2024-03-10T23:30:00` | civil date 2024-03-10; no zone shift |
| missing-note-1 | no file and no date property for 2024-03-12 | `missing-note`; do not create a note |
| undated-1 | `notes/loose.md`, no date value, modification time 2024-03-10 | `undated`; not on 2024-03-10 |
| excluded-files-1 | path matches Excluded files | `excluded`; no excerpt and no app open |
| sync-excluded-1 | folder listed under Sync excluded folders | `excluded`; no excerpt |
| dot-config-1 | `.obsidian` or any dot-segment path | `excluded`; config is not a note |
| unselected-1 | outside the owner-selected folders; none are selected | `private-unselected`; no excerpt |
| unavailable-1 | no authorized read path, as on this host | `unavailable`; not an empty day and not `missing-note` |

`missing-note`, `undated`, `excluded`, `private-unselected`, and `unavailable`
stay different. Disconnect, lock, and owner change drop cached excerpts. They
do not delete vault files. Those controls are NOTE-02. NOTE-02 also must not
render an excluded or unselected note, and it must not write the original.

### Proposed flow (not selected)

The shapes below were already proposed. The 2026-12-03 survey did not choose
one. The 2026-12-04 owner selection is the local directory above. It is not a
choice of these shapes as the product architecture. Obsidian itself is still
not installed.

| Shape | Enables | Tradeoff to settle |
| --- | --- | --- |
| Link only | Open the exact existing note from a date/record | No in-app text or graph read; a remote server cannot see that the file is missing |
| Owner-selected read bridge or export | Dated excerpts, titles, tags, and explicit relation references | Needs an authorized way to expose selected vault data, plus sync, conflict, and privacy rules |
| Always-available sync/adapter | Rich dated views across devices | More operational and credential surface; choose only if it matches a real host |

Once a vault and a read path exist, the first content scope is still daily-note
titles and excerpts plus explicitly dated notes. The contract above is the date
precedence. Do not invent people or place links from names in prose.

Keep Markdown links. Sanitize excerpts. Handle embeds, attachments,
wiki-links, renamed or deleted notes, and `unavailable` without writing back.
A URI is navigation, not two-way sync. What still needs a live vault: a
configured note on its civil date, an explainable rename or missing note, an
exact open on a device that has the vault, excluded notes staying out, and a
disconnected phone state when the only copy is local. Fixtures above are
synthetic. A real vault needs separate evidence.

## Flight lookup and travel capture

TUX-01 keeps FlightAware AeroAPI v4 and selects the contract on
[Travel flight lookup](../../docs/TRAVEL.md). The app can configure an API key
for `https://aeroapi.flightaware.com/aeroapi`. It cannot select a sunset v2/v3
key, a tier, or another host. There is no scraper and no second provider.

A departure months ahead, while the schedules end stays within one calendar
year, uses `GET /schedules/{date_start}/{date_end}` with the airline and flight
number. A later exclusive end is unsupported. Near departure uses
`GET /flights/{ident}` from 10 days ago through the formable two-day window.
The UTC day exactly two days ahead uses schedules. Dates before 2011-01-01 are
unsupported. Older dates on or after that day use `GET /history/flights/{ident}`
when the account includes historical data. Personal tier excludes historical
flights. A missing key is external configuration. This discovery records no
production integration result.

Schedules can return a published timetable without `fa_flight_id`, airport
time zones, or estimated and actual times. The adapter leaves those null. One
lookup is one page (`max_pages=1`) inside the existing 20-second timeout, with
no response cache. Published fees and tier limits are in the TUX-02 contract.
Manual entry remains available. Official sources:
[AeroAPI capabilities](https://www.flightaware.com/commercial/aeroapi/),
[OpenAPI 4.17.1](https://www.flightaware.com/commercial/aeroapi/resources/aeroapi-openapi.yml),
[future schedule identifiers](https://support.flightaware.com/hc/en-us/articles/33161341318935-Why-Is-A-Frequently-Used-Endpoint-Returning-A-Null-Value).

The end-to-end request has one declared budget; release database transaction
ownership before I/O. A retry must preserve chosen candidates and manual overrides.
No match, unsupported date range, missing key, rejected key, historical
entitlement, throttle, timeout and suite-session failure have distinct remedies. Preview shows provenance and fetch
time. User approval of inferred fields precedes saving a leg/trip.

Flight identity and occurrence matter: future schedules may not have the same
provider flight ID as operational data. Design matching for an airline/flight/date/
route occurrence and codeshares, without deduplicating unrelated legs by number
alone. Scheduled times can change; preserve user overrides and explain updates.

## Dates and cross-source memories

- Photo capture uses the Immich civil-date contract above. Trip local dates,
  episode air dates, Media completion, habit day, note date and logged/modified
  timestamp remain separate fields.
- Show the capture clock from `fileCreatedAt` plus `localOffsetHours` when the
  offset is present. Midnight, DST, date-line travel and a missing offset are
  the examples in that contract. Do not regroup photos onto a trip date.
- Exact-date links carry a validated date and enough return context. Unlock and
  settings return to the chosen trip/day/category without losing the draft.
- A past-day view only displays available historical facts. Current holdings or
  body measurements cannot be reconstructed for an arbitrary day from today's state.
- Scores and rewards retain their existing semantics until explicitly amended;
  importing a photo/note does not award habit credit or mark a trip completed.

## Later map of places and people

Keep this as owner-described distant discovery. Obsidian properties/links and
Immich locations might provide optional references, but residence, relationship,
time span and a photo location represent different facts. Future design must choose
which facts the owner records, how they map, how uncertainty is shown and whether
the map lives in Travel, Pixels or Town. No people database or location-history
collector is selected in this planning exercise.
