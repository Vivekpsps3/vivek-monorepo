"""Synthetic Immich probes. No live photo server and no stored API key."""

import logging
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient

from apps.server import immich_connection as immich
from apps.server.auth import Principal, require_principal
from apps.server.database import open_database
from apps.server.identity.models import User, UserSession
from apps.server.identity.session import SESSION_COOKIE_NAME, _hash_secret, utc_now_naive
from apps.server.main import Dependencies, Settings, create_app
from apps.server.migrations import adopt_or_upgrade

SECRET = "synthetic-photo-key-photo02"
ORIGIN = "https://photos.synthetic.test"
PROBE = "/api/photos/immich/probe"
OWNER = "11111111-2222-4333-8444-555555555555"


def _version(major=3, minor=3, patch=5):
    return httpx.Response(200, json={"major": major, "minor": minor, "patch": patch})


def _me(user_id=OWNER, **extra):
    return httpx.Response(200, json={"id": user_id, "email": "hidden@example.test", **extra})


def scripted(*responses: httpx.Response):
    calls: list[httpx.Request] = []
    pending = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if not pending:
            raise AssertionError(f"unexpected immich call {request.url}")
        return pending.pop(0)

    return calls, httpx.MockTransport(handler)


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
    url = f"sqlite:///{tmp_path / 'photos.db'}"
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
        yield client, database, app
    database.engine.dispose()


def post(client, origin=ORIGIN, api_key=SECRET, **extra):
    body = {"origin": origin, "api_key": api_key, **extra}
    return client.post(PROBE, json=body)


def test_allowlist_miss_does_not_call_transport(photos, monkeypatch):
    client, _, _ = photos
    monkeypatch.delenv("IMMICH_ALLOWED_ORIGINS", raising=False)
    denied = post(client, origin="http://127.0.0.1:2283")
    assert denied.status_code == 422
    assert denied.json() == {"detail": immich.NOT_ALLOWED}
    assert SECRET not in denied.text
    assert "2283" not in denied.text
    allowed = post(client)
    assert allowed.status_code == 422
    assert allowed.json()["detail"] == immich.NOT_ALLOWED


@pytest.mark.parametrize(("minor", "patch"), [(3, 5), (4, 2)])
def test_connected_probe_uses_header_and_drops_email(photos, monkeypatch, caplog, minor, patch):
    client, _, _ = photos
    calls, transport = scripted(_version(minor=minor, patch=patch), _me(photos=[{"id": "asset-1"}]))
    monkeypatch.setattr(immich, "_transport", transport)
    caplog.set_level(logging.DEBUG)
    response = post(client)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store, private"
    assert response.json() == {
        "state": "connected",
        "origin": ORIGIN,
        "version": f"3.{minor}.{patch}",
        "immich_user_id": OWNER,
    }
    assert [item.url.path for item in calls] == [immich.VERSION_PATH, immich.ME_PATH]
    assert all(item.url.query == b"" for item in calls)
    assert all(item.url.host != "127.0.0.1" for item in calls)
    assert all(item.headers["x-api-key"] == SECRET for item in calls)
    assert all(SECRET not in str(item.url) for item in calls)
    assert "email" not in response.text
    assert "asset-1" not in response.text
    assert SECRET not in caplog.text
    assert SECRET not in repr(vars(immich))


def test_other_minor_does_not_read_the_owner(photos, monkeypatch):
    client, _, _ = photos
    calls, transport = scripted(_version(minor=2))
    monkeypatch.setattr(immich, "_transport", transport)
    response = post(client)
    assert response.json()["state"] == "unsupported_version"
    assert response.json()["version"] == "3.2.5"
    assert response.json()["immich_user_id"] is None
    assert [item.url.path for item in calls] == [immich.VERSION_PATH]


def test_major_bool_and_redirect_are_unreachable_without_the_secret(photos, monkeypatch, caplog):
    client, _, _ = photos
    calls, transport = scripted(httpx.Response(200, json={"major": True, "minor": 3, "patch": 5}))
    monkeypatch.setattr(immich, "_transport", transport)
    assert post(client).json()["state"] == "unreachable"
    assert calls[0].url.path == immich.VERSION_PATH
    calls, transport = scripted(
        httpx.Response(302, headers={"Location": f"{ORIGIN}/next?apiKey={SECRET}"})
    )
    monkeypatch.setattr(immich, "_transport", transport)
    caplog.set_level(logging.DEBUG)
    redirected = post(client)
    assert redirected.json()["state"] == "unreachable"
    assert len(calls) == 1
    assert SECRET not in redirected.text
    assert SECRET not in caplog.text


def test_rejected_key_and_bad_owner_id_do_not_connect(photos, monkeypatch):
    client, _, _ = photos
    calls, transport = scripted(httpx.Response(401))
    monkeypatch.setattr(immich, "_transport", transport)
    assert post(client).json()["state"] == "rejected"
    assert [item.url.path for item in calls] == [immich.VERSION_PATH]
    calls, transport = scripted(_version(), _me(user_id="not a user"))
    monkeypatch.setattr(immich, "_transport", transport)
    body = post(client).json()
    assert body["state"] == "rejected"
    assert body["version"] == "3.3.5"
    assert body["immich_user_id"] is None
    assert "hidden@example.test" not in str(body)


def test_transport_error_is_unreachable_and_unlogged(photos, monkeypatch, caplog):
    client, _, _ = photos

    def explode(request: httpx.Request) -> httpx.Response:
        raise RuntimeError(SECRET)

    monkeypatch.setattr(immich, "_transport", httpx.MockTransport(explode))
    caplog.set_level(logging.DEBUG)
    response = post(client)
    assert response.json()["state"] == "unreachable"
    assert SECRET not in response.text
    assert SECRET not in caplog.text
    assert "immich_probe_unreachable" in caplog.text


def test_bad_origin_and_extra_fields_are_fixed_messages(photos):
    client, _, _ = photos
    leaked = post(client, origin=f"{ORIGIN}/library?apiKey={SECRET}")
    assert leaked.status_code == 422
    assert leaked.json() == {"detail": immich.BAD_ORIGIN}
    assert SECRET not in leaked.text
    extra = post(client, token=SECRET)
    assert extra.status_code == 422
    assert extra.json() == {"detail": immich.MISSING}
    assert SECRET not in extra.text
    empty = client.post(PROBE, content=b"null", headers={"content-type": "application/json"})
    assert empty.status_code == 422
    assert empty.json()["detail"] == immich.MISSING


def test_log_filter_redacts_header_query_and_traceback():
    immich.redact_immich_logs()
    record = logging.LogRecord(
        "apps.server.immich_connection", logging.INFO, __file__, 1, "", (), None
    )
    record.msg = f'{{"api_key": "{SECRET}"}} x-api-key: {SECRET} ?apiKey={SECRET}'
    record.exc_info = (RuntimeError, RuntimeError(f"x-api-key: {SECRET}"), None)
    assert immich.ImmichSecretFilter().filter(record) is True
    rendered = record.getMessage() + (record.exc_text or "")
    assert SECRET not in rendered
    assert "[redacted]" in rendered


def test_default_client_does_not_open_a_socket(monkeypatch):
    seen: dict = {}

    class FakeClient:
        def __init__(self, **kwargs):
            seen.update(kwargs)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            seen["url"] = url
            seen["header"] = (headers or {}).get("x-api-key")
            if url.endswith(immich.VERSION_PATH):
                return httpx.Response(200, json={"major": 3, "minor": 3, "patch": 5})
            return httpx.Response(200, json={"id": OWNER, "email": "hidden@example.test"})

    monkeypatch.setattr(immich, "_transport", None)
    monkeypatch.setattr(immich.httpx, "Client", FakeClient)
    result = immich.probe_immich(ORIGIN, SECRET)
    assert seen["timeout"] == 5.0
    assert seen["follow_redirects"] is False
    assert "transport" not in seen
    assert seen["header"] == SECRET
    assert SECRET not in seen["url"]
    assert result["state"] == "connected"
    assert "email" not in result


def test_probe_releases_the_database_before_immich(photos, monkeypatch):
    client, _, _ = photos
    order: list[str] = []
    real = immich.release_for_provider_io

    def release(db):
        order.append("release")
        real(db)

    def handler(request: httpx.Request) -> httpx.Response:
        order.append(request.url.path)
        if request.url.path == immich.VERSION_PATH:
            return _version()
        return _me()

    monkeypatch.setattr(immich, "release_for_provider_io", release)
    monkeypatch.setattr(immich, "_transport", httpx.MockTransport(handler))
    assert post(client).status_code == 200
    assert order[0] == "release"


def test_real_session_requires_csrf_and_hides_the_key(photos):
    client, database, app = photos
    app.dependency_overrides.pop(require_principal)
    denied = post(client)
    assert denied.status_code == 401
    assert SECRET not in denied.text
    with database.sessionmaker.begin() as db:
        db.add(
            UserSession(
                user_id=1,
                token_hash=_hash_secret("synthetic-session"),
                csrf_token_hash=_hash_secret("synthetic-csrf"),
                expires_at=utc_now_naive() + timedelta(hours=1),
            )
        )
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    forbidden = post(client)
    assert forbidden.status_code == 403
    assert SECRET not in forbidden.text
    calls, transport = scripted(_version(), _me())
    immich._transport = transport
    allowed = client.post(
        PROBE,
        json={"origin": ORIGIN, "api_key": SECRET},
        headers={"X-CSRF-Token": "synthetic-csrf"},
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["state"] == "connected"
    assert [item.url.path for item in calls] == [immich.VERSION_PATH, immich.ME_PATH]
    assert SECRET not in allowed.text
