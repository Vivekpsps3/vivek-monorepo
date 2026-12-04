"""Synthetic vault reads. One optional test reads the owner directory and does not write."""

import hashlib
import logging
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from apps.server import note_connection as notes
from apps.server.auth import Principal, require_principal
from apps.server.database import open_database
from apps.server.identity.models import User
from apps.server.main import Dependencies, Settings, create_app
from apps.server.migrations import adopt_or_upgrade

OWNER_VAULT = Path("/home/vivek/Deployments/obsidian-vault")
SECRET = "must not be excerpted"
OUTSIDE = "outside-vault-marker"
LINKED = "linked-dir-marker"
TAIL = "TAILMARKER-not-excerpted"
PROBE = "/api/notes/vault/probe"
READ = "/api/notes/vault/read"
DAY = "/api/notes/vault/day"


def _fingerprint(root: Path) -> list[tuple[str, int, int, int, str | None]]:
    rows: list[tuple[str, int, int, int, str | None]] = []
    for path in sorted(root.rglob("*"), key=lambda item: item.as_posix()):
        stat = path.lstat()
        digest = None
        if path.is_file() and not path.is_symlink():
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
        rows.append(
            (str(path.relative_to(root)), stat.st_mode, stat.st_mtime_ns, stat.st_size, digest)
        )
    return rows


def _tree(tmp_path: Path) -> Path:
    vault = tmp_path / "vault-note-02"
    (vault / "Daily Notes").mkdir(parents=True)
    (vault / "notes").mkdir()
    (vault / "Excluded").mkdir()
    (vault / ".obsidian").mkdir()
    (vault / "Daily Notes" / "2026-12-04.md").write_text(
        "# 2026-12-04\n\nSynthetic daily note for the local vault. This is not a personal journal.\n",
        encoding="utf-8",
    )
    (vault / "notes" / "trip.md").write_text(
        "---\ndate: 2026-12-03\n---\n\n# Trip\n\nSynthetic note with one date property.\n",
        encoding="utf-8",
    )
    (vault / "Excluded" / "secret.md").write_text(
        f"This file is in the excluded folder and {SECRET}.\n", encoding="utf-8"
    )
    (vault / ".obsidian" / "app.json").write_text(
        '{"vaultName":"obsidian-vault"}\n', encoding="utf-8"
    )
    (vault / "notes" / ".hidden.md").write_text("dot-marker\n", encoding="utf-8")
    (vault / "Excluded.md").write_text(
        "# Kept\n\nA file named Excluded is not the Excluded folder.\n", encoding="utf-8"
    )
    (vault / "notes" / "markup.md").write_text(
        "# <script>alert(1)</script>\n\n"
        "Please [click](javascript:alert(1)) ![x](javascript:alert(2)) [[Hidden|Shown]]\n"
        "<iframe src='https://evil.test'></iframe>\n"
        "<img src=x onerror=alert(1)>\n",
        encoding="utf-8",
    )
    outside = tmp_path / "outside.md"
    outside.write_text(OUTSIDE + "\n", encoding="utf-8")
    (vault / "notes" / "link.md").symlink_to(outside)
    linked = tmp_path / "linked"
    linked.mkdir()
    (linked / "secret.md").write_text(LINKED + "\n", encoding="utf-8")
    (vault / "alias").symlink_to(linked, target_is_directory=True)
    (vault / "notes" / "huge.md").write_text("A" * (notes.MAX_BYTES + 50) + TAIL, encoding="utf-8")
    return vault


@pytest.fixture
def client(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'notes.db'}"
    adopt_or_upgrade(url)
    database = open_database(url)
    with database.sessionmaker.begin() as db:
        db.add(User(id=1, email="notes@example.test", display_name="Notes"))
    app = create_app(
        Settings(url, "test", tmp_path),
        Dependencies(
            database=database,
            principal=Principal(1, "notes", "Notes"),
            check_schema=False,
            check_frontend=False,
        ),
    )
    with TestClient(app, base_url="https://app.example.test") as test_client:
        yield test_client, database, tmp_path / "notes.db"
    database.engine.dispose()


def _post(test_client: TestClient, url: str, path: str, **extra: object):
    return test_client.post(url, json={"path": path, **extra})


def test_selected_notes_drop_excluded_markup_and_outside_files(client, monkeypatch):
    test_client, _, database_path = client
    vault = _tree(client_tmp(test_client, database_path))
    opened: list[int] = []
    real_open = os.open

    def spy(path, flags, *args, **kwargs):
        text = os.fsdecode(path) if isinstance(path, (bytes, bytearray)) else str(path)
        if text.startswith(str(vault)):
            opened.append(flags)
            assert flags & os.O_NOFOLLOW
            assert flags & (os.O_WRONLY | os.O_RDWR | os.O_APPEND) == 0
        return real_open(path, flags, *args, **kwargs)

    monkeypatch.setattr(notes.os, "open", spy)
    before = _fingerprint(vault)
    probe = _post(test_client, PROBE, str(vault))
    assert probe.status_code == 200
    assert probe.headers["cache-control"] == "no-store, private"
    assert probe.json() == {"state": "connected"}
    assert SECRET not in probe.text
    assert "Synthetic daily note" not in probe.text
    assert str(vault) not in probe.text
    read = _post(test_client, READ, str(vault))
    assert read.status_code == 200
    body = read.json()
    assert body["state"] == "ready"
    assert body["excluded"] is True
    assert body["truncated"] is False
    by_id = {note["id"]: note for note in body["notes"]}
    assert set(by_id) == {
        "Daily Notes/2026-12-04.md",
        "notes/trip.md",
        "Excluded.md",
        "notes/markup.md",
        "notes/huge.md",
    }
    assert by_id["Daily Notes/2026-12-04.md"]["title"] == "2026-12-04"
    assert by_id["Daily Notes/2026-12-04.md"]["excerpt"] == (
        "Synthetic daily note for the local vault. This is not a personal journal."
    )
    assert by_id["notes/trip.md"]["title"] == "Trip"
    assert by_id["notes/trip.md"]["excerpt"] == "Synthetic note with one date property."
    assert by_id["notes/markup.md"]["title"] == "markup"
    assert "Shown" in by_id["notes/markup.md"]["excerpt"]
    assert "click" in by_id["notes/markup.md"]["excerpt"]
    assert by_id["Excluded.md"]["title"] == "Kept"
    assert TAIL not in by_id["notes/huge.md"]["excerpt"]
    assert "[[" not in by_id["notes/markup.md"]["excerpt"]
    assert "]]" not in by_id["notes/markup.md"]["excerpt"]
    assert by_id["Daily Notes/2026-12-04.md"]["dates"] == []
    assert by_id["notes/trip.md"]["dates"] == [{"day": "2026-12-03", "source": "frontmatter"}]
    assert "2026-12-03" not in by_id["notes/trip.md"]["excerpt"]
    assert "2026-12-03" not in by_id["notes/trip.md"]["title"]
    rendered = read.text
    for marker in (
        SECRET,
        OUTSIDE,
        LINKED,
        TAIL,
        "dot-marker",
        "vaultName",
        "javascript",
        "<",
        "onerror",
    ):
        assert marker not in rendered
    for note in body["notes"]:
        assert set(note) == {"id", "identity", "title", "excerpt", "dates"}
        assert note["identity"].count(":") == 1
        assert note["identity"].replace(":", "").isdigit()
    assert "date" not in body
    assert "mtime" not in rendered
    dated = _post(test_client, READ, str(vault), daily="Daily Notes").json()
    dated_by = {note["id"]: note for note in dated["notes"]}
    assert dated_by["Daily Notes/2026-12-04.md"]["dates"] == [
        {"day": "2026-12-04", "source": "daily-filename"}
    ]
    assert dated_by["notes/trip.md"]["dates"] == [{"day": "2026-12-03", "source": "frontmatter"}]
    assert (
        dated_by["Daily Notes/2026-12-04.md"]["identity"]
        == by_id["Daily Notes/2026-12-04.md"]["identity"]
    )
    assert before == _fingerprint(vault)
    assert opened
    assert b"vault-note-02" not in database_path.read_bytes()
    assert SECRET.encode() not in database_path.read_bytes()


def client_tmp(test_client: TestClient, database_path: Path) -> Path:
    del test_client
    return database_path.parent


def test_bad_paths_do_not_list_or_create(client, monkeypatch, tmp_path):
    test_client, _, _ = client
    listed: list[str] = []
    real_list = os.listdir

    def spy(path):
        listed.append(str(path))
        return real_list(path)

    monkeypatch.setattr(notes.os, "listdir", spy)
    missing = tmp_path / "missing-vault"
    shallow = test_client.post(PROBE, json={"path": "/tmp"})
    assert shallow.status_code == 200
    assert shallow.json() == {"state": "invalid"}
    assert "/tmp" not in listed
    absent = _post(test_client, READ, str(missing))
    assert absent.json()["state"] == "missing"
    assert absent.json()["notes"] == []
    assert not missing.exists()
    relative = test_client.post(PROBE, json={"path": "not-a-root-9f3a"})
    assert relative.status_code == 422
    assert relative.json() == {"detail": notes.BAD_PATH}
    assert "not-a-root-9f3a" not in relative.text
    empty = test_client.post(PROBE, json={"path": "  "})
    assert empty.status_code == 422
    assert empty.json()["detail"] == notes.MISSING
    extra = test_client.post(PROBE, json={"path": str(tmp_path), "token": SECRET})
    assert extra.status_code == 422
    assert SECRET not in extra.text
    assert (
        test_client.post(
            PROBE, content=b"null", headers={"content-type": "application/json"}
        ).status_code
        == 422
    )
    file_path = tmp_path / "not-a-directory.md"
    file_path.write_text(SECRET, encoding="utf-8")
    invalid = _post(test_client, READ, str(file_path))
    assert invalid.json()["state"] == "invalid"
    assert SECRET not in invalid.text
    blocked = tmp_path / "blocked-vault"
    blocked.mkdir()
    blocked.chmod(0)
    try:
        denied = _post(test_client, PROBE, str(blocked))
        assert denied.json()["state"] == "unreadable"
        denied_read = _post(test_client, READ, str(blocked))
        assert denied_read.json()["state"] == "unreadable"
        assert denied_read.json()["notes"] == []
    finally:
        blocked.chmod(0o700)


def test_probe_releases_the_database_before_listing(client, monkeypatch, tmp_path):
    test_client, _, _ = client
    vault = tmp_path / "listed-vault"
    vault.mkdir()
    order: list[str] = []
    real_release = notes.release_for_provider_io
    real_list = os.listdir

    def release(db):
        order.append("release")
        real_release(db)

    def spy(path):
        if str(path) == str(vault):
            order.append("list")
        return real_list(path)

    monkeypatch.setattr(notes, "release_for_provider_io", release)
    monkeypatch.setattr(notes.os, "listdir", spy)
    assert _post(test_client, PROBE, str(vault)).json()["state"] == "connected"
    assert order[0] == "release"
    assert "list" in order


def test_read_truncates_the_note_list_without_writing(client, monkeypatch, tmp_path):
    test_client, _, _ = client
    vault = tmp_path / "many-notes"
    vault.mkdir()
    for index in range(3):
        (vault / f"n{index}.md").write_text(f"# N{index}\n\nBody {index}\n", encoding="utf-8")
    before = _fingerprint(vault)
    monkeypatch.setattr(notes, "MAX_NOTES", 1)
    body = _post(test_client, READ, str(vault)).json()
    assert body["truncated"] is True
    assert len(body["notes"]) == 1
    assert body["notes"][0]["id"] == "n0.md"
    assert before == _fingerprint(vault)


def test_logs_redact_path_and_excerpt(client, caplog, tmp_path):
    test_client, _, _ = client
    notes.redact_note_logs()
    vault = tmp_path / "logged-vault"
    vault.mkdir()
    (vault / "one.md").write_text("# Hello\n\nExcerpt body stays out of logs.\n", encoding="utf-8")
    caplog.set_level(logging.DEBUG)
    assert _post(test_client, READ, str(vault)).status_code == 200
    assert "Excerpt body stays out of logs." not in caplog.text
    assert "logged-vault" not in caplog.text
    record = logging.LogRecord(
        "apps.server.note_connection", logging.INFO, __file__, 1, "", (), None
    )
    record.msg = '{"path": "/secret/vault", "excerpt": "private body", "title": "private title"}'
    record.exc_info = (RuntimeError, RuntimeError('{"path": "/secret/vault"}'), None)
    assert notes.NoteSecretFilter().filter(record) is True
    rendered = record.getMessage() + (record.exc_text or "")
    assert "/secret/vault" not in rendered
    assert "private body" not in rendered
    assert "private title" not in rendered
    assert "[redacted]" in rendered


def test_unauthenticated_read_is_rejected(client, tmp_path):
    test_client, _, _ = client
    test_client.app.dependency_overrides.pop(require_principal)
    vault = tmp_path / "closed-vault"
    vault.mkdir()
    (vault / "one.md").write_text(SECRET, encoding="utf-8")
    denied = _post(test_client, READ, str(vault))
    assert denied.status_code == 401
    assert SECRET not in denied.text
    assert "closed-vault" not in denied.text


def test_database_rows_do_not_gain_a_note_table(client, tmp_path):
    test_client, database, _ = client

    def names() -> set[str]:
        with database.engine.connect() as connection:
            return {row[0] for row in connection.execute(text("SELECT name FROM sqlite_master"))}

    before = names()
    vault = tmp_path / "schema-vault"
    vault.mkdir()
    (vault / "one.md").write_text("# Hello\n\nBody.\n", encoding="utf-8")
    assert _post(test_client, PROBE, str(vault)).status_code == 200
    assert _post(test_client, READ, str(vault)).status_code == 200
    after = names()
    assert after == before
    for invented in ("obsidian_notes", "note_connections", "note_excerpts"):
        assert invented not in after


@pytest.mark.skipif(not OWNER_VAULT.is_dir(), reason="owner vault is not on this host")
def test_owner_vault_is_read_only(client, monkeypatch, caplog):
    test_client, _, database_path = client
    opened: list[int] = []
    real_open = os.open

    def spy(path, flags, *args, **kwargs):
        text = os.fsdecode(path) if isinstance(path, (bytes, bytearray)) else str(path)
        if text.startswith(str(OWNER_VAULT)):
            opened.append(flags)
            assert flags & os.O_NOFOLLOW
            assert flags & (os.O_WRONLY | os.O_RDWR | os.O_APPEND) == 0
        return real_open(path, flags, *args, **kwargs)

    monkeypatch.setattr(notes.os, "open", spy)
    before = _fingerprint(OWNER_VAULT)
    caplog.set_level(logging.DEBUG)
    probe = _post(test_client, PROBE, str(OWNER_VAULT))
    read = _post(test_client, READ, str(OWNER_VAULT))
    assert probe.json() == {"state": "connected"}
    body = read.json()
    by_id = {note["id"]: note for note in body["notes"]}
    assert set(by_id) == {"Daily Notes/2026-12-04.md", "notes/trip.md"}
    assert by_id["notes/trip.md"]["title"] == "Trip"
    assert by_id["Daily Notes/2026-12-04.md"]["title"] == "2026-12-04"
    assert by_id["Daily Notes/2026-12-04.md"]["dates"] == []
    assert by_id["notes/trip.md"]["dates"] == [{"day": "2026-12-03", "source": "frontmatter"}]
    assert "2026-12-03" not in by_id["notes/trip.md"]["excerpt"]
    configured = _post(test_client, READ, str(OWNER_VAULT), daily="Daily Notes").json()
    configured_by = {note["id"]: note for note in configured["notes"]}
    assert configured_by["Daily Notes/2026-12-04.md"]["dates"] == [
        {"day": "2026-12-04", "source": "daily-filename"}
    ]
    assert configured_by["notes/trip.md"]["dates"] == [
        {"day": "2026-12-03", "source": "frontmatter"}
    ]
    assert configured_by["notes/trip.md"]["identity"] == by_id["notes/trip.md"]["identity"]
    present = _post(test_client, DAY, str(OWNER_VAULT), day="2026-12-03", daily="Daily Notes")
    assert [note["id"] for note in present.json()["notes"]] == ["notes/trip.md"]
    assert present.json()["created"] is False
    absent = _post(test_client, DAY, str(OWNER_VAULT), day="1999-01-01", daily="Daily Notes")
    assert absent.json() == {
        "state": "missing-note",
        "notes": [],
        "created": False,
        "truncated": False,
    }
    assert not (OWNER_VAULT / "Daily Notes" / "1999-01-01.md").exists()
    assert SECRET not in read.text
    assert SECRET not in present.text
    assert SECRET not in absent.text
    assert "vaultName" not in read.text
    assert "<" not in read.text
    assert "date" not in body
    assert "mtime" not in read.text
    assert body["excluded"] is True
    for note in body["notes"]:
        assert set(note) == {"id", "identity", "title", "excerpt", "dates"}
    assert before == _fingerprint(OWNER_VAULT)
    assert opened
    assert str(OWNER_VAULT).encode() not in database_path.read_bytes()
    assert SECRET.encode() not in database_path.read_bytes()
    assert SECRET not in caplog.text
    assert "Synthetic daily note" not in caplog.text
    assert str(OWNER_VAULT) not in caplog.text


def _dated_tree(tmp_path: Path) -> Path:
    vault = tmp_path / "vault-note-03"
    (vault / "Daily Notes").mkdir(parents=True)
    (vault / "notes").mkdir()
    (vault / "Excluded").mkdir()
    (vault / "Daily Notes" / "2024-03-10.md").write_text(
        "---\ndate: 2024-03-11\n---\n\n# Tenth\n\nBoth dates stay visible.\n",
        encoding="utf-8",
    )
    (vault / "notes" / "alpha.md").write_text(
        "---\ndate:\n  - 2024-03-10\n  - 2024-03-11\n---\n\n# Alpha\n\n"
        "See [[missing-page|the page]]. The meeting on 2024-03-12 is prose.\n",
        encoding="utf-8",
    )
    (vault / "notes" / "2024-03-10.md").write_text(
        "# 2024-03-10\n\nA filename outside the daily folder is not a date.\n",
        encoding="utf-8",
    )
    (vault / "2024-03-10.md").write_text(
        "# Root\n\nThe published vault-root default is not configured.\n",
        encoding="utf-8",
    )
    loose = vault / "notes" / "loose.md"
    loose.write_text(
        "---\nwhen: 2024-03-10T23:30:00\nzoned: 2024-03-10T23:30:00Z\n"
        'link: "[[2024-03-12]]"\n---\n\n# Loose\n\nNo modification date.\n',
        encoding="utf-8",
    )
    os.utime(loose, (1577836800, 1577836800))
    (vault / "Excluded" / "2024-03-12.md").write_text(
        f"---\ndate: 2024-03-12\n---\n\n{SECRET}\n",
        encoding="utf-8",
    )
    return vault


def _by_id(body: dict) -> dict:
    return {note["id"]: note for note in body["notes"]}


def test_rename_keeps_identity_and_a_missing_day_creates_nothing(client, monkeypatch, tmp_path):
    test_client, _, _ = client
    vault = _dated_tree(tmp_path)
    source = Path(notes.__file__).read_text(encoding="utf-8")
    assert "st_mtime" not in source
    assert "getmtime" not in source
    opened: list[str] = []
    real_open = os.open

    def spy(path, flags, *args, **kwargs):
        text = os.fsdecode(path) if isinstance(path, (bytes, bytearray)) else str(path)
        if text.startswith(str(vault)):
            opened.append(text)
            assert flags & os.O_NOFOLLOW
            assert flags & (os.O_WRONLY | os.O_RDWR | os.O_APPEND | os.O_CREAT) == 0
            assert "Excluded" not in text
        return real_open(path, flags, *args, **kwargs)

    monkeypatch.setattr(notes.os, "open", spy)
    plain = _by_id(_post(test_client, READ, str(vault)).json())
    assert plain["Daily Notes/2024-03-10.md"]["dates"] == [
        {"day": "2024-03-11", "source": "frontmatter"}
    ]
    assert plain["notes/2024-03-10.md"]["dates"] == []
    assert plain["2024-03-10.md"]["dates"] == []
    assert plain["notes/loose.md"]["dates"] == [{"day": "2024-03-10", "source": "frontmatter"}]
    assert "2020-01-01" not in str(plain["notes/loose.md"]["dates"])
    configured = _by_id(_post(test_client, READ, str(vault), daily="Daily Notes").json())
    assert configured["Daily Notes/2024-03-10.md"]["dates"] == [
        {"day": "2024-03-10", "source": "daily-filename"},
        {"day": "2024-03-11", "source": "frontmatter"},
    ]
    assert configured["notes/alpha.md"]["dates"] == [
        {"day": "2024-03-10", "source": "frontmatter"},
        {"day": "2024-03-11", "source": "frontmatter"},
    ]
    assert configured["notes/2024-03-10.md"]["dates"] == []
    assert configured["2024-03-10.md"]["dates"] == []
    assert "[[" not in configured["notes/alpha.md"]["excerpt"]
    assert "the page" in configured["notes/alpha.md"]["excerpt"]
    assert "2024-03-12" in configured["notes/alpha.md"]["excerpt"]
    assert all(item["day"] != "2024-03-12" for item in configured["notes/alpha.md"]["dates"])
    rooted = _by_id(_post(test_client, READ, str(vault), daily=".").json())
    assert rooted["2024-03-10.md"]["dates"] == [{"day": "2024-03-10", "source": "daily-filename"}]
    assert rooted["Daily Notes/2024-03-10.md"]["dates"] == [
        {"day": "2024-03-11", "source": "frontmatter"}
    ]
    identity = configured["notes/alpha.md"]["identity"]
    os.rename(vault / "notes" / "alpha.md", vault / "notes" / "beta.md")
    (vault / "notes" / "beta.md").write_text(
        "---\ndate:\n  - 2024-03-10\n  - 2024-03-11\n---\n\n# Renamed\n\n"
        "See [[missing-page|the page]].\n",
        encoding="utf-8",
    )
    renamed = _by_id(_post(test_client, READ, str(vault), daily="Daily Notes").json())
    assert "notes/alpha.md" not in renamed
    assert renamed["notes/beta.md"]["identity"] == identity
    assert renamed["notes/beta.md"]["title"] == "Renamed"
    assert renamed["notes/beta.md"]["dates"] == [
        {"day": "2024-03-10", "source": "frontmatter"},
        {"day": "2024-03-11", "source": "frontmatter"},
    ]
    assert "[[" not in renamed["notes/beta.md"]["excerpt"]
    day = _post(test_client, DAY, str(vault), day="2024-03-10", daily="Daily Notes").json()
    assert day["created"] is False
    assert day["state"] == "ready"
    ids = {note["id"] for note in day["notes"]}
    assert ids == {"Daily Notes/2024-03-10.md", "notes/beta.md", "notes/loose.md"}
    beta = next(note for note in day["notes"] if note["id"] == "notes/beta.md")
    assert beta["identity"] == identity
    assert beta["dates"] == renamed["notes/beta.md"]["dates"]
    before_missing = _fingerprint(vault)
    missing_path = vault / "Daily Notes" / "2024-03-12.md"
    assert not missing_path.exists()
    missing = _post(test_client, DAY, str(vault), day="2024-03-12", daily="Daily Notes")
    assert missing.json() == {
        "state": "missing-note",
        "notes": [],
        "created": False,
        "truncated": False,
    }
    assert not missing_path.exists()
    assert not (vault / "notes" / "alpha.md").exists()
    assert SECRET not in missing.text
    assert before_missing == _fingerprint(vault)
    assert (
        _post(test_client, DAY, str(vault), day="2023-02-29", daily="Daily Notes").status_code
        == 422
    )
    assert _post(test_client, DAY, str(vault), day="2024-02-31").status_code == 422
    assert _post(test_client, READ, str(vault), daily="../notes").status_code == 422
    assert not missing_path.exists()
    assert opened
    monkeypatch.setattr(notes, "MAX_NOTES", 1)
    incomplete = _post(test_client, DAY, str(vault), day="2024-03-11", daily="Daily Notes").json()
    assert incomplete["state"] == "incomplete"
    assert incomplete["created"] is False
    assert incomplete["notes"] == []
    assert incomplete["truncated"] is True
