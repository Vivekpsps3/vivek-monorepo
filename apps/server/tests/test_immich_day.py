"""Synthetic Immich day reads. The live photo server is not called."""

import logging
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs

import httpx
import pytest
from fastapi.testclient import TestClient

from apps.server import immich_connection as immich
from apps.server.auth import Principal, require_principal
from apps.server.database import open_database
from apps.server.identity.models import User
from apps.server.main import Dependencies, Settings, create_app
from apps.server.migrations import adopt_or_upgrade

SECRET = "synthetic-photo-key-photo03"
ORIGIN = "https://photos.synthetic.test"
DAY = "/api/photos/immich/day"
THUMB = "/api/photos/immich/thumbnail"
OWNER = "11111111-2222-4333-8444-555555555555"
PARTNER = "22222222-3333-4444-8555-666666666666"
JPEG = b"\xff\xd8\xff\xd9"


def _version(major=3, minor=3, patch=5):
    return httpx.Response(200, json={"major": major, "minor": minor, "patch": patch})


def _me():
    return httpx.Response(200, json={"id": OWNER, "email": "hidden@example.test"})


def row(asset_id, **overrides):
    base = {
        "id": asset_id,
        "ownerId": OWNER,
        "visibility": "timeline",
        "isTrashed": False,
        "fileCreatedAt": "2024-03-10T08:30:00.000Z",
        "localOffsetHours": -8,
    }
    base.update(overrides)
    return base


def columns(rows, **extra):
    payload = {
        "id": [item["id"] for item in rows],
        "ownerId": [item["ownerId"] for item in rows],
        "visibility": [item["visibility"] for item in rows],
        "isTrashed": [item["isTrashed"] for item in rows],
        "fileCreatedAt": [item["fileCreatedAt"] for item in rows],
        "localOffsetHours": [item["localOffsetHours"] for item in rows],
    }
    payload.update(extra)
    return payload


def eligible(index):
    local = datetime(2024, 3, 10, 0, 1, tzinfo=UTC) + timedelta(minutes=index)
    instant = local + timedelta(hours=8)
    return row(
        f"asset-{index:04d}",
        fileCreatedAt=instant.strftime("%Y-%m-%dT%H:%M:%S.000Z"),
    )


@pytest.fixture(autouse=True)
def isolate_immich(monkeypatch):
    monkeypatch.setenv("IMMICH_ALLOWED_ORIGINS", ORIGIN)
    monkeypatch.setattr(
        immich,
        "_transport",
        httpx.MockTransport(lambda request: (_ for _ in ()).throw(AssertionError("live immich"))),
    )
    yield


@pytest.fixture
def photos(tmp_path):
    url = f"sqlite:///{tmp_path / 'day.db'}"
    adopt_or_upgrade(url)
    database = open_database(url)
    with database.sessionmaker.begin() as db:
        db.add(User(id=1, email="one@example.test", display_name="One"))
    app = create_app(
        Settings(url, "test", tmp_path),
        Dependencies(
            database=database,
            principal=Principal(1, "one", "One"),
            check_schema=False,
            check_frontend=False,
        ),
    )
    with TestClient(app, base_url="https://app.example.test") as client:
        yield client
    database.engine.dispose()


def install(monkeypatch, bucket=None, version=_version, thumb=None, months=None):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        assert SECRET not in str(request.url)
        assert b"apiKey" not in request.url.query
        path = request.url.path
        if path == immich.VERSION_PATH:
            return version()
        if path == immich.ME_PATH:
            return _me()
        if path == immich.BUCKET_PATH:
            return httpx.Response(200, json=bucket)
        if path == immich.BUCKETS_PATH:
            return httpx.Response(200, json=months)
        if path.endswith("/thumbnail"):
            return (
                thumb(request)
                if thumb
                else httpx.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})
            )
        raise AssertionError(f"unexpected immich call {request.url}")

    monkeypatch.setattr(immich, "_transport", httpx.MockTransport(handler))
    return calls


def post_day(client, date="2024-03-10", cursor=None, **extra):
    body = {"origin": ORIGIN, "api_key": SECRET, "date": date, **extra}
    if cursor is not None:
        body["cursor"] = cursor
    return client.post(DAY, json=body)


def query_of(request):
    return parse_qs(request.url.query.decode())


def test_allowlist_and_bad_input_do_not_call_immich(photos, monkeypatch):
    monkeypatch.delenv("IMMICH_ALLOWED_ORIGINS", raising=False)
    denied = post_day(photos)
    assert denied.status_code == 422
    assert denied.json()["detail"] == immich.NOT_ALLOWED
    assert SECRET not in denied.text
    monkeypatch.setenv("IMMICH_ALLOWED_ORIGINS", ORIGIN)
    bad_day = post_day(photos, date="2024-02-31")
    assert bad_day.status_code == 422
    assert bad_day.json()["detail"] == immich.DAY_BAD
    bad_cursor = post_day(photos, cursor="%%%")
    assert bad_cursor.status_code == 422
    assert bad_cursor.json()["detail"] == immich.PAGE_BAD
    extra = post_day(photos, album=SECRET)
    assert extra.status_code == 422
    assert SECRET not in extra.text


def test_day_route_requires_a_session(photos):
    client = photos
    client.app.dependency_overrides.pop(require_principal)
    denied = post_day(client)
    assert denied.status_code == 401
    assert SECRET not in denied.text


def test_gallery_reads_owned_month_index_and_pages_one_month(photos, monkeypatch):
    rows = [eligible(index) for index in range(51)]
    rows += [
        row("newer", fileCreatedAt="2024-03-11T08:30:00"),
        row("outside", fileCreatedAt="2024-04-01T08:30:00"),
        row("partner", ownerId=PARTNER),
        row("archived", visibility="archive"),
    ]
    calls = install(
        monkeypatch,
        columns(rows),
        months=[
            {"timeBucket": "2024-02-01", "count": 5},
            {"timeBucket": "2024-03-01", "count": 52},
        ],
    )
    credential = {"origin": ORIGIN, "api_key": SECRET}
    directory = photos.post("/api/photos/immich/months", json=credential)
    assert directory.json()["months"] == ["2024-03", "2024-02"]
    assert directory.headers["cache-control"] == "no-store, private"
    assert query_of(calls[-1]) == {
        "userId": [OWNER],
        "visibility": ["timeline"],
        "isTrashed": ["false"],
        "withStacked": ["true"],
    }
    selection = {**credential, "date": "2024-03"}
    first = photos.post("/api/photos/immich/month", json=selection).json()
    assert first["total"] == 52
    assert first["immich_user_id"] == OWNER
    assert first["assets"][0]["capture_date"] == "2024-03-11"
    assert first["assets"][0]["id"] == "newer"
    second = photos.post(
        "/api/photos/immich/month", json={**selection, "cursor": first["next_cursor"]}
    ).json()
    ids = [asset["id"] for asset in first["assets"] + second["assets"]]
    assert len(ids) == len(set(ids)) == 52
    assert not {"outside", "partner", "archived"} & set(ids)
    assert second["next_cursor"] is None
    assert (
        photos.post("/api/photos/immich/month", json={**selection, "date": "2024-13"}).status_code
        == 422
    )


def test_selected_day_filters_states_and_keeps_bucket_order(photos, monkeypatch):
    rows = [
        row("hidden-motion-1", visibility="hidden"),
        row("archive-1", visibility="archive"),
        row("partner-1", ownerId=PARTNER),
        row("locked-1", visibility="locked"),
        row("trash-1", isTrashed=True),
        row("missing-date-1", localOffsetHours=None),
        row("utc-without-suffix", fileCreatedAt="2024-03-10T08:30:00"),
        row("missing-clock", fileCreatedAt="2024-03-10"),
        row("offset-zero", fileCreatedAt="2024-03-10T00:30:00.000Z", localOffsetHours=0),
        row("fractional", fileCreatedAt="2024-03-09T18:45:00.000Z", localOffsetHours=5.5),
        row("dst-clock", fileCreatedAt="2024-03-10T10:30:00.000Z"),
        row("asset-b-second"),
        row("asset-a-first"),
        row("next-day", fileCreatedAt="2024-03-11T08:30:00.000Z"),
        row("asset-b-second"),
    ]
    calls = install(
        monkeypatch,
        columns(rows, originalPath=[SECRET] * len(rows), latitude=[12.34] * len(rows)),
    )
    response = post_day(photos)
    assert response.status_code == 200
    body = response.json()
    assert body["state"] == "ready"
    assert body["empty"] is False
    assert body["missing_capture_date"] == 2
    assert body["excluded"] == {"locked": 1, "trash": 1, "hidden": 1, "archive": 1, "partner": 1}
    assert [item["id"] for item in body["assets"]] == [
        "utc-without-suffix",
        "offset-zero",
        "fractional",
        "dst-clock",
        "asset-b-second",
        "asset-a-first",
    ]
    assert body["assets"][0]["file_created_at"] == "2024-03-10T08:30:00.000Z"
    clocks = {item["id"]: item["capture_clock"] for item in body["assets"]}
    assert clocks["utc-without-suffix"] == "00:30"
    assert clocks["offset-zero"] == "00:30"
    assert clocks["fractional"] == "00:15"
    assert clocks["dst-clock"] == "02:30"
    assert clocks["asset-b-second"] == "00:30"
    assert body["next_cursor"] is None
    assert "12.34" not in response.text
    assert SECRET not in response.text
    assert "email" not in response.text
    bucket = next(item for item in calls if item.url.path == immich.BUCKET_PATH)
    parsed = query_of(bucket)
    assert parsed["timeBucket"] == ["2024-03-01T00:00:00.000Z"]
    assert parsed["userId"] == [OWNER]
    assert parsed["visibility"] == ["timeline"]
    assert parsed["isTrashed"] == ["false"]
    assert parsed["withStacked"] == ["true"]
    assert "withPartners" not in parsed
    assert "withCoordinates" not in parsed
    assert "orderBy" not in parsed
    assert "size" not in parsed
    assert all(item.url.path != "/api/users" for item in calls)
    assert all("/original" not in item.url.path for item in calls)
    assert all("search/metadata" not in item.url.path for item in calls)
    assert all(item.headers["x-api-key"] == SECRET for item in calls)


def test_civil_date_is_independent_of_process_zone_and_the_date_line(photos, monkeypatch):
    old = time.tzname
    time.tzset()
    monkeypatch.setenv("TZ", "Asia/Kolkata")
    time.tzset()
    try:
        rows = [
            row("timeline-1"),
            row("line-10", fileCreatedAt="2024-03-10T12:00:00.000Z", localOffsetHours=-12),
            row("line-11", fileCreatedAt="2024-03-10T12:00:00.000Z", localOffsetHours=13),
        ]
        install(monkeypatch, columns(rows))
        tenth = post_day(photos, date="2024-03-10").json()
        eleventh = post_day(photos, date="2024-03-11").json()
    finally:
        monkeypatch.delenv("TZ", raising=False)
        time.tzset()
    assert old is not None
    assert [item["id"] for item in tenth["assets"]] == ["timeline-1", "line-10"]
    assert tenth["assets"][0]["capture_clock"] == "00:30"
    assert [item["id"] for item in eleventh["assets"]] == ["line-11"]
    assert eleventh["assets"][0]["capture_clock"] == "01:00"


def test_three_hundred_assets_page_without_duplication(photos, monkeypatch):
    rows = [eligible(index) for index in range(300)]
    rows.extend(
        [
            row("locked-1", visibility="locked"),
            row("trash-1", isTrashed=True),
            row("missing-date-1", localOffsetHours=None),
        ]
    )
    calls = install(monkeypatch, columns(rows))
    seen: list[str] = []
    cursor = None
    pages = 0
    while True:
        response = post_day(photos, cursor=cursor)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["total"] == 300
        assert body["empty"] is False
        assert body["excluded"]["locked"] == 1
        assert body["excluded"]["trash"] == 1
        assert body["missing_capture_date"] == 1
        seen.extend(item["id"] for item in body["assets"])
        pages += 1
        if body["next_cursor"] is None:
            assert len(body["assets"]) == 50 or pages == 6
            break
        assert len(body["assets"]) == immich.DAY_PAGE_SIZE
        cursor = body["next_cursor"]
        assert pages < 8
    assert pages == 6
    assert seen == [f"asset-{index:04d}" for index in range(300)]
    assert len(set(seen)) == 300
    again = post_day(photos).json()
    assert [item["id"] for item in again["assets"]] == seen[:50]
    assert SECRET not in post_day(photos).text
    stale = post_day(photos, cursor=immich._encode_cursor("not-in-the-day"))
    assert stale.status_code == 422
    assert stale.json()["detail"] == immich.PAGE_BAD
    assert "asset-0000" not in stale.text
    bucket_calls = [item for item in calls if item.url.path == immich.BUCKET_PATH]
    assert bucket_calls
    assert all(
        "/thumbnail" not in item.url.path and "/original" not in item.url.path for item in calls
    )


def test_empty_day_is_not_an_unreadable_or_unsupported_source(photos, monkeypatch, caplog):
    install(monkeypatch, columns([]), version=lambda: _version(minor=4, patch=2))
    caplog.set_level(logging.INFO)
    empty = post_day(photos, date="2024-03-12")
    assert empty.json()["state"] == "ready"
    assert empty.json()["empty"] is True
    assert empty.json()["assets"] == []
    assert empty.headers["cache-control"] == "no-store, private"
    assert "immich_day" in caplog.text
    assert SECRET not in caplog.text
    install(monkeypatch, {"id": ["asset-0001"], "ownerId": [OWNER]})
    unreadable = post_day(photos)
    assert unreadable.json()["state"] == "unreadable"
    assert unreadable.json()["empty"] is False
    install(monkeypatch, columns([row("asset-0001", isTrashed="no")]))
    assert post_day(photos).json()["state"] == "unreadable"
    calls = install(monkeypatch, columns([row("asset-0001")]), version=lambda: _version(minor=5))
    unsupported = post_day(photos)
    assert unsupported.json()["state"] == "unsupported_version"
    assert unsupported.json()["empty"] is False
    assert all(item.url.path != immich.BUCKET_PATH for item in calls)


def test_revoked_and_unreachable_days_are_not_empty(photos, monkeypatch):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path == immich.VERSION_PATH:
            return _version()
        if request.url.path == immich.ME_PATH:
            return httpx.Response(401)
        raise AssertionError(request.url.path)

    monkeypatch.setattr(immich, "_transport", httpx.MockTransport(handler))
    rejected = post_day(photos)
    assert rejected.json()["state"] == "rejected"
    assert rejected.json()["empty"] is False
    assert all(item.url.path != immich.BUCKET_PATH for item in calls)

    def explode(request: httpx.Request) -> httpx.Response:
        raise RuntimeError(SECRET)

    monkeypatch.setattr(immich, "_transport", httpx.MockTransport(explode))
    down = post_day(photos)
    assert down.json()["state"] == "unreachable"
    assert down.json()["empty"] is False
    assert SECRET not in down.text


def test_thumbnail_is_lazy_bounded_and_does_not_follow_originals(photos, monkeypatch, caplog):
    calls = install(monkeypatch, columns([]))
    caplog.set_level(logging.DEBUG)
    ok = photos.post(THUMB, json={"origin": ORIGIN, "api_key": SECRET, "asset_id": "asset-0001"})
    assert ok.status_code == 200
    assert ok.content == JPEG
    assert ok.headers["content-type"].startswith("image/jpeg")
    assert ok.headers["cache-control"] == "no-store, private"
    thumb = next(item for item in calls if item.url.path.endswith("/thumbnail"))
    parsed = query_of(thumb)
    assert parsed["size"] == ["thumbnail"]
    assert parsed["edited"] == ["false"]
    assert thumb.headers["x-api-key"] == SECRET
    assert SECRET not in str(thumb.url)
    assert all("/original" not in item.url.path for item in calls)
    assert SECRET not in caplog.text

    def redirect(request):
        return httpx.Response(
            302, headers={"location": f"{ORIGIN}/api/assets/asset-0001/original?apiKey={SECRET}"}
        )

    install(monkeypatch, thumb=redirect)
    moved = photos.post(THUMB, json={"origin": ORIGIN, "api_key": SECRET, "asset_id": "asset-0001"})
    assert moved.status_code == 502
    assert moved.json()["state"] == "thumb_failed"
    assert SECRET not in moved.text

    monkeypatch.setattr(immich, "MAX_THUMB_BYTES", 3)

    def huge(request):
        return httpx.Response(200, content=b"12345", headers={"content-type": "image/jpeg"})

    install(monkeypatch, thumb=huge)
    oversized = photos.post(
        THUMB, json={"origin": ORIGIN, "api_key": SECRET, "asset_id": "asset-0001"}
    )
    assert oversized.status_code == 502
    assert b"12345" not in oversized.content

    calls = install(monkeypatch, version=lambda: _version(minor=2))
    blocked = photos.post(
        THUMB, json={"origin": ORIGIN, "api_key": SECRET, "asset_id": "asset-0001"}
    )
    assert blocked.json()["state"] == "unsupported_version"
    assert all(not item.url.path.endswith("/thumbnail") for item in calls)
    bad = photos.post(THUMB, json={"origin": ORIGIN, "api_key": SECRET, "asset_id": "../original"})
    assert bad.status_code == 422
    assert bad.json()["detail"] == immich.ASSET_BAD
    assert SECRET not in bad.text
