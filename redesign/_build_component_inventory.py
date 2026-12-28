#!/usr/bin/env python3
"""Build redesign/coverage.json from the live UI source tree. Inventory only."""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path("/home/vivek/Deployments/vivek-monorepo")
OUT = ROOT / "redesign" / "coverage.json"

SKIP_PARTS = {".spec.ts", "e2e", "node_modules", "dist", "redesign", "planning"}

SELECTOR_RE = re.compile(r"selector:\s*['\"]([^'\"]+)['\"]")
CLASS_RE = re.compile(r"export class (\w+)")
TEMPLATE_URL_RE = re.compile(r"templateUrl:\s*['\"]([^'\"]+)['\"]")
STYLE_URL_RE = re.compile(r"styleUrl:\s*['\"]([^'\"]+)['\"]")
STYLE_URLS_RE = re.compile(r"styleUrls:\s*\[([^\]]+)\]")
IMPORT_UI_RE = re.compile(r"Ui\w+Component|Ui\w+Directive")

STATE_PATTERNS = {
    "loading": re.compile(r"loading|skeleton|aria-busy|ui-skeleton|pending", re.I),
    "empty": re.compile(r"empty|nothing here|no .* yet|ui-empty", re.I),
    "error": re.compile(r"error|unavailable|couldn't|could not|retry|role=\"alert\"", re.I),
    "locked": re.compile(r"locked|unlock|vault", re.I),
    "disabled": re.compile(r"disabled|aria-disabled", re.I),
    "expired": re.compile(r"expired|session ended", re.I),
    "stale": re.compile(r"\bstale\b", re.I),
    "setup": re.compile(r"setup|set up", re.I),
}

APP_FOR_PATH = [
    ("packages/ui/", "shared-ui"),
    ("packages/browser/", "shared-browser"),
    ("packages/auth/", "shared-auth"),
    ("apps/site/", "site"),
    ("apps/finance/", "finance"),
    ("apps/travel/", "travel"),
    ("apps/media/", "media"),
    ("apps/web/src/app/town/", "town"),
    ("apps/web/src/app/pixels/", "pixels"),
    ("apps/web/src/app/world/", "world"),
    ("apps/web/src/app/settings/", "settings"),
    ("apps/web/src/app/hub/", "hub"),
    ("apps/web/src/app/search/", "search"),
    ("apps/web/src/app/platform/", "auth"),
    ("apps/web/src/app/account/", "admin"),
    ("apps/web/", "shell"),
    ("apps/server/", "server"),
    ("planning/", "proposed"),
]


def rel(path: Path) -> str:
    return str(path.relative_to(ROOT)).replace("\\", "/")


def app_for(path: str) -> str:
    for prefix, app in APP_FOR_PATH:
        if path.startswith(prefix):
            return app
    return "other"


def is_prod(path: Path) -> bool:
    text = str(path)
    if any(part in text for part in ("/e2e/", "/node_modules/", "/dist/", "/redesign/")):
        return False
    if path.name.endswith(".spec.ts"):
        return False
    return True


def read(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return ""


def sibling_sources(component: Path, source: str) -> list[Path]:
    files = [component]
    parent = component.parent
    stem = component.name.replace(".component.ts", "")
    for extra in (
        parent / f"{stem}.component.html",
        parent / f"{stem}.component.css",
        parent / f"{stem}.css",
    ):
        if extra.exists():
            files.append(extra)
    for match in TEMPLATE_URL_RE.findall(source):
        candidate = (parent / match).resolve()
        if candidate.exists():
            files.append(candidate)
    for match in STYLE_URL_RE.findall(source):
        candidate = (parent / match).resolve()
        if candidate.exists():
            files.append(candidate)
    return files


def detect_states(blob: str) -> list[str]:
    found = [name for name, pattern in STATE_PATTERNS.items() if pattern.search(blob)]
    return found or ["default"]


def detect_mobile(blob: str) -> str:
    if re.search(r"@media\s*\(\s*max-width", blob):
        return "Has max-width media queries; verify stacked layout, 44px targets, and overflow."
    if re.search(r"@media", blob):
        return "Has media queries; confirm phone layout."
    return "No local media query found; inherits shell wrapping or may stay desktop-shaped."


def detect_shared(blob: str) -> list[str]:
    names = sorted(set(IMPORT_UI_RE.findall(blob)))
    extras = []
    for token, label in (
        ("ui-button", "ui-button"),
        ("ui-card", "ui-card"),
        ("ui-dialog", "ui-dialog"),
        ("ui-input", "ui-input"),
        ("ui-select", "ui-select"),
        ("ui-field", "ui-field"),
        ("ui-state", "ui-state"),
        ("ui-empty-state", "ui-empty-state"),
        ("ui-skeleton", "ui-skeleton"),
        ("ui-data-table", "ui-data-table"),
        ("ui-page-header", "ui-page-header"),
        ("ui-section-nav", "ui-section-nav"),
        ("ui-menu", "ui-menu"),
        ("ui-badge", "ui-badge"),
        ("ui-icon", "ui-icon"),
        ("ui-confirm-dialog", "ui-confirm-dialog"),
        ("ui-segmented", "ui-segmented"),
        ('class="btn', "native .btn"),
        ("chart.js", "Chart.js"),
        ("leaflet", "Leaflet"),
        ('type="date"', "native date input"),
        ("<canvas", "canvas"),
        ("<svg", "inline SVG"),
    ):
        if token in blob and label not in extras:
            extras.append(label)
    return names + extras


def implementation_summary(path: Path, source: str, files: list[Path]) -> str:
    bits = []
    if "templateUrl:" in source:
        bits.append("external template")
    elif "template:" in source:
        bits.append("inline template")
    if "styleUrl:" in source or "styleUrls:" in source or "styles:" in source:
        bits.append("component styles")
    if "ChangeDetectionStrategy.OnPush" in source:
        bits.append("OnPush")
    kinds = []
    blob = "\n".join(read(f) for f in files)
    if "Chart" in blob or "chart.js" in blob or "<canvas" in blob:
        kinds.append("Chart.js/canvas host")
    if "leaflet" in blob.lower():
        kinds.append("Leaflet host")
    if "<svg" in blob:
        kinds.append("SVG")
    if 'type="date"' in blob:
        kinds.append("native date fields")
    shared = [x for x in detect_shared(blob) if x.startswith("ui-") or x.startswith("native")]
    if shared:
        bits.append("uses " + ", ".join(shared[:8]))
    if kinds:
        bits.append("; ".join(kinds))
    bits.append(f"{len(files)} source file(s)")
    return "; ".join(bits)


# Hand notes keyed by source path. Missing keys still get an auto record.
NOTES: dict[str, dict] = {}


def note(path: str, **kwargs) -> None:
    NOTES[path] = kwargs


# --- shared UI ---
note("packages/ui/src/ui-button/ui-button.component.ts", name="Button", kind="control", purpose="Shared primary/secondary/ghost/danger button and in-app link button.", consumers=["suite-wide Angular templates"], deficiencies="Native .btn still coexists in shell, Finance, Travel, and Town.", mobile="44px min target; full-width usage is caller-owned.", visual="Teal fill, token radius; tooltip attribute exists.", migration="restyle")
note("packages/ui/src/ui-input/ui-input.component.ts", name="Text input", kind="control", purpose="Labeled text/password/search/date input with hint, invalid, and show-password.", consumers=["auth", "settings", "search", "health", "finance forms"], deficiencies="Many Finance/Travel/Media forms still use unlabeled native inputs.", mobile="Full-width in auth cards.", visual="Shared field chrome.", migration="restyle")
note("packages/ui/src/ui-select/ui-select.component.ts", name="Select", kind="control", purpose="Shared labeled select.", consumers=["forms that import UiSelectComponent"], deficiencies="Native <select> remains in the app switcher and some domain forms.", mobile="Native picker on phones.", visual="Matches ui-input.", migration="restyle")
note("packages/ui/src/ui-field/ui-field.component.ts", name="Field wrapper", kind="control", purpose="Label/error wrapper for projected native controls via uiFieldControl.", consumers=["media", "health", "finance editors"], deficiencies="Not used by every native input.", mobile="Stacks label above control.", visual="Shared.", migration="restyle")
note("packages/ui/src/ui-card/ui-card.component.ts", name="Card", kind="panel", purpose="Shared card panel with optional title and padding.", consumers=["suite-wide"], deficiencies="Domain cards (trip postcards, media cards, treasury plaques) are local.", mobile="Full width in stacks.", visual="Ivory card, 12–16px radius.", migration="restyle")
note("packages/ui/src/ui-dialog/ui-dialog.component.ts", name="Dialog", kind="overlay", purpose="Modal dialog with labelledBy, focus, and scroll lock.", consumers=["search", "quick add", "finance tutorial", "town stamp wallet", "media library"], deficiencies="Some domain dialogs wrap ui-dialog; confirm uses a separate host.", mobile="Phone sheets/dialogs need viewport fit.", visual="Shared frame shadow.", migration="restyle")
note("packages/ui/src/ui-confirm-dialog/ui-confirm-dialog.component.ts", name="Confirm dialog", kind="overlay", purpose="Global confirmation host driven by ConfirmService.", consumers=["apps/web/src/app/app.component.html", "destructive actions suite-wide"], deficiencies="Copy and button order must stay consistent across apps.", mobile="Dialog on small screens.", visual="Shared overlay.", migration="restyle")
note("packages/ui/src/ui-menu/ui-menu.component.ts", name="Menu", kind="overlay", purpose="Shared dropdown menu; one open at a time; items use uiMenuItem.", consumers=["quick add", "row actions"], deficiencies="Account menu and app switcher are custom, not ui-menu.", mobile="Must fit viewport and restore focus.", visual="Reuses button stylesheet.", migration="restyle")
note("packages/ui/src/ui-page-header/ui-page-header.component.ts", name="Page header", kind="layout", purpose="Title, eyebrow, back/return link, and projected actions.", consumers=["finance", "media", "health", "hub"], deficiencies="Town rooms often use app-town-place instead; duplicate titles remain.", mobile="Title wrap.", visual="Shared heading scale.", migration="restyle")
note("packages/ui/src/ui-section-nav/ui-section-nav.component.ts", name="Section nav", kind="navigation", purpose="Horizontal section links for Finance, Travel, and Media.", consumers=["finance main layout", "travel layout", "media layout"], deficiencies="Pixels uses a local tab list; Settings uses a side nav; Town has no section nav.", mobile="Phone section links wrap, at most five per row.", visual="Teal current underline in shell; section nav is quieter.", migration="restyle")
note("packages/ui/src/ui-data-table/ui-data-table.component.ts", name="Data table", kind="table", purpose="Compact semantic table that stacks into labeled rows on narrow widths.", consumers=["finance bills, pay, holdings, activity"], deficiencies="Holdings Price column still collides with freshness badges on desktop.", mobile="Headers clip; visual-only value labels appear.", visual="Shared table density.", migration="restyle")
note("packages/ui/src/ui-state/ui-state.component.ts", name="Async state", kind="feedback", purpose="Loading/empty/error/locked/expired/stale/unavailable card state with retry.", consumers=["hub cards", "search", "session ended", "town"], deficiencies="Not every domain page uses ui-state; some invent local copy.", mobile="Fits card width.", visual="Shared empty/error language.", migration="restyle")
note("packages/ui/src/ui-empty-state/ui-empty-state.component.ts", name="Empty state", kind="feedback", purpose="Titled empty message with optional icon and projected actions.", consumers=["finance", "media library empty", "town today"], deficiencies="Media artwork fallbacks are not empty-state components and look broken.", mobile="Centered copy.", visual="Shared.", migration="restyle")
note("packages/ui/src/ui-skeleton/ui-skeleton.component.ts", name="Skeleton", kind="feedback", purpose="Loading placeholder blocks and lines.", consumers=["hub", "town", "finance home", "ui-state"], deficiencies="Visual audit could not hold skeletons long enough to capture.", mobile="Same blocks, stacked.", visual="Quiet pulse.", migration="restyle")
note("packages/ui/src/ui-badge/ui-badge.component.ts", name="Badge", kind="control", purpose="Status/freshness badge.", consumers=["finance holdings, bills"], deficiencies="Unknown/No date badges wrap beside prices.", mobile="Wraps with stacked rows.", visual="Mint/neutral pills.", migration="restyle")
note("packages/ui/src/ui-icon/ui-icon.component.ts", name="Icon", kind="icon", purpose="Lucide-style 24×24 stroke icon set (dashboard through search).", consumers=["shell", "finance nav", "media kinds"], deficiencies="Town/Pixels/World use illustration SVGs instead; icon set is finance-leaning.", mobile="Icon-only labels on compact health chip.", visual="currentColor strokes.", migration="restyle")
note("packages/ui/src/ui-segmented/ui-segmented.component.ts", name="Segmented control", kind="control", purpose="Mutually exclusive option group.", consumers=["callers that import UiSegmentedComponent"], deficiencies="Many filters still use local chips or ui-button pressed state.", mobile="Wraps.", visual="Shared.", migration="restyle")

# --- site / auth / shell ---
note("apps/site/src/app/app.component.ts", name="Public site layout", kind="layout", purpose="Public skip link, Home/Work/About/Workspace/Demo nav, and System/Light/Dark theme control.", consumers=["/", "/home", "/work", "/about", "/secrets"], deficiencies="Unknown URLs never reach this chrome; they render raw JSON.", mobile="Nav wraps; theme control stays in header.", visual="Editorial public kit.", migration="restyle")
note("apps/site/src/app/components/home/home.component.ts", name="Public Home", kind="page", purpose="Portfolio introduction, contact links, and selected work.", consumers=["/", "/home"], deficiencies="None visual-critical; strongest public composition.", mobile="Stacks cleanly.", visual="Large serif name, teal links.", migration="restyle")
note("apps/site/src/app/components/work/work.component.ts", name="Public Work", kind="page", purpose="Selected work case list.", consumers=["/work"], deficiencies="Three-column case layout must stay readable.", mobile="Columns collapse.", visual="Same editorial system.", migration="restyle")
note("apps/site/src/app/components/about/about.component.ts", name="Public About", kind="page", purpose="Résumé: experience, education, skills.", consumers=["/about"], deficiencies="Long page; hierarchy is clear.", mobile="Single readable column.", visual="Editorial.", migration="restyle")
note("apps/site/src/app/components/secrets/secrets.component.ts", name="Encryption demo", kind="page", purpose="Browser-only ECDH/AES-GCM demonstration.", consumers=["/secrets"], deficiencies="Sparse demo; not a product workflow.", mobile="Form stacks.", visual="Quiet public kit.", migration="restyle")
note("apps/web/src/app/platform/auth/login.component.ts", name="Sign in", kind="page", purpose="Passwordless sign-in: username plus vault passphrase, first-account setup.", consumers=["/auth/login"], deficiencies="Desktop leaves a large empty canvas; acceptable for a gate.", mobile="Primary button full width.", visual="Centered ivory auth card.", migration="restyle")
note("apps/web/src/app/platform/auth/signup.component.ts", name="Create account", kind="page", purpose="Invite/allowlist/open signup with username and passphrase.", consumers=["/auth/signup"], deficiencies="Signup closed by default; copy must stay honest.", mobile="Long form in the same card.", visual="Auth card.", migration="restyle")
note("apps/web/src/app/app.component.ts", name="Root shell", kind="layout", purpose="Router outlet, release/chunk-load notice, global confirm dialog, and toast host.", consumers=["entire SPA"], deficiencies="Toast dismiss uses a text ✕; error toasts use a warning glyph.", mobile="Toast host lifts above Town chrome.", visual="Shared overlays.", migration="restyle")
note("apps/web/src/app/private-layout.component.ts", name="Private workspace layout", kind="layout", purpose="App switcher, search, health chip, account menu, session-ended state, dated memory gallery.", consumers=["all authenticated routes"], deficiencies="Settings mobile header says Apps; account menu is a custom popover.", mobile="Switcher collapses to current app + grid.", visual="Compact sans shell, teal current app.", migration="restyle")
note("apps/web/src/app/search/search-dialog.component.ts", name="Suite search", kind="overlay", purpose="Ctrl/⌘K search across Travel, Media, and unlocked Finance.", consumers=["private layout"], deficiencies="Result rows are plain text; little domain color.", mobile="Bottom sheet.", visual="Focused card, teal focus ring.", migration="restyle")
note("apps/web/src/app/hub/health-chip.component.ts", name="Admin health chip", kind="feedback", purpose="Admin-only degraded-service chip linking to /hub/admin.", consumers=["private layout"], deficiencies="Hidden for non-admin; label clips on small screens.", mobile="Icon-only.", visual="Warning chip.", migration="unknown")
note("apps/web/src/app/account/suite-admin.component.ts", name="Account administration", kind="admin", purpose="Users, invitations, sessions, disable, reset contents, delete; service health.", consumers=["/hub/admin"], deficiencies="Rarely visited; visual audit could not open it with the synthetic non-admin user.", mobile="Admin desk layout; verify stacking.", visual="Utilitarian desk, not Town/Finance craft.", migration="restyle")

# Hub
note("apps/web/src/app/hub/hub.component.ts", name="Hub", kind="page", purpose="Workspace greeting, Up next, shortcuts, domain summary cards, agenda child route.", consumers=["/hub", "/hub/agenda"], deficiencies="First paint can show blank cards; no today habits, yesterday Pixels, or Health.", mobile="Stacks Up next above Shortcuts.", visual="Strong dashboard; mint shortcut panel.", migration="restyle")
note("apps/web/src/app/hub/up-next/up-next.component.ts", name="Up next", kind="panel", purpose="14-day Travel/Media agenda with filters; expands on /hub/agenda.", consumers=["hub"], deficiencies="Agenda month grid is sparse versus Finance Calendar.", mobile="Filter chips wrap.", visual="Shared cards.", migration="restyle")
note("apps/web/src/app/hub/hub-destinations.component.ts", name="Hub shortcuts", kind="navigation", purpose="Pinned destinations with per-owner device order and reset.", consumers=["hub"], deficiencies="Pin editing is quiet.", mobile="Shortcut grid stacks.", visual="Mint panel.", migration="restyle")
note("apps/web/src/app/hub/quick-add.component.ts", name="Quick add", kind="overlay", purpose="Menu of create actions plus keyboard-shortcut dialog.", consumers=["hub"], deficiencies="Finance add depends on vault; Health entries need vault return.", mobile="Menu must fit.", visual="ui-menu.", migration="restyle")
note("apps/web/src/app/hub/username-change.component.ts", name="Username change", kind="form", purpose="Change enrolled username.", consumers=["/settings/account"], deficiencies="Lives under hub/ historically; only Settings consumes it.", mobile="Form stack.", visual="Settings form.", migration="restyle")

# Settings
note("apps/web/src/app/settings/settings-shell.component.ts", name="Settings shell", kind="layout", purpose="Settings index, grouped side nav, return links.", consumers=["/settings/*"], deficiencies="Index is generic grouped cards; mobile header label differs from other apps.", mobile="Nav stacks under content.", visual="Quiet settings template.", migration="restyle")
note("apps/web/src/app/settings/account-section.component.ts", name="Account settings", kind="page", purpose="Account identity, sessions, sign-out related controls, username change.", consumers=["/settings/account"], deficiencies="Standard settings form.", mobile="Form card.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/profile/profile-settings.component.ts", name="Profile settings", kind="page", purpose="Display name and birthday used by Pixels Life.", consumers=["/settings/profile"], deficiencies="Pixels Life empty state detours here.", mobile="Form.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/appearance-section.component.ts", name="Appearance settings", kind="page", purpose="Town season, sound, and color theme.", consumers=["/settings/appearance"], deficiencies="Mixes Town scene prefs with suite theme.", mobile="Choice cards stack.", visual="Theme swatches.", migration="restyle")
note("apps/web/src/app/settings/game-section.component.ts", name="Game settings", kind="page", purpose="Town game preferences.", consumers=["/settings/game"], deficiencies="Rarely visited preference page.", mobile="Form.", visual="Settings.", migration="unknown")
note("apps/web/src/app/settings/finance-section.component.ts", name="Finance settings", kind="page", purpose="Vault backup, restore, passphrase, lock-related tasks.", consumers=["/settings/finance"], deficiencies="Locked state needs vault CTA; task query selects backup/restore/passphrase.", mobile="Form.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/keys-section.component.ts", name="API keys settings", kind="page", purpose="Mint, rotate, and disclose owner API keys; Finance enable needs passphrase.", consumers=["/settings/keys"], deficiencies="Working-tree feature relative to older main docs; one-time secret disclosure.", mobile="Form and lists.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/calendar-section.component.ts", name="Calendar subscriptions", kind="page", purpose="Identity-owned calendar feed lifecycle with one-time URL disclosure.", consumers=["/settings/calendars"], deficiencies="Raw URLs must stay out of the permanent list.", mobile="Form.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/photos-section.component.ts", name="Photos connection", kind="page", purpose="Immich connection stored in the Finance vault.", consumers=["/settings/photos"], deficiencies="Empty/disconnected state is a sentence plus vault CTA; live Immich absent in e2e.", mobile="Form.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/notes-section.component.ts", name="Notes connection", kind="page", purpose="Obsidian note directory in the vault.", consumers=["/settings/notes"], deficiencies="Disconnected/empty provider states.", mobile="Form.", visual="Settings.", migration="restyle")
note("apps/web/src/app/settings/photo-day.component.ts", name="Photo day picker", kind="control", purpose="Date jump for photo browsing.", consumers=["settings photos / pixels photos"], deficiencies="Native date input.", mobile="Native picker.", visual="Local.", migration="restyle")

# Town
note("apps/web/src/app/town/town.component.ts", name="Town map page", kind="page", purpose="Town founding, XP, exterior map, Today habits, lots.", consumers=["/town"], deficiencies="Seed habit names can flatten Today; otherwise the strongest place.", mobile="Today becomes a disclosure; map stays readable.", visual="Isometric harbor.", migration="restyle")
note("apps/web/src/app/town/town-exterior.component.ts", name="Town exterior scene", kind="canvas", purpose="SVG coast, landmarks, lots, and building hit targets.", consumers=["town page"], deficiencies="Hit testing depends on SVG paint.", mobile="Map scales.", visual="Coastal illustration.", migration="restyle")
note("apps/web/src/app/town/town-lot.component.ts", name="Town lot tile", kind="canvas", purpose="Habit/building sprite tile with stage swap.", consumers=["town exterior"], deficiencies="Locked treasury/clinic/gym sprites are washed.", mobile="Tiles shrink with map.", visual="Building sprites.", migration="restyle")
note("apps/web/src/app/town/town-today.component.ts", name="Town Today", kind="panel", purpose="Daily habit check-in list.", consumers=["town page"], deficiencies="Generic names reduce scanability.", mobile="Disclosure on small screens.", visual="Card beside map.", migration="restyle")
note("apps/web/src/app/town/habit-dialog.component.ts", name="Habit dialog", kind="overlay", purpose="Create/edit habit, building style, archive.", consumers=["town", "hall"], deficiencies="Standard dialog.", mobile="Dialog.", visual="Shared dialog.", migration="restyle")
note("apps/web/src/app/town/history-dialog.component.ts", name="Habit history dialog", kind="overlay", purpose="Habit completion history.", consumers=["town", "hall"], deficiencies="List density.", mobile="Dialog.", visual="Shared.", migration="restyle")
note("apps/web/src/app/town/date-visit.component.ts", name="Town date visit", kind="control", purpose="Open a civil day from Town into Pixels.", consumers=["town page"], deficiencies="Quiet control.", mobile="Compact.", visual="Local.", migration="unknown")
note("apps/web/src/app/town/home-room.component.ts", name="Home rooms", kind="canvas", purpose="Living/bedroom/study/courtyard/milestones isometric rooms, furniture, frames.", consumers=["/town/home/:room"], deficiencies="Room chrome vs illustration split.", mobile="Scene pan/zoom.", visual="Home SVGs and cosmetics.", migration="restyle")
note("apps/web/src/app/town/library-room.component.ts", name="Reading Hall", kind="canvas", purpose="Library room scene, shelves, study entry.", consumers=["/town/library"], deficiencies="Title repeated as eyebrow and H1.", mobile="Scene + side panel.", visual="Library SVGs.", migration="restyle")
note("apps/web/src/app/town/hall-room.component.ts", name="Town Hall", kind="canvas", purpose="Hall scene, rules, archive, progress, habits.", consumers=["/town/hall"], deficiencies="Repeated Hall title; rules panel is a dense text column.", mobile="Scene + panel.", visual="Hall SVGs.", migration="restyle")
note("apps/web/src/app/town/hall-journal.component.ts", name="Hall journal", kind="page", purpose="Chapters, discoveries, friendships, minigame medals.", consumers=["/town/hall/journal"], deficiencies="Text-heavy journal.", mobile="List.", visual="Town place crumbs.", migration="restyle")
note("apps/web/src/app/town/quests.component.ts", name="Quests", kind="page", purpose="Optional Town quests.", consumers=["/town/quests"], deficiencies="Drops illustration; stacked text and small buttons.", mobile="List.", visual="Unfinished vs map.", migration="restyle")
note("apps/web/src/app/town/residents.component.ts", name="Residents", kind="page", purpose="Town residents and friendship.", consumers=["/town/residents"], deficiencies="No portraits; long heading list.", mobile="List.", visual="Unfinished vs map.", migration="restyle")
note("apps/web/src/app/town/discoveries.component.ts", name="Discoveries", kind="page", purpose="Town discovery collection.", consumers=["/town/discoveries"], deficiencies="Secondary collection page.", mobile="List.", visual="Quieter than rooms.", migration="restyle")
note("apps/web/src/app/town/workshop.component.ts", name="Workshop", kind="page", purpose="Buy/refund furniture at fixed Stamp prices.", consumers=["/town/workshop"], deficiencies="Catalog presentation.", mobile="Grid/list.", visual="Cosmetic SVGs.", migration="restyle")
note("apps/web/src/app/town/keepsake-page.component.ts", name="Keepsakes page", kind="page", purpose="Trip and memory keepsakes.", consumers=["/town/keepsakes"], deficiencies="Depends on Travel/Media joins.", mobile="Shelf stacks.", visual="Keepsake shelf.", migration="restyle")
note("apps/web/src/app/town/keepsake-shelf.component.ts", name="Keepsake shelf", kind="panel", purpose="Keepsake objects on a shelf.", consumers=["keepsake page"], deficiencies="Illustration density.", mobile="Wraps.", visual="Town.", migration="restyle")
note("apps/web/src/app/town/memory-shelves.component.ts", name="Memory Shelves minigame", kind="canvas", purpose="Memory matching minigame; first daily win grants Stamps.", consumers=["/town/memory", "media arcade"], deficiencies="Game chrome vs Town illustration.", mobile="Board must fit.", visual="Play surface.", migration="restyle")
note("apps/web/src/app/town/harbor-rhythm.component.ts", name="Harbor Rhythm minigame", kind="canvas", purpose="Rhythm minigame opened from Arcade or Music bar.", consumers=["/town/rhythm", "media music/arcade"], deficiencies="Does not play saved audio.", mobile="Timing UI.", visual="Play surface.", migration="restyle")
note("apps/web/src/app/town/stamp-wallet.component.ts", name="Stamp wallet", kind="overlay", purpose="Stamp balance and grant sources.", consumers=["town"], deficiencies="Dialog list.", mobile="Dialog.", visual="Shared dialog.", migration="restyle")
note("apps/web/src/app/town/town-place.component.ts", name="Town place crumbs", kind="navigation", purpose="In-Town breadcrumb trail.", consumers=["rooms, hall, games"], deficiencies="Does not replace duplicate room titles.", mobile="Wraps.", visual="Quiet crumbs.", migration="restyle")
note("apps/web/src/app/town/memory-gallery.component.ts", name="Dated memory gallery", kind="overlay", purpose="Home/Terminal dated photo and note gallery overlay.", consumers=["private layout when place query is set"], deficiencies="Lock/disconnect clears titles and thumbnails.", mobile="Gallery overlay.", visual="Photo/note frames.", migration="restyle")
note("apps/web/src/app/town/health/health-room.component.ts", name="Health room shell", kind="page", purpose="Clinic/Gym gate, tabs, records, vault lock/setup.", consumers=["/town/clinic", "/town/gym"], deficiencies="Locked illustration is washed; Health is a switcher app at Town routes.", mobile="Section buttons wrap.", visual="Health chrome.", migration="restyle")
note("apps/web/src/app/town/health/clinic-room.component.ts", name="Clinic scene", kind="canvas", purpose="Pannable clinic room with frames and objects.", consumers=["health room clinic"], deficiencies="Locked/setup gate hides the scene.", mobile="Pan/zoom.", visual="Clinic illustration.", migration="restyle")
note("apps/web/src/app/town/health/gym-floor.component.ts", name="Gym floor scene", kind="canvas", purpose="Pannable gym floor.", consumers=["health room gym"], deficiencies="Same lock gate.", mobile="Pan/zoom.", visual="Gym illustration.", migration="restyle")
note("apps/web/src/app/town/health/gym-mezzanine.component.ts", name="Gym upstairs", kind="panel", purpose="Derived progress, PRs, trophies.", consumers=["health room gym"], deficiencies="Must keep minigame medals out of Health trophies.", mobile="Stacks.", visual="Health.", migration="restyle")
note("apps/web/src/app/town/health/health-entry-dialog.component.ts", name="Health entry dialog", kind="overlay", purpose="Create/edit clinic measurements, labs, checkups.", consumers=["clinic"], deficiencies="Exact-phrase deletion lives with records.", mobile="Dialog form.", visual="Shared dialog.", migration="restyle")
note("apps/web/src/app/town/health/health-workout-dialog.component.ts", name="Workout dialog", kind="overlay", purpose="Gym session, exercises, sets, rest timer.", consumers=["gym"], deficiencies="Timer must dispose on leave/lock.", mobile="Dialog.", visual="Shared.", migration="restyle")
note("apps/web/src/app/town/health/health-sparkline.component.ts", name="Health sparkline", kind="chart", purpose="SVG trend for a health series.", consumers=["clinic"], deficiencies="Small chart; needs numeric summary nearby.", mobile="Scales.", visual="Inline SVG.", migration="restyle")
note("apps/web/src/app/town/health/frame-binding.component.ts", name="Frame binding", kind="panel", purpose="Bind a decorative frame to a photo or note without storing titles in Town layout.", consumers=["home", "health"], deficiencies="Neutral art fallback when locked.", mobile="Frame tile.", visual="SVG frame.", migration="restyle")
note("apps/web/src/app/town/health/review-editor.component.ts", name="Weekly review", kind="page", purpose="Private weekly review editor with leave guard.", consumers=["/town/review"], deficiencies="Vault-backed; week query.", mobile="Form.", visual="Health/settings hybrid.", migration="restyle")

# World / study
note("apps/web/src/app/world/ui/library-study.component.ts", name="Library study", kind="page", purpose="Concept shelf, timeline, notebook; current World surface.", consumers=["/town/library/study", "/town/library/study/:conceptId"], deficiencies="Typographic and sparse versus the Library room.", mobile="Stacks.", visual="Study, not World map.", migration="restyle")
note("apps/web/src/app/world/ui/concept-sheet.component.ts", name="Concept sheet", kind="panel", purpose="Concept name, notes, sources, understood date, archive.", consumers=["library study"], deficiencies="Native date inputs; confirm dialog hosted locally.", mobile="Form.", visual="Plain.", migration="restyle")
note("apps/web/src/app/world/ui/study-notebook.component.ts", name="Study notebook", kind="panel", purpose="Open an existing note for a civil day.", consumers=["library study"], deficiencies="Does not fetch source text.", mobile="Date field.", visual="Desk metaphor.", migration="restyle")

# Pixels
note("apps/web/src/app/pixels/pixels-shell.component.ts", name="Pixels shell", kind="layout", purpose="Year/Life/Photos tabs plus Birthday settings link. Day has no tab.", consumers=["/pixels/*"], deficiencies="Day is reached from the grid, not a tab.", mobile="Tabs wrap.", visual="Local pixels.css.", migration="restyle")
note("apps/web/src/app/pixels/year-page.component.ts", name="Pixels Year", kind="page", purpose="Year grid, stats, table, toolbar, locked Finance joins.", consumers=["/pixels"], deficiencies="Strong artifact; Budget kept shows a lock while Finance is locked.", mobile="Day-of-month matrix.", visual="GitHub-like year, mint on navy.", migration="restyle")
note("apps/web/src/app/pixels/year-grid.component.ts", name="Year grid", kind="chart", purpose="Selectable day squares for the year.", consumers=["year page"], deficiencies="Keyboard and table equivalent must stay.", mobile="Alternate matrix.", visual="Teal day squares.", migration="restyle")
note("apps/web/src/app/pixels/year-table.component.ts", name="Year table", kind="table", purpose="Accessible table equivalent of the year.", consumers=["year page"], deficiencies="Dense.", mobile="Scroll/stack.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/year-toolbar.component.ts", name="Year toolbar", kind="control", purpose="Year navigation, color-by, exact date.", consumers=["year page"], deficiencies="Compact controls.", mobile="Wraps.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/year-stats.component.ts", name="Year stats", kind="panel", purpose="Active days, longest run, trip days, budget kept.", consumers=["year page"], deficiencies="Locked budget metric.", mobile="Metric row wraps.", visual="Large calm figures.", migration="restyle")
note("apps/web/src/app/pixels/exact-date.component.ts", name="Exact date", kind="control", purpose="Native date jump for Pixels.", consumers=["year toolbar"], deficiencies="Native date input.", mobile="Native picker.", visual="Local.", migration="restyle")
note("apps/web/src/app/pixels/color-by-toggle.component.ts", name="Color-by toggle", kind="control", purpose="Switch year coloring mode.", consumers=["year toolbar"], deficiencies="Local toggle.", mobile="Compact.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/pixels-legend.component.ts", name="Pixels legend", kind="panel", purpose="Score/color legend.", consumers=["year/life"], deficiencies="Must stay next to the grid.", mobile="Wraps.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/atlas-note.component.ts", name="Atlas note", kind="panel", purpose="Sunday/ISO/Life span labels.", consumers=["pixels"], deficiencies="Text preview never requests thumbnails.", mobile="Wraps.", visual="Quiet.", migration="unknown")
note("apps/web/src/app/pixels/life-page.component.ts", name="Pixels Life", kind="page", purpose="Life weeks poster and table; birthday gate.", consumers=["/pixels/life"], deficiencies="Empty state requires Settings birthday detour.", mobile="Poster scales.", visual="Plainer than Year.", migration="restyle")
note("apps/web/src/app/pixels/life-poster.component.ts", name="Life poster", kind="chart", purpose="Life-in-weeks visual poster.", consumers=["life page"], deficiencies="Needs table equivalent.", mobile="Scales.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/life-week.component.ts", name="Life week", kind="chart", purpose="One life week row/cell group.", consumers=["life poster"], deficiencies="Nested.", mobile="Scales.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/life-table.component.ts", name="Life table", kind="table", purpose="Accessible Life table.", consumers=["life page"], deficiencies="Dense.", mobile="Scroll.", visual="Pixels.", migration="restyle")
note("apps/web/src/app/pixels/day-page.component.ts", name="Pixels Day", kind="page", purpose="Civil day detail: activities, notes, photos, concepts, keepsakes.", consumers=["/pixels/day"], deficiencies="Stack of check-in cards; plainer than Year.", mobile="Card stack.", visual="Utility.", migration="restyle")
note("apps/web/src/app/pixels/day-detail.component.ts", name="Day detail", kind="panel", purpose="Scored facts and source joins for one day.", consumers=["day page"], deficiencies="Independent source states.", mobile="Stack.", visual="Cards.", migration="restyle")
note("apps/web/src/app/pixels/day-notes.component.ts", name="Day notes", kind="panel", purpose="Dated Obsidian notes for the day.", consumers=["day page"], deficiencies="Disconnected notes state.", mobile="List.", visual="Cards.", migration="restyle")
note("apps/web/src/app/pixels/day-photos.component.ts", name="Day photos", kind="panel", purpose="Immich photos for the day.", consumers=["day page", "photos page grid"], deficiencies="Locked/disconnected Immich.", mobile="Grid.", visual="Photo grid.", migration="restyle")
note("apps/web/src/app/pixels/photos-page.component.ts", name="Pixels Photos", kind="page", purpose="Immich timeline by year or capture month.", consumers=["/pixels/photos"], deficiencies="Locked Immich banner in audit.", mobile="Grid.", visual="Plain.", migration="restyle")
note("apps/web/src/app/pixels/memory-preview.component.ts", name="Memory preview", kind="panel", purpose="Text preview of a dated memory.", consumers=["day"], deficiencies="No thumbnail fetch in preview.", mobile="Compact.", visual="Quiet.", migration="unknown")

# Finance
note("apps/finance/frontend/src/app/core/layout/main-layout.component.ts", name="Finance layout", kind="layout", purpose="Finance section nav, offline/price banners, tutorial dialog, outlet.", consumers=["/finance/* after vault"], deficiencies="Banners stack above content.", mobile="Section links wrap to two rows.", visual="Finance chrome.", migration="restyle")
note("apps/finance/frontend/src/app/vault/vault-setup.component.ts", name="Vault setup", kind="page", purpose="Create the Finance vault passphrase.", consumers=["/finance/vault/setup"], deficiencies="Same card as auth.", mobile="Card.", visual="Auth-like.", migration="restyle")
note("apps/finance/frontend/src/app/vault/vault-unlock.component.ts", name="Vault unlock", kind="page", purpose="Unlock vault in this browser.", consumers=["/finance/vault/unlock"], deficiencies="Return context after unlock.", mobile="Card.", visual="Auth-like.", migration="restyle")
note("apps/finance/frontend/src/app/dashboard/dashboard.component.ts", name="Finance Home", kind="page", purpose="Net worth, month cashflow, due soon, first steps, embedded charts.", consumers=["/finance"], deficiencies="Seeded Home leaves a tall empty beige well with Refresh prices.", mobile="Well becomes a compact refresh button.", visual="Strong money type; unfinished chart well.", migration="restyle")
note("apps/finance/frontend/src/app/charts/charts.component.ts", name="Home charts", kind="chart", purpose="Cashflow, category, allocation Chart.js cards on Home.", consumers=["dashboard"], deficiencies="Empty well on Home; charts need numeric summaries.", mobile="Charts stack.", visual="Chart.js + ui-card.", migration="restyle")
note("apps/finance/frontend/src/app/charts/category-spend-table.component.ts", name="Category spend table", kind="table", purpose="Accessible category totals beside the category chart.", consumers=["charts"], deficiencies="Other tail expansion.", mobile="Table/stack.", visual="Finance.", migration="restyle")
note("apps/finance/frontend/src/app/hubs/have-hub.component.ts", name="Net worth hub", kind="page", purpose="Tabs for assets, holdings, hall, gallery, study; Town treasury return.", consumers=["/finance/have"], deficiencies="Treasury rooms only show Town return when entered from Town.", mobile="Room chips wrap.", visual="Hub of distinct rooms.", migration="restyle")
note("apps/finance/frontend/src/app/assets-liabilities/assets-liabilities.component.ts", name="Accounts / balance sheet", kind="page", purpose="Assets, liabilities, net worth, stale balances.", consumers=["have hub default tab"], deficiencies="Calm table; keep as_of dates.", mobile="Stacked rows.", visual="Finance table.", migration="restyle")
note("apps/finance/frontend/src/app/accounts-hall/accounts-hall.component.ts", name="Accounts hall", kind="page", purpose="Treasury hall drawers with hidden amounts.", consumers=["/finance/have?t=hall"], deficiencies="Shelf metaphor is light but specific.", mobile="Drawers stack.", visual="Brass/treasury.", migration="restyle")
note("apps/finance/frontend/src/app/accounts-hall/account-balance-editor.component.ts", name="Account balance editor", kind="form", purpose="Edit an account balance and as-of date.", consumers=["accounts hall"], deficiencies="Native date.", mobile="Form.", visual="Hall.", migration="restyle")
note("apps/finance/frontend/src/app/portfolio/portfolio.component.ts", name="Holdings", kind="page", purpose="Positions, prices, allocation, freshness.", consumers=["/finance/have?t=holdings"], deficiencies="Desktop Price column crushed by Unknown/No date badges.", mobile="Labeled stacked rows work better.", visual="Dense table.", migration="restyle")
note("apps/finance/frontend/src/app/treasury-gallery/treasury-gallery.component.ts", name="Treasury gallery", kind="page", purpose="Hidden-until-open plaques and cashflow desk.", consumers=["/finance/have?t=gallery"], deficiencies="Date filters use native inputs.", mobile="Plaques stack.", visual="Treasury.", migration="restyle")
note("apps/finance/frontend/src/app/planning-study/planning-study.component.ts", name="Planning study room", kind="page", purpose="Treasury study rows for planning facts.", consumers=["/finance/have?t=study"], deficiencies="Outlined rows.", mobile="Stack.", visual="Treasury.", migration="restyle")
note("apps/finance/frontend/src/app/hubs/spending-hub.component.ts", name="Spending hub", kind="page", purpose="Activity vs Calendar tabs.", consumers=["/finance/spending"], deficiencies="Legacy query redirects.", mobile="Tabs.", visual="Finance.", migration="restyle")
note("apps/finance/frontend/src/app/transactions/transactions.component.ts", name="Activity ledger", kind="page", purpose="Filters, totals, pagination, add/edit dialog, import entry.", consumers=["spending hub"], deficiencies="Default month can hide other months' rows; trip select can fail independently.", mobile="Filters stack.", visual="Ledger.", migration="restyle")
note("apps/finance/frontend/src/app/calendar/calendar.component.ts", name="Finance calendar", kind="page", purpose="Month of pay and spending with category canvas chart.", consumers=["/finance/spending?t=calendar"], deficiencies="Selected-day side prompt.", mobile="Month grid + list.", visual="Clearer than Hub agenda.", migration="restyle")
note("apps/finance/frontend/src/app/imports/imports.component.ts", name="Imports", kind="page", purpose="CSV import history, receipts, undo, reattach.", consumers=["/finance/imports"], deficiencies="Large empty receipt well.", mobile="Stack.", visual="Finance.", migration="restyle")
note("apps/finance/frontend/src/app/bills/bills.component.ts", name="Bills", kind="page", purpose="Bills and subscriptions metrics and table.", consumers=["/finance/bills"], deficiencies="Among the better Finance layouts.", mobile="Labeled cards.", visual="Metrics + table.", migration="restyle")
note("apps/finance/frontend/src/app/fixed-expenses/fixed-expenses.component.ts", name="Fixed expenses editor", kind="form", purpose="Bill schedule editor embedded in Bills.", consumers=["bills"], deficiencies="Native dates.", mobile="Form.", visual="Finance form.", migration="restyle")
note("apps/finance/frontend/src/app/subscriptions/subscriptions.component.ts", name="Subscriptions editor", kind="form", purpose="Subscription editor embedded in Bills.", consumers=["bills"], deficiencies="Native dates.", mobile="Form.", visual="Finance form.", migration="restyle")
note("apps/finance/frontend/src/app/income/pay.component.ts", name="Pay", kind="page", purpose="Month income, jobs, compensation history.", consumers=["/finance/pay"], deficiencies="Employer and Starting base wrap awkwardly.", mobile="Income metrics stack cleanly.", visual="Table + pills.", migration="restyle")
note("apps/finance/frontend/src/app/income/income.component.ts", name="Jobs and pay editor", kind="form", purpose="Jobs, promotions, stock grants, pay dates.", consumers=["pay"], deficiencies="Long native-date form.", mobile="Long form.", visual="Finance form.", migration="restyle")
note("apps/finance/frontend/src/app/income/compensation-report.component.ts", name="Compensation report", kind="panel", purpose="Compensation range report.", consumers=["pay"], deficiencies="Date range inputs.", mobile="Stack.", visual="Finance.", migration="restyle")
note("apps/finance/frontend/src/app/planning/planning.component.ts", name="Planning", kind="page", purpose="Planning overview and retirement/simulation/savings/debt tools.", consumers=["/finance/planning", "/finance/planning/retirement", "/simulation", "/savings", "/debt"], deficiencies="Competent generic dashboard; empty inputs gate.", mobile="Two-column tools stack.", visual="Dashboard.", migration="restyle")
note("apps/finance/frontend/src/app/planning/planning-tool-index.component.ts", name="Planning tool index", kind="navigation", purpose="Cards/links to planning tools.", consumers=["planning", "projection", "research"], deficiencies="Compact mode on child tools.", mobile="Cards stack.", visual="Index cards.", migration="restyle")
note("apps/finance/frontend/src/app/planning/planning-quick-tools.component.ts", name="Planning quick tools", kind="form", purpose="Inline calculators for the active planning tool.", consumers=["planning"], deficiencies="Dense fields.", mobile="Stack.", visual="Form.", migration="restyle")
note("apps/finance/frontend/src/app/planning/planning-results.component.ts", name="Planning results", kind="panel", purpose="Scenario results, checkpoints, Monte Carlo chart.", consumers=["planning"], deficiencies="Stale results after data edits.", mobile="Stack.", visual="Results panel.", migration="restyle")
note("apps/finance/frontend/src/app/planning/monte-carlo-fan-chart.component.ts", name="Monte Carlo fan chart", kind="chart", purpose="SVG/canvas fan of simulation bands.", consumers=["planning results"], deficiencies="Needs nearby numeric summary; no hover-only meaning.", mobile="Scales.", visual="Chart.", migration="restyle")
note("apps/finance/frontend/src/app/investment-insights/investment-insights.component.ts", name="Portfolio projection", kind="page", purpose="Client-side projection chart and assumptions.", consumers=["/finance/planning/projection"], deficiencies="Speculative; Chart.js canvas.", mobile="Chart + form.", visual="Dashboard.", migration="restyle")
note("apps/finance/frontend/src/app/stock-lab/stock-lab.component.ts", name="Stock research", kind="page", purpose="Ticker research, scenarios, comparison.", consumers=["/finance/planning/research"], deficiencies="Command-center form.", mobile="Stack.", visual="Dashboard.", migration="restyle")
note("apps/finance/frontend/src/app/embed/net-worth-embed.component.ts", name="Net worth embed", kind="page", purpose="Minimal net-worth card for embed route.", consumers=["/finance/embed"], deficiencies="Rarely visited; vault gated.", mobile="Card.", visual="Minimal.", migration="unknown")
note("apps/finance/frontend/src/app/not-found/not-found.component.ts", name="Finance not found", kind="page", purpose="Unknown Finance child route recovery.", consumers=["/finance/**"], deficiencies="Only Finance has a designed not-found; public unknown URLs do not.", mobile="Full-width button.", visual="Card + header.", migration="restyle")

# Travel
note("apps/travel/frontend/src/travel-layout.component.ts", name="Travel layout", kind="layout", purpose="Travel section nav and outlet.", consumers=["/travel/*"], deficiencies="Settings live outside this nav.", mobile="Section nav wraps.", visual="Shared section nav.", migration="restyle")
note("apps/travel/frontend/src/travel.component.ts", name="Trips list", kind="page", purpose="Trip cards, filters, plan action.", consumers=["/travel"], deficiencies="Every card reuses one harbor line drawing.", mobile="Full-width cards.", visual="Postcard grid.", migration="restyle")
note("apps/travel/frontend/src/new-trip.component.ts", name="New trip", kind="page", purpose="Mode chips then flight/calendar/manual planners.", consumers=["/travel/trips/new"], deficiencies="First screen is almost empty until a mode is chosen.", mobile="Form after mode.", visual="Unfinished first paint.", migration="restyle")
note("apps/travel/frontend/src/trip.component.ts", name="Trip detail", kind="page", purpose="Trip header, destinations, itinerary, map, PTO days, costs, transport.", consumers=["/travel/trips/:id"], deficiencies="Sparse visual interest versus the list art.", mobile="Sections stack.", visual="Clean, low illustration.", migration="restyle")
note("apps/travel/frontend/src/map.component.ts", name="Travel map", kind="canvas", purpose="Leaflet map of trip places.", consumers=["trip detail", "harbor rooms"], deficiencies="Dark-mode tile filters; vendor Leaflet CSS.", mobile="Map height reduces.", visual="Leaflet, not Town art.", migration="restyle")
note("apps/travel/frontend/src/trip-costs.component.ts", name="Trip costs", kind="panel", purpose="Planned/booked/posted costs; optional Finance link.", consumers=["trip detail"], deficiencies="Multi-currency stays separate from Finance USD.", mobile="Stack.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/transport-editor.component.ts", name="Transport editor", kind="form", purpose="Flights and transport legs; FlightAware settings entry.", consumers=["trip", "new trip"], deficiencies="Lookup cancel on obsolete drafts.", mobile="Form.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/flight-start.component.ts", name="Flight-first start", kind="form", purpose="Start a trip from a flight lookup.", consumers=["new trip", "terminal"], deficiencies="Provider keys stripped in e2e.", mobile="Form.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/calendar-import.component.ts", name="Calendar import start", kind="form", purpose="Plan a trip from a calendar event.", consumers=["new trip"], deficiencies="Mode-gated.", mobile="Form.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/pto-days.component.ts", name="Trip PTO days", kind="panel", purpose="Allocate PTO days on a trip.", consumers=["trip", "new trip"], deficiencies="Exact leave math stays on the server.", mobile="List.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/pto.component.ts", name="PTO", kind="page", purpose="Policies, balances, entries, forecast chart.", consumers=["/travel/pto"], deficiencies="Long setup form.", mobile="Form + chart.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/pto-chart.component.ts", name="PTO forecast chart", kind="chart", purpose="Accessible SVG PTO/sick forecast.", consumers=["pto"], deficiencies="Chart-only recovery if summary fails.", mobile="SVG scales.", visual="Inline SVG.", migration="restyle")
note("apps/travel/frontend/src/calendar.component.ts", name="Travel calendar", kind="page", purpose="Month of trips and reminders.", consumers=["/travel/calendar"], deficiencies="Empty month is a centered empty state.", mobile="Month grid.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/memories.component.ts", name="Trip memories", kind="page", purpose="Past trip memories and date filters.", consumers=["/travel/memories"], deficiencies="Native dates.", mobile="List.", visual="Travel.", migration="restyle")
note("apps/travel/frontend/src/terminal-hall.component.ts", name="Travel Terminal", kind="page", purpose="Harbor rooms: departure board, booking desk, gallery.", consumers=["/travel/terminal"], deficiencies="Room chips echo Town; models are samples.", mobile="Chips wrap.", visual="Harbor metaphor.", migration="restyle")
note("apps/travel/frontend/src/harbor-rooms.component.ts", name="Harbor rooms", kind="canvas", purpose="Terminal room scenes and map.", consumers=["terminal"], deficiencies="Sample models.", mobile="Scene.", visual="Harbor.", migration="restyle")
note("apps/travel/frontend/src/settings.component.ts", name="Travel settings", kind="page", purpose="PTO hours and Flight schedules; embedded in suite Settings.", consumers=["/travel/settings", "/settings/travel", "/settings/connections"], deficiencies="Three presentations: page, embedded, connection.", mobile="Form.", visual="Settings/Travel.", migration="restyle")

# Media
note("apps/media/frontend/src/media.component.ts", name="Media layout", kind="layout", purpose="Media section nav including kind filters.", consumers=["/media/*"], deficiencies="Many section links.", mobile="Nav wraps.", visual="Shared section nav.", migration="restyle")
note("apps/media/frontend/src/now.component.ts", name="Media Now", kind="page", purpose="In-progress items and next actions.", consumers=["/media"], deficiencies="Cards too narrow; In progress wraps; stray vertical rule.", mobile="Wrapping worse on phone.", visual="Highest-severity layout failure.", migration="restyle")
note("apps/media/frontend/src/library.component.ts", name="Media library", kind="page", purpose="Kind-specific collections: theater, lounge, books, music, games, arcade.", consumers=["/media/library"], deficiencies="Initials covers when artwork is absent.", mobile="Cards comfortable.", visual="Catalog grid.", migration="restyle")
note("apps/media/frontend/src/library-empty.component.ts", name="Library empty", kind="feedback", purpose="Empty collection copy and actions.", consumers=["library", "music rooms"], deficiencies="Must not look like a broken cover.", mobile="Centered.", visual="Media.", migration="restyle")
note("apps/media/frontend/src/media-card.component.ts", name="Media card", kind="panel", purpose="Poster/card for a saved item.", consumers=["now", "library", "music"], deficiencies="Placeholder initials; broken-image look on detail is related.", mobile="Card.", visual="Cover-first when art exists.", migration="restyle")
note("apps/media/frontend/src/detail.component.ts", name="Media item detail", kind="page", purpose="Progress, rating, dates, notes, related.", consumers=["/media/item/:id"], deficiencies="Large placeholder cover with broken-image mark.", mobile="Stack.", visual="Utility.", migration="restyle")
note("apps/media/frontend/src/search.component.ts", name="Media search and add", kind="page", purpose="Provider search, popular movies, manual add.", consumers=["/media/search", "/media/add"], deficiencies="Providers disabled in e2e leave Popular empty.", mobile="Form.", visual="Utility.", migration="restyle")
note("apps/media/frontend/src/calendar.component.ts", name="Media calendar", kind="page", purpose="Watch/read dates.", consumers=["/media/calendar"], deficiencies="Today label vs selected month can disagree across clocks.", mobile="Month.", visual="Media.", migration="restyle")
note("apps/media/frontend/src/theater.component.ts", name="Movie theater shelf", kind="panel", purpose="Movie library presentation.", consumers=["library kind=movie"], deficiencies="Poster fallbacks.", mobile="Grid.", visual="Theater.", migration="restyle")
note("apps/media/frontend/src/episode-lounge.component.ts", name="Series lounge", kind="panel", purpose="Series progress and next episode.", consumers=["library kind=tv"], deficiencies="Progress requires Save.", mobile="List/grid.", visual="Lounge.", migration="restyle")
note("apps/media/frontend/src/book-shelf.component.ts", name="Book shelf", kind="panel", purpose="Book collection shelf.", consumers=["library kind=book"], deficiencies="Dense synthetic catalogs look identical.", mobile="Shelf/grid.", visual="Books.", migration="restyle")
note("apps/media/frontend/src/music-bar.component.ts", name="Music bar", kind="panel", purpose="Artist wall, album racks, songbook, song stage, Harbor Rhythm link.", consumers=["library music kinds"], deficiencies="Gray Artist wall panel does not match ivory cards.", mobile="Wall wraps.", visual="Local music chrome.", migration="restyle")
note("apps/media/frontend/src/game-cabinet.component.ts", name="Game cabinet", kind="panel", purpose="Game boxes; unopened vs started.", consumers=["library kind=game"], deficiencies="Box art fallbacks.", mobile="Grid.", visual="Cabinet.", migration="restyle")
note("apps/media/frontend/src/arcade.component.ts", name="Arcade launch", kind="panel", purpose="Launch Memory Shelves or Harbor Rhythm without saving a Media game.", consumers=["library arcade"], deficiencies="Launch pad, not the games themselves.", mobile="Buttons stack.", visual="Plain.", migration="restyle")
note("apps/media/frontend/src/discography.component.ts", name="Discography", kind="page", purpose="Artist albums and songs.", consumers=["/media/item/:id/discography"], deficiencies="Compilations and featured credits stay distinct.", mobile="List.", visual="Music.", migration="restyle")
note("apps/media/frontend/src/next-episode-button.component.ts", name="Next episode button", kind="control", purpose="Mark next episode with undo.", consumers=["now", "detail", "hub"], deficiencies="Undo toast.", mobile="44px.", visual="Media.", migration="restyle")


def slug(selector: str, class_name: str, path: str) -> str:
    if selector:
        base = selector.strip("[]").replace(" ", "-")
    else:
        stem = Path(path).name.replace(".component.ts", "").replace(".ts", "")
        base = stem or class_name.replace("Component", "")
    base = re.sub(r"[^a-zA-Z0-9._-]+", "-", base).strip("-").lower()
    app = app_for(path)
    return f"{app}.{base}"


def find_consumers(selector: str, class_name: str, source_path: str, corpus: list[tuple[str, str]]) -> list[str]:
    hits = []
    needles = []
    if selector and not selector.startswith("["):
        needles.append(selector)
    if class_name:
        needles.append(class_name)
    for path, text in corpus:
        if path == source_path or path.endswith(".spec.ts"):
            continue
        if any(n and n in text for n in needles):
            hits.append(path)
    # de-dup, keep short
    out = []
    for item in hits:
        if item not in out:
            out.append(item)
    return out[:24]


def load_corpus() -> list[tuple[str, str]]:
    corpus = []
    for pattern in ("**/*.html", "**/*.ts"):
        for path in ROOT.glob(pattern):
            if not is_prod(path):
                continue
            if "apps/" not in rel(path) and "packages/" not in rel(path):
                continue
            corpus.append((rel(path), read(path)))
    return corpus


def angular_records(corpus: list[tuple[str, str]]) -> list[dict]:
    records = []
    files = sorted(
        p
        for p in ROOT.glob("**/*.ts")
        if is_prod(p) and ("@Component(" in read(p) or p.name.endswith(".component.ts"))
    )
    seen_ids = set()
    for path in files:
        source = read(path)
        if "@Component(" not in source:
            continue
        selectors = SELECTOR_RE.findall(source)
        classes = CLASS_RE.findall(source)
        # music-bar and similar multi-component files
        chunks = re.split(r"(?=@Component\()", source)
        component_chunks = [c for c in chunks if c.startswith("@Component(")]
        if not component_chunks:
            component_chunks = [source]
        for index, chunk in enumerate(component_chunks):
            sel_match = SELECTOR_RE.search(chunk)
            class_match = CLASS_RE.search(chunk)
            selector = sel_match.group(1) if sel_match else (selectors[index] if index < len(selectors) else "")
            class_name = class_match.group(1) if class_match else (classes[index] if index < len(classes) else path.stem)
            source_path = rel(path)
            files_for = sibling_sources(path, source)
            blob = chunk + "\n" + "\n".join(read(f) for f in files_for)
            meta = NOTES.get(source_path, {})
            # second component in music-bar
            if source_path.endswith("music-bar.component.ts") and selector == "media-music-rooms":
                meta = {
                    **meta,
                    "name": "Music rooms",
                    "purpose": "Artist wall, album racks, and songbook for saved music.",
                    "selector_override": selector,
                }
            elif source_path.endswith("music-bar.component.ts") and selector == "media-music-stage":
                meta = {
                    **meta,
                    "name": "Music stage",
                    "purpose": "Harbor Rhythm launch and external music link. Does not play audio.",
                }
            rec_id = slug(selector, class_name, source_path)
            if rec_id in seen_ids:
                rec_id = f"{rec_id}-{index+1}"
            seen_ids.add(rec_id)
            consumers = meta.get("consumers") or find_consumers(selector, class_name, source_path, corpus)
            records.append(
                {
                    "id": rec_id,
                    "name": meta.get("name") or class_name.replace("Component", ""),
                    "kind": meta.get("kind") or "component",
                    "app": app_for(source_path),
                    "selector": selector,
                    "className": class_name,
                    "source": source_path,
                    "relatedFiles": [rel(f) for f in files_for if rel(f) != source_path],
                    "consumers": consumers,
                    "purpose": meta.get("purpose")
                    or f"User-facing Angular component {class_name}.",
                    "existingImplementation": implementation_summary(path, chunk, files_for),
                    "sharedDependencies": detect_shared(blob),
                    "applicableStates": detect_states(blob),
                    "deficiencies": meta.get("deficiencies")
                    or "No dedicated visual note; restyle with the owning screen.",
                    "mobileBehavior": meta.get("mobile") or detect_mobile(blob),
                    "visualConsistency": meta.get("visual")
                    or "Uses local styles plus shared tokens where imported.",
                    "migrationStatus": meta.get("migration") or "unknown",
                    "legacy": bool(meta.get("legacy", False)),
                }
            )
    return records


def extra_records() -> list[dict]:
    extras = [
        {
            "id": "shell.toast-host",
            "name": "Toast host",
            "kind": "notification",
            "app": "shell",
            "selector": ".toast-host",
            "source": "apps/web/src/app/app.component.html",
            "relatedFiles": ["apps/web/src/styles.css", "packages/ui/src/toast.service.ts"],
            "consumers": ["suite-wide ToastService callers"],
            "purpose": "Polite success/info toasts and assertive error toasts with Undo/Retry.",
            "existingImplementation": "Root template regions; pause on hover/focus; limit from toast contract.",
            "sharedDependencies": ["ToastService"],
            "applicableStates": ["success", "info", "error", "undo", "retry"],
            "deficiencies": "Dismiss control is a text glyph; not an Angular toast component.",
            "mobileBehavior": "Host lifts above Town chrome.",
            "visualConsistency": "Global styles, not ui-card.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shell.release-notice",
            "name": "Release notice",
            "kind": "notification",
            "app": "shell",
            "selector": ".release-notice",
            "source": "apps/web/src/app/app.component.html",
            "relatedFiles": ["apps/web/src/app/platform/release-freshness.service.ts"],
            "consumers": ["root shell"],
            "purpose": "Tell the user a new build is ready or a lazy chunk failed, with Reload/Dismiss.",
            "existingImplementation": "Aside with ui-button actions.",
            "sharedDependencies": ["ui-button"],
            "applicableStates": ["update-available", "chunk-load-failed", "dismissed"],
            "deficiencies": "Must not cover unsaved work without warning.",
            "mobileBehavior": "Full-width aside.",
            "visualConsistency": "Shared buttons.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shell.skip-link",
            "name": "Skip link",
            "kind": "navigation",
            "app": "shell",
            "selector": ".skip-link",
            "source": "apps/web/src/app/private-layout.component.html",
            "relatedFiles": ["apps/site/src/app/app.component.html"],
            "consumers": ["public layout", "private layout"],
            "purpose": "Keyboard skip to main content.",
            "existingImplementation": "Anchor shown on focus.",
            "sharedDependencies": [],
            "applicableStates": ["focused"],
            "deficiencies": "Must remain visible on focus after restyle.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Shared.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shell.app-switcher",
            "name": "App switcher",
            "kind": "navigation",
            "app": "shell",
            "selector": ".app-switcher__bar",
            "source": "apps/web/src/app/private-layout.component.html",
            "relatedFiles": ["apps/web/src/app/private-layout.component.css"],
            "consumers": ["private layout"],
            "purpose": "Desktop app links; mobile current-app button, app pills, section picker.",
            "existingImplementation": "Custom nav, native select for Sections in, ui-icon grid/chevron.",
            "sharedDependencies": ["ui-icon", "native select"],
            "applicableStates": ["expanded", "collapsed", "current"],
            "deficiencies": "Settings mobile label becomes Apps.",
            "mobileBehavior": "Primary mobile navigation.",
            "visualConsistency": "Plain pills.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shell.account-menu",
            "name": "Account menu",
            "kind": "overlay",
            "app": "shell",
            "selector": "#user-dropdown",
            "source": "apps/web/src/app/private-layout.component.html",
            "relatedFiles": ["packages/ui/src/user-menu-content.ts"],
            "consumers": ["private layout"],
            "purpose": "Settings, admin, feature actions, sign out.",
            "existingImplementation": "Custom popover, not ui-menu.",
            "sharedDependencies": ["native .btn"],
            "applicableStates": ["open", "admin", "signed-in"],
            "deficiencies": "Two-item popover is visually plain; not the shared menu.",
            "mobileBehavior": "Fits header.",
            "visualConsistency": "Local.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shell.session-ended",
            "name": "Session ended",
            "kind": "feedback",
            "app": "shell",
            "selector": "ui-state expired",
            "source": "apps/web/src/app/private-layout.component.html",
            "relatedFiles": [],
            "consumers": ["private layout"],
            "purpose": "Recovery when the session cookie is gone.",
            "existingImplementation": "ui-state expired with sign-in next.",
            "sharedDependencies": ["ui-state"],
            "applicableStates": ["expired"],
            "deficiencies": "None beyond shared state styling.",
            "mobileBehavior": "Page.",
            "visualConsistency": "Shared state.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "site.public-404",
            "name": "Unknown URL JSON 404",
            "kind": "error",
            "app": "server",
            "selector": None,
            "source": "apps/server/main.py",
            "relatedFiles": [],
            "consumers": ["unknown public paths"],
            "purpose": "Catch-all not found response.",
            "existingImplementation": "JSON {detail: Not found} with browser pretty-print; no site chrome.",
            "sharedDependencies": [],
            "applicableStates": ["error"],
            "deficiencies": "Weakest public screen; no recovery link or layout.",
            "mobileBehavior": "Raw JSON.",
            "visualConsistency": "None.",
            "migrationStatus": "replace",
            "legacy": False,
        },
        {
            "id": "shared.css-tokens",
            "name": "Design tokens",
            "kind": "foundation",
            "app": "shared-ui",
            "selector": None,
            "source": "packages/ui/tokens.css",
            "relatedFiles": ["packages/ui/kit.css", "packages/ui/controls.css", "apps/web/src/styles.css"],
            "consumers": ["entire suite"],
            "purpose": "Coastal color, type, space, radius, focus, and native control utilities.",
            "existingImplementation": "CSS custom properties plus .btn/.vivek-nav kit.",
            "sharedDependencies": [],
            "applicableStates": ["light", "dark", "system"],
            "deficiencies": "Craft is uneven even when tokens match.",
            "mobileBehavior": "Tokens are viewport-agnostic; kit nav wraps.",
            "visualConsistency": "The shared identity.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shared.native-btn",
            "name": "Native button utilities",
            "kind": "control",
            "app": "shared-ui",
            "selector": ".btn",
            "source": "packages/ui/controls.css",
            "relatedFiles": [],
            "consumers": ["shell search/account", "health unlock links", "many templates"],
            "purpose": "Native button/link styling parallel to ui-button.",
            "existingImplementation": "44px min targets, primary/ghost variants.",
            "sharedDependencies": [],
            "applicableStates": ["disabled", "focus"],
            "deficiencies": "Two button systems.",
            "mobileBehavior": "44px targets.",
            "visualConsistency": "Matches ui-button intent.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shared.native-date",
            "name": "Native date inputs",
            "kind": "control",
            "app": "shared-ui",
            "selector": "input[type=date]",
            "source": "packages/ui/controls.css",
            "relatedFiles": [],
            "consumers": ["finance", "travel", "media", "pixels", "health", "world study"],
            "purpose": "Civil date entry. There is no shared date-picker component.",
            "existingImplementation": "Browser native date control, sometimes wrapped in ui-input or ui-field.",
            "sharedDependencies": ["ui-input", "ui-field"],
            "applicableStates": ["disabled", "invalid", "required"],
            "deficiencies": "Inconsistent wrapping and labeling across apps.",
            "mobileBehavior": "OS date picker.",
            "visualConsistency": "Native chrome varies by browser.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "shared.chart-theme",
            "name": "Chart theme",
            "kind": "chart",
            "app": "shared-ui",
            "selector": None,
            "source": "packages/ui/src/chart-theme.ts",
            "relatedFiles": ["apps/finance/frontend/src/app/utils/chart-options.ts"],
            "consumers": ["finance charts", "projection"],
            "purpose": "Shared Chart.js palette, tooltip, legend, and scales.",
            "existingImplementation": "Token-derived colors; design guide forbids hover-only meaning.",
            "sharedDependencies": ["Chart.js"],
            "applicableStates": ["empty", "ready"],
            "deficiencies": "Home chart well can render empty.",
            "mobileBehavior": "Canvas must resize.",
            "visualConsistency": "Finance charts.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shared.ui-menu-item",
            "name": "Menu item directive",
            "kind": "control",
            "app": "shared-ui",
            "selector": "[uiMenuItem]",
            "source": "packages/ui/src/ui-menu/ui-menu-item.directive.ts",
            "relatedFiles": [],
            "consumers": ["ui-menu callers"],
            "purpose": "Marks menu items for keyboard roving.",
            "existingImplementation": "Attribute directive.",
            "sharedDependencies": ["ui-menu"],
            "applicableStates": ["focused", "disabled"],
            "deficiencies": "None noted.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Menu.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "shared.return-link",
            "name": "Return link directive",
            "kind": "navigation",
            "app": "shared-ui",
            "selector": "a[uiReturnLink]",
            "source": "packages/ui/src/ui-page-header/return-link.directive.ts",
            "relatedFiles": ["packages/ui/src/return-context.ts"],
            "consumers": ["settings", "page headers"],
            "purpose": "Owner-bound return navigation.",
            "existingImplementation": "Directive plus ReturnContext.",
            "sharedDependencies": [],
            "applicableStates": ["fallback"],
            "deficiencies": "Must keep allowlisted vault destinations.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Text link.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "shared.ui-field-control",
            "name": "Field control directive",
            "kind": "control",
            "app": "shared-ui",
            "selector": "[uiFieldControl]",
            "source": "packages/ui/src/ui-field/ui-field.component.ts",
            "relatedFiles": [],
            "consumers": ["ui-field projected inputs"],
            "purpose": "Lets ui-field set aria-invalid on the inner control.",
            "existingImplementation": "Attribute directive.",
            "sharedDependencies": ["ui-field"],
            "applicableStates": ["invalid"],
            "deficiencies": "Unused where native inputs skip ui-field.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Field.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "town.health-linked-focus",
            "name": "Health linked focus",
            "kind": "control",
            "app": "town",
            "selector": "[appHealthLinkedFocus]",
            "source": "apps/web/src/app/town/health/health-room.component.ts",
            "relatedFiles": [],
            "consumers": ["health room deep links"],
            "purpose": "Move focus to a deep-linked health row.",
            "existingImplementation": "Directive in health-room.component.ts.",
            "sharedDependencies": [],
            "applicableStates": ["focused"],
            "deficiencies": "None visual.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Focus ring.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "town.building-sprites",
            "name": "Town building sprites",
            "kind": "illustration",
            "app": "town",
            "selector": None,
            "source": "apps/web/public/town/",
            "relatedFiles": ["apps/web/src/app/town/town-sprites.ts"],
            "consumers": ["town lots", "hub town card"],
            "purpose": "29 staged building/lot SVGs including locked clinic/gym/treasury.",
            "existingImplementation": "Static SVGs at /town/{id}.svg.",
            "sharedDependencies": [],
            "applicableStates": ["stage-1", "stage-2", "stage-3", "locked", "empty"],
            "deficiencies": "Locked sprites read washed out.",
            "mobileBehavior": "Scale with map.",
            "visualConsistency": "Town illustration language.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "town.room-illustrations",
            "name": "Town room illustrations",
            "kind": "illustration",
            "app": "town",
            "selector": None,
            "source": "apps/web/public/town/home/",
            "relatedFiles": [
                "apps/web/public/town/library/",
                "apps/web/public/town/hall/",
                "apps/web/public/town/exterior/",
                "apps/web/src/app/town/library-room.scene.ts",
            ],
            "consumers": ["home", "library", "hall", "exterior"],
            "purpose": "Isometric room and coast SVGs.",
            "existingImplementation": "Static SVG scenes plus y-down frame helpers.",
            "sharedDependencies": [],
            "applicableStates": ["day", "night via CSS"],
            "deficiencies": "Duplicate room titles sit beside strong art.",
            "mobileBehavior": "Pan/zoom scenes.",
            "visualConsistency": "Strongest illustration system.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "town.cosmetics",
            "name": "Home cosmetics",
            "kind": "illustration",
            "app": "town",
            "selector": None,
            "source": "apps/web/public/town/cosmetics/",
            "relatedFiles": ["apps/web/src/app/town/cosmetic-catalog.ts"],
            "consumers": ["home rooms", "workshop"],
            "purpose": "Day/night furniture and decor SVGs.",
            "existingImplementation": "Paired day/night SVG files.",
            "sharedDependencies": [],
            "applicableStates": ["day", "night"],
            "deficiencies": "Catalog UI is quieter than the art.",
            "mobileBehavior": "Scene scale.",
            "visualConsistency": "Town.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "world.legacy-sprites",
            "name": "Legacy World sprites",
            "kind": "illustration",
            "app": "world",
            "selector": None,
            "source": "apps/web/public/world/",
            "relatedFiles": ["apps/web/src/app/platform/legacy-world.guard.ts"],
            "consumers": ["keepsake biomeFor / leftover assets"],
            "purpose": "Former standalone World map sprites. /town/world now redirects.",
            "existingImplementation": "SVG files remain; no World renderer mounts.",
            "sharedDependencies": [],
            "applicableStates": ["legacy"],
            "deficiencies": "Orphan illustration set; confirm remaining consumers before restyle.",
            "mobileBehavior": "Not a live page.",
            "visualConsistency": "Legacy World.",
            "migrationStatus": "unknown",
            "legacy": True,
        },
        {
            "id": "world.legacy-redirect",
            "name": "Legacy World redirect",
            "kind": "legacy",
            "app": "world",
            "selector": None,
            "source": "apps/web/src/app/platform/legacy-world.guard.ts",
            "relatedFiles": ["apps/web/src/app/routes.ts"],
            "consumers": ["/town/world"],
            "purpose": "Send World bookmarks to Pixels day or Town.",
            "existingImplementation": "Guard redirect; no page chrome.",
            "sharedDependencies": [],
            "applicableStates": ["redirect"],
            "deficiencies": "Users never see a World page.",
            "mobileBehavior": "Redirect.",
            "visualConsistency": "N/A.",
            "migrationStatus": "unknown",
            "legacy": True,
        },
        {
            "id": "travel.leaflet-css",
            "name": "Leaflet vendor chrome",
            "kind": "canvas",
            "app": "travel",
            "selector": None,
            "source": "apps/travel/frontend/vendor/leaflet.css",
            "relatedFiles": ["apps/travel/frontend/src/map.component.ts"],
            "consumers": ["travel map"],
            "purpose": "Third-party map controls and tiles.",
            "existingImplementation": "Vendored Leaflet CSS with dark-mode overrides in the map component.",
            "sharedDependencies": ["Leaflet"],
            "applicableStates": ["loading", "ready", "dark"],
            "deficiencies": "Vendor chrome vs suite controls.",
            "mobileBehavior": "Map controls must stay tappable.",
            "visualConsistency": "Third-party.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "finance.tutorial-dialog",
            "name": "Finance tutorial",
            "kind": "overlay",
            "app": "finance",
            "selector": "ui-dialog tutorial",
            "source": "apps/finance/frontend/src/app/core/layout/main-layout.component.html",
            "relatedFiles": [],
            "consumers": ["finance layout"],
            "purpose": "How Finance works guide.",
            "existingImplementation": "ui-dialog with numbered steps.",
            "sharedDependencies": ["ui-dialog", "ui-icon"],
            "applicableStates": ["open"],
            "deficiencies": "Plain modal.",
            "mobileBehavior": "Wide dialog.",
            "visualConsistency": "Shared dialog.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "finance.offline-banners",
            "name": "Finance status banners",
            "kind": "feedback",
            "app": "finance",
            "selector": ".api-banner",
            "source": "apps/finance/frontend/src/app/core/layout/main-layout.component.html",
            "relatedFiles": [],
            "consumers": ["finance layout"],
            "purpose": "API offline, price preference, and market refresh notices.",
            "existingImplementation": "ui-card banners with retry.",
            "sharedDependencies": ["ui-card", "ui-button", "ui-icon"],
            "applicableStates": ["offline", "partial", "failed", "retrying"],
            "deficiencies": "Stacked banners consume vertical space.",
            "mobileBehavior": "Full width.",
            "visualConsistency": "Finance.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "finance.activity-editor",
            "name": "Transaction editor dialog",
            "kind": "overlay",
            "app": "finance",
            "selector": None,
            "source": "apps/finance/frontend/src/app/transactions/transactions.component.html",
            "relatedFiles": [],
            "consumers": ["activity", "calendar add", "quick add"],
            "purpose": "Add/edit a ledger row, including trip link.",
            "existingImplementation": "In-page dialog markup inside Activity.",
            "sharedDependencies": ["native date", "native inputs"],
            "applicableStates": ["invalid", "saving", "trip-load-error"],
            "deficiencies": "Plain modal; many native fields.",
            "mobileBehavior": "Dialog scroll.",
            "visualConsistency": "Finance form.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "pixels.day-route-without-tab",
            "name": "Pixels Day route",
            "kind": "page",
            "app": "pixels",
            "selector": None,
            "source": "apps/web/src/app/pixels/pixels.routes.ts",
            "relatedFiles": ["apps/web/src/app/pixels/pixels-shell.component.html"],
            "consumers": ["/pixels/day"],
            "purpose": "Day view exists as a route without a shell tab.",
            "existingImplementation": "Shell tabs: Year, Life, Photos, Birthday.",
            "sharedDependencies": [],
            "applicableStates": ["ready"],
            "deficiencies": "Day is easy to miss from the tab strip.",
            "mobileBehavior": "Same.",
            "visualConsistency": "Pixels.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "settings.travel-embedded",
            "name": "Travel settings presentations",
            "kind": "page",
            "app": "settings",
            "selector": "travel-settings",
            "source": "apps/travel/frontend/src/settings.component.ts",
            "relatedFiles": ["apps/web/src/app/settings/settings.registry.ts"],
            "consumers": ["/settings/travel", "/settings/connections", "/travel/settings"],
            "purpose": "One editor, three presentations.",
            "existingImplementation": "presentation page|embedded|connection.",
            "sharedDependencies": [],
            "applicableStates": ["dirty", "saving"],
            "deficiencies": "Must keep draft mounted across Settings.",
            "mobileBehavior": "Form.",
            "visualConsistency": "Settings.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "proposed.garage-preview",
            "name": "Garage design preview",
            "kind": "proposed",
            "app": "proposed",
            "selector": None,
            "source": "planning/garage/preview.html",
            "relatedFiles": [],
            "consumers": ["local preview only"],
            "purpose": "Untracked Garage proposal preview. Not a shipping route.",
            "existingImplementation": "Standalone HTML using coastal tokens.",
            "sharedDependencies": [],
            "applicableStates": ["preview"],
            "deficiencies": "Not product UI; do not treat as coverage of a live screen.",
            "mobileBehavior": "Preview only.",
            "visualConsistency": "Token-aligned mock.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "packages.browser",
            "name": "Browser utilities",
            "kind": "non-ui",
            "app": "shared-browser",
            "selector": None,
            "source": "packages/browser/src/index.ts",
            "relatedFiles": [],
            "consumers": ["date/money formatting in UI"],
            "purpose": "No user-facing components. Date, money, CSV, crypto helpers.",
            "existingImplementation": "Pure functions.",
            "sharedDependencies": [],
            "applicableStates": [],
            "deficiencies": "None as UI.",
            "mobileBehavior": "N/A.",
            "visualConsistency": "N/A.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "packages.auth",
            "name": "Auth utilities",
            "kind": "non-ui",
            "app": "shared-auth",
            "selector": None,
            "source": "packages/auth/src/index.ts",
            "relatedFiles": ["packages/auth/src/username.ts"],
            "consumers": ["login", "signup", "username change"],
            "purpose": "No user-facing components. Signing keys and username rules.",
            "existingImplementation": "Crypto helpers.",
            "sharedDependencies": [],
            "applicableStates": [],
            "deficiencies": "None as UI.",
            "mobileBehavior": "N/A.",
            "visualConsistency": "N/A.",
            "migrationStatus": "unknown",
            "legacy": False,
        },
        {
            "id": "site.theme-control",
            "name": "Public theme control",
            "kind": "control",
            "app": "site",
            "selector": ".vivek-nav__theme",
            "source": "apps/site/src/app/app.component.html",
            "relatedFiles": ["packages/ui/kit.css"],
            "consumers": ["public pages"],
            "purpose": "System/Light/Dark on the public header.",
            "existingImplementation": "Three pressed buttons.",
            "sharedDependencies": [],
            "applicableStates": ["system", "light", "dark"],
            "deficiencies": "Private theme lives in Settings Appearance instead.",
            "mobileBehavior": "Stays in header.",
            "visualConsistency": "Public kit.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
        {
            "id": "hub.agenda-route",
            "name": "Hub agenda route",
            "kind": "page",
            "app": "hub",
            "selector": "app-hub",
            "source": "apps/web/src/app/routes.ts",
            "relatedFiles": ["apps/web/src/app/hub/hub.component.html"],
            "consumers": ["/hub/agenda"],
            "purpose": "Expanded Up next / month agenda; Hub stays alive.",
            "existingImplementation": "Child route with empty children; Hub reads the URL.",
            "sharedDependencies": [],
            "applicableStates": ["empty", "filtered"],
            "deficiencies": "Month grid is sparse versus Finance Calendar.",
            "mobileBehavior": "Agenda only.",
            "visualConsistency": "Hub.",
            "migrationStatus": "restyle",
            "legacy": False,
        },
    ]
    return extras


def main() -> None:
    corpus = load_corpus()
    components = angular_records(corpus)
    extras = extra_records()
    records = components + extras
    records.sort(key=lambda r: (r["app"], r["id"]))

    by_app = Counter(r["app"] for r in records)
    by_kind = Counter(r["kind"] for r in records)
    by_migration = Counter(r["migrationStatus"] for r in records)
    angular_sources = sorted({r["source"] for r in components})

    uncovered = [
        "Public unknown URLs render JSON without site chrome.",
        "Admin /hub/admin was not visually captured with a non-admin synthetic user.",
        "Loading skeletons were not held long enough for dedicated screenshots.",
        "Live Immich, Obsidian, TMDB/RAWG artwork, and FlightAware were disconnected in the e2e harness.",
        "Health Clinic/Gym interiors need a vault; locked states were the reachable capture.",
        "No shared date-picker; native date inputs vary by browser.",
        "Two button systems: ui-button and native .btn.",
        "Account menu and app switcher are custom overlays, not ui-menu.",
        "Legacy World sprites remain after the renderer was removed.",
        "planning/garage/preview.html is proposed, not shipping UI.",
        "packages/browser and packages/auth have no visual components.",
        "Finance Activity nested editors live inside page templates rather than separate component files.",
        "Media Now layout and artwork fallbacks are known visual failures.",
        "Town Quests/Residents abandon the illustration language.",
    ]

    payload = {
        "schemaVersion": 1,
        "generatedAt": "2026-12-25",
        "repository": str(ROOT),
        "purpose": "Complete user-facing component inventory for a later redesign. Not a redesign.",
        "summary": {
            "componentCount": len(records),
            "angularComponentRecords": len(components),
            "extraSurfaceRecords": len(extras),
            "angularSourceFiles": len(angular_sources),
            "countsByApp": dict(sorted(by_app.items())),
            "countsByKind": dict(sorted(by_kind.items())),
            "countsByMigrationStatus": dict(sorted(by_migration.items())),
            "appsCovered": sorted(by_app),
            "uncoveredRisks": uncovered,
            "generationNotes": [
                "Angular records come from every production @Component in apps/* and packages/ui, including multi-component files.",
                "Consumers are template/class references in production HTML/TS, plus route notes where known.",
                "applicableStates are detected from source keywords and may over-include; treat as a checklist, not a screenshot proof.",
                "migrationStatus defaults to unknown or restyle; replace is used only for the undesigned public 404.",
                "02-visual-audit.md was left in place; the next visual audit should write 03-visual-audit.md.",
                "No production files were changed.",
            ],
        },
        "components": records,
        "routes": {
            "public": ["/", "/home", "/work", "/about", "/secrets"],
            "auth": ["/auth/login", "/auth/signup"],
            "hub": ["/hub", "/hub/agenda", "/hub/admin"],
            "finance": [
                "/finance",
                "/finance/have",
                "/finance/have?t=holdings",
                "/finance/have?t=hall",
                "/finance/have?t=gallery",
                "/finance/have?t=study",
                "/finance/spending",
                "/finance/spending?t=calendar",
                "/finance/imports",
                "/finance/bills",
                "/finance/pay",
                "/finance/planning",
                "/finance/planning/retirement",
                "/finance/planning/simulation",
                "/finance/planning/savings",
                "/finance/planning/debt",
                "/finance/planning/projection",
                "/finance/planning/research",
                "/finance/vault/setup",
                "/finance/vault/unlock",
                "/finance/embed",
            ],
            "travel": [
                "/travel",
                "/travel/terminal",
                "/travel/trips/new",
                "/travel/trips/:id",
                "/travel/memories",
                "/travel/pto",
                "/travel/calendar",
                "/travel/settings",
            ],
            "media": [
                "/media",
                "/media/library",
                "/media/search",
                "/media/add",
                "/media/calendar",
                "/media/item/:id",
                "/media/item/:id/discography",
            ],
            "town": [
                "/town",
                "/town/home/:room",
                "/town/library",
                "/town/library/study",
                "/town/hall",
                "/town/hall/journal",
                "/town/quests",
                "/town/residents",
                "/town/discoveries",
                "/town/workshop",
                "/town/keepsakes",
                "/town/memory",
                "/town/rhythm",
                "/town/clinic",
                "/town/gym",
                "/town/review",
                "/town/world",
            ],
            "pixels": ["/pixels", "/pixels/life", "/pixels/photos", "/pixels/day"],
            "settings": [
                "/settings",
                "/settings/account",
                "/settings/profile",
                "/settings/appearance",
                "/settings/game",
                "/settings/finance",
                "/settings/keys",
                "/settings/calendars",
                "/settings/photos",
                "/settings/notes",
                "/settings/travel",
                "/settings/connections",
            ],
        },
    }
    OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT} records={len(records)} angular={len(components)} extras={len(extras)}")
    print("by_app", dict(by_app))


if __name__ == "__main__":
    main()
