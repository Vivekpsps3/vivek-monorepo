"""Recovery enumeration uses the owner contract and never returns another owner."""

import base64

import pytest
from sqlalchemy import delete

from apps.finance.backend.main import Base, app, engine
from apps.finance.backend.models import EncryptedRecord, utc_now
from apps.finance.backend.services import encrypted_storage as store
from apps.finance.backend.tests.conftest import SessionLocal, authenticated_client


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(delete(table))


def seed(owner, collection, *, schema=2, ciphertext=None):
    with SessionLocal() as db:
        db.add(
            EncryptedRecord(
                user_id=owner,
                collection=collection,
                client_id=f"recovery_{collection}",
                ciphertext_b64=ciphertext or base64.b64encode(b"synthetic ciphertext" * 4).decode(),
                schema_version=schema,
                key_version=1,
                revision=7,
                updated_at=utc_now(),
            )
        )
        db.commit()


def test_all_collection_manifest_and_current_owner_only():
    owner = authenticated_client(app)
    other = authenticated_client(app, email="other@example.com")
    owner_id = owner.get("/api/auth/me").json()["user"]["id"]
    other_id = other.get("/api/auth/me").json()["user"]["id"]
    for name in store.COLLECTION_POLICY.recovery:
        seed(owner_id, name, schema=2 if name in store.COLLECTION_POLICY.v2_only else 1)
    seed(other_id, "transactions", ciphertext="FOREIGN_CIPHERTEXT")
    response = owner.get("/api/vault/recovery-snapshot")
    assert response.status_code == 200, response.text
    body = response.json()
    assert {row["collection"] for row in body["collections"]} == store.ALLOWED_COLLECTIONS
    assert all(row["count"] == 1 for row in body["collections"])
    assert len(body["records"]) == len(store.ALLOWED_COLLECTIONS)
    assert all(row["revision"] == 7 for row in body["records"])
    assert "FOREIGN_CIPHERTEXT" not in response.text
    assert not ({"user_id", "wrapped_dek_b64", "cookies"} & body.keys())
    for row in body["collections"]:
        assert row["schema_versions"] == (
            [2] if row["collection"] in store.COLLECTION_POLICY.v2_only else [1, 2]
        )


def test_new_owner_registered_collection_needs_no_recovery_list(monkeypatch):
    client = authenticated_client(app)
    owner = client.get("/api/auth/me").json()["user"]["id"]
    policy = store.CollectionPolicy(
        finance=store.COLLECTION_POLICY.finance,
        health=store.COLLECTION_POLICY.health | {"future_review"},
        garage=store.COLLECTION_POLICY.garage,
    )
    monkeypatch.setattr(store, "COLLECTION_POLICY", policy)
    monkeypatch.setattr(store, "ALLOWED_COLLECTIONS", policy.recovery)
    store.assert_collection_contract(store.ALLOWED_COLLECTIONS, policy)
    seed(owner, "future_review")
    response = client.get("/api/vault/recovery-snapshot")
    assert response.status_code == 200
    assert {"collection": "future_review", "schema_versions": [2], "count": 1} in response.json()[
        "collections"
    ]
    assert response.json()["records"][0]["collection"] == "future_review"


def _setup_vault(client) -> None:
    setup = client.post(
        "/api/vault/setup",
        json={
            "kdf_algorithm": "PBKDF2",
            "kdf_salt_b64": base64.b64encode(b"s" * 16).decode(),
            "kdf_iterations": 600_000,
            "wrapped_dek_b64": base64.b64encode(b"w" * 48).decode(),
            "recovery_wrapped_dek_b64": base64.b64encode(b"r" * 48).decode(),
            "key_version": 1,
        },
    )
    assert setup.status_code == 200, setup.text


def test_qa03_old_and_new_records_recover_for_the_current_owner_only():
    """Schema 1 and 2 stay with the owner who wrote them. Reversal does not copy."""
    assert store.MAX_BATCH == 200
    assert store.MAX_CIPHERTEXT_BYTES == 512_000
    assert store.MAX_RECOVERY_RECORDS == 10_000
    assert store.MAX_RECOVERY_CIPHERTEXT_CHARS == 24 * 1024 * 1024
    owner = authenticated_client(app, email="qa03-owner@example.com")
    other = authenticated_client(app, email="qa03-other@example.com")
    owner_id = owner.get("/api/auth/me").json()["user"]["id"]
    other_id = other.get("/api/auth/me").json()["user"]["id"]
    with SessionLocal() as db:
        for name in sorted(store.COLLECTION_POLICY.recovery):
            health = name in store.COLLECTION_POLICY.v2_only
            db.add(
                EncryptedRecord(
                    user_id=owner_id,
                    collection=name,
                    client_id=f"qa03_{name}_old",
                    ciphertext_b64=f"CURRENT_{name}_OLD",
                    schema_version=2 if health else 1,
                    key_version=1,
                    revision=7,
                    updated_at=utc_now(),
                )
            )
            db.add(
                EncryptedRecord(
                    user_id=owner_id,
                    collection=name,
                    client_id=f"qa03_{name}_new",
                    ciphertext_b64=f"CURRENT_{name}_NEW",
                    schema_version=2,
                    key_version=1,
                    revision=8,
                    updated_at=utc_now(),
                )
            )
            db.add(
                EncryptedRecord(
                    user_id=other_id,
                    collection=name,
                    client_id=f"qa03_{name}_foreign",
                    ciphertext_b64=f"FOREIGN_{name}",
                    schema_version=2,
                    key_version=1,
                    revision=3,
                    updated_at=utc_now(),
                )
            )
        db.commit()

    response = owner.get("/api/vault/recovery-snapshot")
    assert response.status_code == 200, response.text
    body = response.json()
    assert "FOREIGN_" not in response.text
    assert {row["collection"] for row in body["collections"]} == store.ALLOWED_COLLECTIONS
    records = {(row["collection"], row["client_id"]): row for row in body["records"]}
    assert len(records) == len(store.ALLOWED_COLLECTIONS) * 2
    for name in store.COLLECTION_POLICY.recovery:
        old = records[(name, f"qa03_{name}_old")]
        new = records[(name, f"qa03_{name}_new")]
        assert old["ciphertext_b64"] == f"CURRENT_{name}_OLD"
        assert new["ciphertext_b64"] == f"CURRENT_{name}_NEW"
        assert new["schema_version"] == 2
        assert old["schema_version"] == (2 if name in store.COLLECTION_POLICY.v2_only else 1)
        manifest = next(row for row in body["collections"] if row["collection"] == name)
        assert manifest["count"] == 2
        assert manifest["schema_versions"] == (
            [2] if name in store.COLLECTION_POLICY.v2_only else [1, 2]
        )
    foreign = other.get("/api/vault/recovery-snapshot")
    assert foreign.status_code == 200, foreign.text
    assert "CURRENT_" not in foreign.text
    assert {row["ciphertext_b64"] for row in foreign.json()["records"]} == {
        f"FOREIGN_{name}" for name in store.COLLECTION_POLICY.recovery
    }

    stolen = other.post(
        "/api/vault/records/delete",
        json={
            "records": [
                {
                    "collection": "transactions",
                    "client_id": "qa03_transactions_new",
                    "expected_revision": 8,
                }
            ]
        },
    )
    assert stolen.status_code == 200, stolen.text
    assert stolen.json()["deleted"] == 0
    kept = owner.get("/api/vault/recovery-snapshot")
    assert kept.status_code == 200
    assert any(row["client_id"] == "qa03_transactions_new" for row in kept.json()["records"])

    reversed_row = owner.post(
        "/api/vault/records/delete",
        json={
            "records": [
                {
                    "collection": "transactions",
                    "client_id": "qa03_transactions_old",
                    "expected_revision": 7,
                }
            ]
        },
    )
    assert reversed_row.status_code == 200, reversed_row.text
    assert reversed_row.json()["deleted"] == 1
    after = owner.get("/api/vault/recovery-snapshot")
    assert after.status_code == 200, after.text
    ids = {row["client_id"] for row in after.json()["records"]}
    assert "qa03_transactions_old" not in ids
    assert "qa03_transactions_new" in ids
    assert "FOREIGN_" not in after.text
    with SessionLocal() as db:
        foreign_left = db.query(EncryptedRecord).filter(EncryptedRecord.user_id == other_id).count()
    assert foreign_left == len(store.ALLOWED_COLLECTIONS)

    _setup_vault(owner)
    too_many = owner.post(
        "/api/vault/records/upsert",
        json={
            "records": [
                {
                    "collection": "transactions",
                    "client_id": f"qa03batch{index:04d}",
                    "ciphertext_b64": base64.b64encode(b"synthetic").decode(),
                    "schema_version": 2,
                    "key_version": 1,
                }
                for index in range(store.MAX_BATCH + 1)
            ]
        },
    )
    assert too_many.status_code == 400, too_many.text
    assert too_many.json()["detail"] == f"Batch too large (max {store.MAX_BATCH})"
    huge = owner.post(
        "/api/vault/records/upsert",
        json={
            "records": [
                {
                    "collection": "transactions",
                    "client_id": "qa03hugecipher",
                    "ciphertext_b64": base64.b64encode(
                        b"x" * (store.MAX_CIPHERTEXT_BYTES + 1)
                    ).decode(),
                    "schema_version": 2,
                    "key_version": 1,
                }
            ]
        },
    )
    assert huge.status_code == 400, huge.text
    assert huge.json()["detail"] == "Invalid ciphertext"
    legacy_health = owner.post(
        "/api/vault/records/upsert",
        json={
            "records": [
                {
                    "collection": "health_stats",
                    "client_id": "qa03healthv1",
                    "ciphertext_b64": base64.b64encode(b"synthetic").decode(),
                    "schema_version": 1,
                    "key_version": 1,
                }
            ]
        },
    )
    assert legacy_health.status_code == 422, legacy_health.text
    assert legacy_health.json()["detail"] == "Health records require schema_version 2"
    final = owner.get("/api/vault/recovery-snapshot")
    assert final.status_code == 200, final.text
    assert {row["client_id"] for row in final.json()["records"]} == ids
    assert "FOREIGN_" not in final.text
