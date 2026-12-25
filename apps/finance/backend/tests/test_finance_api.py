"""Finance API stays disabled until a wrap exists, then returns decrypted JSON."""

import base64
import json
from datetime import timedelta

from fastapi.testclient import TestClient

from apps.finance.backend.models import EncryptedRecord, UserVault
from apps.finance.backend.services.ledger_crypto import encrypt_record, store_ledger_key
from apps.server.database import open_database
from apps.server.identity.api_keys import hash_secret, mint_secret
from apps.server.identity.models import ApiKey, User, UserSession
from apps.server.identity.session import SESSION_COOKIE_NAME, _hash_secret, utc_now_naive
from apps.server.main import Dependencies, Settings, create_app
from apps.server.migrations import adopt_or_upgrade

ORIGIN = "https://finance-api.example.test"


def _client(tmp_path, monkeypatch):
    monkeypatch.setenv("FINANCE_API_WRAP_SECRET", "synthetic-wrap-secret-for-tests")
    monkeypatch.setenv("SITE_API_KEY_PEPPER", "synthetic-pepper-for-tests-only")
    monkeypatch.setenv("CORS_ORIGINS", ORIGIN)
    monkeypatch.setenv("LOCAL_DEV_AUTH", "0")
    url = f"sqlite:///{tmp_path / 'finance-api.db'}"
    adopt_or_upgrade(url)
    database = open_database(url)
    with database.sessionmaker.begin() as db:
        db.add(User(id=1, email="one@example.test", display_name="One", username="one"))
        db.flush()
        db.add(
            UserVault(
                user_id=1,
                kdf_salt_b64="c2FsdA==",
                wrapped_dek_b64="d3JhcA==",
                recovery_wrapped_dek_b64="",
            )
        )
        db.add(
            UserSession(
                user_id=1,
                token_hash=_hash_secret("synthetic-session"),
                csrf_token_hash=_hash_secret("synthetic-csrf"),
                expires_at=utc_now_naive() + timedelta(hours=1),
            )
        )
    app = create_app(
        Settings(url, "test", tmp_path),
        Dependencies(database=database, check_schema=False, check_frontend=False),
    )
    return TestClient(app, base_url=ORIGIN), database


def _session(client):
    client.cookies.set(SESSION_COOKIE_NAME, "synthetic-session")
    return {"X-CSRF-Token": "synthetic-csrf"}


def _bearer(database, scopes):
    key_id, secret, token = mint_secret()
    now = utc_now_naive()
    with database.sessionmaker.begin() as db:
        db.add(
            ApiKey(
                user_id=1,
                key_id=key_id,
                kind="usr",
                environment="dev",
                name="finance",
                secret_hash=hash_secret(secret),
                last4=secret[-4:],
                scopes=json.dumps(scopes),
                expires_at=now + timedelta(days=90),
                created_at=now,
            )
        )
    return {"Authorization": f"Bearer {token}"}


def test_finance_status_disabled_until_wrap(tmp_path, monkeypatch):
    client, database = _client(tmp_path, monkeypatch)
    headers = _bearer(database, ["finance:read", "finance:write", "account:read"])
    with client:
        denied = client.get("/api/finance/status", headers=headers)
        assert denied.status_code == 403
        assert denied.json()["code"] == "finance_api_disabled"
        key = b"\x11" * 32
        with database.sessionmaker.begin() as db:
            store_ledger_key(db, 1, key)
            db.add(
                EncryptedRecord(
                    user_id=1,
                    collection="transactions",
                    client_id="txn_synth",
                    ciphertext_b64=encrypt_record(
                        key,
                        {
                            "id": 1,
                            "date": "2026-01-02",
                            "type": "expense",
                            "category": "Food",
                            "amount": 12.5,
                        },
                        "transactions",
                        "txn_synth",
                        2,
                        1,
                    ),
                    schema_version=2,
                    key_version=1,
                    revision=1,
                )
            )
        enabled = client.get("/api/finance/status", headers=headers)
        assert enabled.status_code == 200
        listed = client.get("/api/finance/transactions", headers=headers)
        assert listed.status_code == 200
        assert listed.json()["items"][0]["record"]["amount"] == 12.5
        created = client.post(
            "/api/finance/transactions",
            headers=headers,
            json={
                "date": "2026-01-03",
                "type": "income",
                "category": "Pay",
                "amount": 40,
            },
        )
        assert created.status_code == 201, created.text
        assert "set-cookie" not in {name.lower() for name in created.headers}
        totals = client.get("/api/finance/totals", headers=headers)
        assert totals.status_code == 200
        _session(client)
        vault = client.get("/api/vault/records?collection=transactions")
        assert vault.status_code == 200, vault.text
        assert "ciphertext_b64" in vault.json()[0]
        assert "12.5" not in json.dumps(vault.json())
        client.cookies.clear()
        missing = client.get("/api/finance/accounts", headers=headers)
        assert missing.status_code == 200
        txn_id = listed.json()["items"][0]["record"]["id"]
        read = client.get(f"/api/finance/transactions/{txn_id}", headers=headers)
        assert read.status_code == 200
        updated = client.put(
            f"/api/finance/transactions/{txn_id}",
            headers=headers,
            json={
                "date": "2026-01-02",
                "type": "expense",
                "category": "Food",
                "amount": 13,
            },
        )
        assert updated.status_code == 200
        for path in (
            "/api/finance/assets",
            "/api/finance/liabilities",
            "/api/finance/holdings",
            "/api/finance/jobs",
            "/api/finance/bills",
            "/api/finance/subscriptions",
            "/api/finance/planning-profiles",
            "/api/finance/cashflow",
            "/api/finance/net-worth",
        ):
            assert client.get(path, headers=headers).status_code == 200, path
        preview = client.post(
            "/api/finance/imports/preview",
            headers=headers,
            json={"rows": [{"dedupe_key": "a", "amount": 1}]},
        )
        assert preview.status_code == 200
        committed = client.post(
            "/api/finance/imports/commit",
            headers=headers,
            json={"rows": [{"date": "2026-01-04", "amount": 2, "dedupe_key": "b"}]},
        )
        assert committed.status_code == 200
        deleted = client.delete(f"/api/finance/transactions/{txn_id}", headers=headers)
        assert deleted.status_code == 204
    database.engine.dispose()


def test_enable_stores_only_the_child_key(tmp_path, monkeypatch):
    client, database = _client(tmp_path, monkeypatch)
    headers = _session(client)
    bearer = _bearer(database, ["finance:read", "account:read"])
    with client:
        raw = base64.b64encode(b"\x22" * 32).decode()
        enabled = client.post(
            "/api/account/finance-api",
            json={"ledger_key_b64": raw},
            headers=headers,
        )
        assert enabled.status_code == 200, enabled.text
        assert enabled.json() == {"enabled": True}
        client.cookies.clear()
        status = client.get("/api/finance/status", headers=bearer)
        assert status.status_code == 200
        write = client.post(
            "/api/finance/transactions",
            headers=bearer,
            json={
                "date": "2026-01-03",
                "type": "expense",
                "category": "Food",
                "amount": 1,
            },
        )
        assert write.status_code == 403
        assert write.json()["code"] == "missing_scope"
        headers = _session(client)
        disabled = client.delete("/api/account/finance-api", headers=headers)
        assert disabled.status_code == 204
        client.cookies.clear()
        status = client.get("/api/finance/status", headers=bearer)
        assert status.status_code == 403
        assert status.json()["code"] == "finance_api_disabled"
        retired = client.get("/api/transactions", headers=bearer)
        assert retired.status_code == 404
    database.engine.dispose()
