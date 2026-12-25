"""Unpinned Bearer API keys. Pinned principal fixtures would false-green these cases."""

import base64
from datetime import timedelta

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from fastapi.testclient import TestClient

from apps.server.database import open_database
from apps.server.identity.api_keys import hash_secret, mint_secret
from apps.server.identity.models import ApiKey, User, UserSession
from apps.server.identity.session import SESSION_COOKIE_NAME, _hash_secret, utc_now_naive
from apps.server.main import Dependencies, Settings, create_app
from apps.server.migrations import adopt_or_upgrade
from apps.server.rate_limit import clear_limits

ORIGIN = "https://keys.example.test"


@pytest.fixture
def keys(tmp_path, monkeypatch):
    clear_limits()
    monkeypatch.setenv("CORS_ORIGINS", ORIGIN)
    monkeypatch.setenv("SITE_API_KEY_PEPPER", "synthetic-pepper-for-tests-only")
    monkeypatch.setenv("LOCAL_DEV_AUTH", "0")
    url = f"sqlite:///{tmp_path / 'keys.db'}"
    adopt_or_upgrade(url)
    database = open_database(url)
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key_b64 = base64.b64encode(
        private_key.public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo
        )
    ).decode()
    with database.sessionmaker.begin() as db:
        db.add(
            User(
                id=1,
                email="one@example.test",
                display_name="One",
                username="one",
                auth_public_key_b64=public_key_b64,
            )
        )
        db.add(User(id=2, email="two@example.test", display_name="Two", username="two"))
        db.add(
            UserSession(
                user_id=1,
                token_hash=_hash_secret("synthetic-session"),
                csrf_token_hash=_hash_secret("synthetic-csrf"),
                expires_at=utc_now_naive() + timedelta(hours=1),
            )
        )
    app = create_app(
        Settings(url, "test", tmp_path, openapi=True),
        Dependencies(database=database, check_schema=False, check_frontend=False),
    )
    with TestClient(app, base_url=ORIGIN) as client:
        client.private_key = private_key
        yield client, database
    database.engine.dispose()
    clear_limits()


def plant(database, *, scopes=None, user_id=1, expired=False, revoked=False):
    key_id, secret, token = mint_secret()
    now = utc_now_naive()
    with database.sessionmaker.begin() as db:
        db.add(
            ApiKey(
                user_id=user_id,
                key_id=key_id,
                kind="usr",
                environment="dev",
                name="planted",
                secret_hash=hash_secret(secret),
                last4=secret[-4:],
                scopes=__import__("json").dumps(
                    scopes
                    or [
                        "account:read",
                        "town:read",
                        "town:write",
                        "travel:read",
                        "travel:write",
                        "media:read",
                        "search:read",
                    ]
                ),
                expires_at=now - timedelta(days=1) if expired else now + timedelta(days=90),
                revoked_at=now if revoked else None,
                created_at=now,
            )
        )
    return token


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_bearer_reads_account_and_travel_without_cookie(keys):
    client, database = keys
    token = plant(database)
    me = client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200, me.text
    assert me.json()["user"]["id"] == 1
    assert "set-cookie" not in {k.lower() for k in me.headers}
    travel = client.get("/travel/api/home", headers=auth(token))
    assert travel.status_code == 200, travel.text


def test_bad_bearer_does_not_fall_back_to_cookie(keys):
    client, database = keys
    token = plant(database)
    mixed = client.get(
        "/travel/api/home",
        headers={**auth(token), "Cookie": "finance_session=synthetic"},
    )
    assert mixed.status_code == 400
    assert mixed.json()["code"] == "mixed_credentials"
    bad = client.get("/travel/api/home", headers=auth("vk_usr_dev_deadbeef_notarealsecretvalue"))
    assert bad.status_code == 401
    assert bad.json()["code"] == "invalid_api_key"


def test_expired_and_revoked_keys_are_401(keys):
    client, database = keys
    expired = plant(database, expired=True)
    revoked = plant(database, revoked=True)
    assert client.get("/api/auth/me", headers=auth(expired)).json()["code"] == "expired_api_key"
    assert client.get("/api/auth/me", headers=auth(revoked)).json()["code"] == "revoked_api_key"


def test_missing_scope_and_session_only_routes(keys):
    client, database = keys
    token = plant(database, scopes=["account:read"])
    denied = client.get("/travel/api/home", headers=auth(token))
    assert denied.status_code == 403
    assert denied.json()["code"] == "missing_scope"
    admin = client.get("/api/admin/users", headers=auth(token))
    assert admin.status_code == 403
    assert admin.json()["code"] == "session_required"
    vault = client.get("/api/vault/status", headers=auth(token))
    assert vault.status_code == 403
    keys_list = client.get("/api/account/api-keys", headers=auth(token))
    assert keys_list.status_code == 403
    stamps = client.post("/api/town/stamps/grants", headers=auth(token), json={})
    assert stamps.status_code == 403


def test_habit_write_skips_csrf_and_does_not_set_cookie(keys):
    client, database = keys
    token = plant(database)
    created = client.post(
        "/api/town/habits",
        headers=auth(token),
        json={"name": "Walk", "slot": 1, "per_week": 7, "building_style": "cottage"},
    )
    assert created.status_code == 201, created.text
    assert "set-cookie" not in {k.lower() for k in created.headers}


def test_finance_disabled_is_403_after_auth(keys):
    client, database = keys
    token = plant(database, scopes=["finance:read", "account:read"])
    status = client.get("/api/finance/status", headers=auth(token))
    assert status.status_code == 403
    assert status.json()["code"] == "finance_api_disabled"
    retired = client.get("/api/transactions", headers=auth(token))
    assert retired.status_code == 404


def test_openapi_lists_key_routes(keys):
    client, _database = keys
    schema = client.app.openapi()
    assert schema["openapi"].startswith("3.1")
    paths = schema["paths"]
    assert "/api/account/api-keys" in paths
    assert "/api/finance/transactions" in paths
    assert "/api/account/finance-api" in paths


def _raw_signature(private_key, message: str) -> str:
    der = private_key.sign(message.encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode()


def _session_headers():
    return {"X-CSRF-Token": "synthetic-csrf", "Origin": ORIGIN}


def _proof(client, purpose: str):
    challenge = client.post(
        "/api/auth/passwordless/challenge",
        json={"username": "one", "purpose": purpose},
        headers={"Origin": ORIGIN},
    )
    assert challenge.status_code == 200, challenge.text
    body = challenge.json()
    return {
        "challenge_id": body["challenge_id"],
        "challenge": body["challenge"],
        "message": body["message"],
        "signature_b64": _raw_signature(client.private_key, body["message"]),
    }


def test_mint_requires_purpose_proof_and_login_proof_cannot_mint(keys):
    client, _database = keys
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    login = _proof(client, "login")
    denied = client.post(
        "/api/account/api-keys",
        json={"name": "Automation", **login},
        headers=_session_headers(),
    )
    assert denied.status_code == 403
    assert denied.json()["code"] == "challenge_required"
    minted = client.post(
        "/api/account/api-keys",
        json={"name": "Automation", **_proof(client, "api_key_mint")},
        headers=_session_headers(),
    )
    assert minted.status_code == 201, minted.text
    token = minted.json()["token"]
    assert token.startswith("vk_usr_")
    listed = client.get("/api/account/api-keys")
    assert listed.status_code == 200
    assert "token" not in listed.json()[0]
    assert listed.json()[0]["last4"] == token[-4:]
    assert "finance:read" not in listed.json()[0]["scopes"]
    client.cookies.clear()
    me = client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200
    bearer_mint = client.post(
        "/api/account/api-keys",
        json={"name": "Nope", **_proof(client, "api_key_mint")},
        headers=auth(token),
    )
    assert bearer_mint.status_code == 403
    assert bearer_mint.json()["code"] == "session_required"
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    finance_mint = client.post(
        "/api/account/api-keys",
        json={
            "name": "Finance read",
            "scopes": ["finance:read"],
            "finance": True,
            **_proof(client, "api_key_mint"),
        },
        headers=_session_headers(),
    )
    assert finance_mint.status_code == 403
    assert finance_mint.json()["code"] == "finance_api_disabled"


def test_renew_rotate_revoke_and_overlap(keys):
    client, _database = keys
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    minted = client.post(
        "/api/account/api-keys",
        json={"name": "Automation", "expires_in_days": 30, **_proof(client, "api_key_mint")},
        headers=_session_headers(),
    )
    assert minted.status_code == 201, minted.text
    row = minted.json()
    old = row["token"]
    renewed = client.post(
        f"/api/account/api-keys/{row['id']}/renew",
        json={"expires_in_days": 90},
        headers=_session_headers(),
    )
    assert renewed.status_code == 200
    rotated = client.post(
        f"/api/account/api-keys/{row['id']}/rotate",
        json=_proof(client, "api_key_rotate"),
        headers=_session_headers(),
    )
    assert rotated.status_code == 200, rotated.text
    new = rotated.json()["token"]
    assert new != old
    client.cookies.clear()
    assert client.get("/api/auth/me", headers=auth(old)).status_code == 200
    assert client.get("/api/auth/me", headers=auth(new)).status_code == 200
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    revoked = client.delete(f"/api/account/api-keys/{row['id']}", headers=_session_headers())
    assert revoked.status_code == 204
    client.cookies.clear()
    assert client.get("/api/auth/me", headers=auth(new)).json()["code"] == "revoked_api_key"
    assert client.get("/api/auth/me", headers=auth(old)).status_code == 401


def test_production_docs_stay_off(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_DEV_AUTH", "0")
    url = f"sqlite:///{tmp_path / 'docs.db'}"
    adopt_or_upgrade(url)
    database = open_database(url)
    app = create_app(
        Settings(url, "production", tmp_path, openapi=False),
        Dependencies(database=database, check_schema=False, check_frontend=False),
    )
    with TestClient(app) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/openapi.json").status_code == 404
    database.engine.dispose()
