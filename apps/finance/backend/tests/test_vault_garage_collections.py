"""Garage books stay encrypted, owner-scoped and inside recovery policy."""

import base64
import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import delete, inspect

from apps.finance.backend.main import Base, app, engine
from apps.finance.backend.models import EncryptedRecord, VaultRestoreStage
from apps.finance.backend.services import encrypted_storage as store
from apps.finance.backend.tests.conftest import SessionLocal, authenticated_client
from apps.server.identity.models import User, UserRole

MARKER = "SYNTHETIC_VEHICLE_BLUE_HATCH_G01"


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(delete(table))


def _b64(n: int = 64) -> str:
    return base64.b64encode(b"x" * n).decode("ascii")


def _gar(label: str) -> str:
    token = base64.urlsafe_b64encode(hashlib.sha256(label.encode()).digest()[:16]).decode()
    return f"gar_{token.rstrip('=')}"


def _setup(client) -> None:
    setup = client.post(
        "/api/vault/setup",
        json={
            "kdf_algorithm": "PBKDF2",
            "kdf_salt_b64": _b64(16),
            "kdf_iterations": 600000,
            "wrapped_dek_b64": _b64(48),
            "recovery_wrapped_dek_b64": _b64(48),
            "key_version": 1,
        },
    )
    assert setup.status_code == 200, setup.text


def _book(client_id: str, *, schema_version: int = 2, indexes=None, expected_revision=None):
    record: dict[str, object] = {
        "collection": "garage_books",
        "client_id": client_id,
        "ciphertext_b64": _b64(),
        "schema_version": schema_version,
        "key_version": 1,
        "indexes": indexes or [],
    }
    if expected_revision is not None:
        record["expected_revision"] = expected_revision
    return record


def _upsert(client, record):
    return client.post("/api/vault/records/upsert", json={"records": [record]})


def test_garage_books_are_accepted_and_disjoint():
    assert "garage_books" in store.ALLOWED_COLLECTIONS
    assert store.COLLECTION_POLICY.garage == frozenset({"garage_books"})
    assert store.COLLECTION_POLICY.finance.isdisjoint(store.COLLECTION_POLICY.garage)
    assert store.COLLECTION_POLICY.health.isdisjoint(store.COLLECTION_POLICY.garage)
    assert store.COLLECTION_POLICY.recovery == (
        store.COLLECTION_POLICY.finance
        | store.COLLECTION_POLICY.health
        | store.COLLECTION_POLICY.garage
    )


def test_garage_roundtrip_conflict_v2_ids_indexes_and_owner_isolation():
    owner = authenticated_client(app, email="g01-owner@example.com")
    other = authenticated_client(app, email="g01-other@example.com")
    _setup(owner)
    _setup(other)
    client_id = _gar("owner-book")
    created = _upsert(owner, _book(client_id))
    assert created.status_code == 200, created.text
    row = created.json()[0]
    assert row["client_id"] == client_id
    assert row["revision"] == 1
    assert row["schema_version"] == 2
    listed = owner.get("/api/vault/records?collection=garage_books")
    assert [item["client_id"] for item in listed.json()] == [client_id]
    conflict = _upsert(owner, _book(client_id, expected_revision=99))
    assert conflict.status_code == 409
    assert other.get("/api/vault/records?collection=garage_books").json() == []
    denied = other.post(
        "/api/vault/records/delete",
        json={
            "records": [
                {
                    "collection": "garage_books",
                    "client_id": client_id,
                    "expected_revision": 1,
                }
            ]
        },
    )
    assert denied.json() == {"deleted": 0}
    assert owner.get("/api/vault/records?collection=garage_books").json()[0]["revision"] == 1

    for bad in (1, 3):
        rejected = _upsert(owner, _book(_gar(f"bad-{bad}"), schema_version=bad))
        assert rejected.status_code == 422
        assert rejected.json()["detail"] == "Garage records require schema_version 2"
    indexed = _upsert(
        owner,
        _book(
            _gar("indexed"),
            indexes=[{"index_name": "vin", "index_value_b64": _b64(16)}],
        ),
    )
    assert indexed.status_code == 400
    assert indexed.json()["detail"] == "Garage records do not use indexes"
    bad_id = _upsert(owner, _book("rec_garage_books"))
    assert bad_id.status_code == 400
    listed_bad = owner.get("/api/vault/records?collection=garage_books")
    assert listed_bad.status_code == 200
    assert [item["client_id"] for item in listed_bad.json()] == [client_id]
    bad_delete = owner.post(
        "/api/vault/records/delete",
        json={
            "records": [
                {
                    "collection": "garage_books",
                    "client_id": "rec_garage_books",
                    "expected_revision": 1,
                }
            ]
        },
    )
    assert bad_delete.status_code == 400
    assert owner.get("/api/vault/records?collection=garage_books").json()[0]["revision"] == 1


def test_garage_reindex_requires_v2_and_rejects_indexes():
    client = authenticated_client(app, email="g01-reindex@example.com")
    _setup(client)
    client_id = _gar("reindex")
    assert _upsert(client, _book(client_id)).status_code == 200
    stale = client.post(
        "/api/vault/records/reindex",
        json={"records": [_book(client_id, schema_version=1, expected_revision=1)]},
    )
    assert stale.status_code == 422
    indexed = client.post(
        "/api/vault/records/reindex",
        json={
            "records": [
                _book(
                    client_id,
                    expected_revision=1,
                    indexes=[{"index_name": "vin", "index_value_b64": _b64(16)}],
                )
            ]
        },
    )
    assert indexed.status_code == 400
    kept = client.get("/api/vault/records?collection=garage_books").json()[0]
    assert kept["revision"] == 1
    assert kept["schema_version"] == 2
    bad_reindex = client.post(
        "/api/vault/records/reindex",
        json={"records": [_book("rec_garage_books", expected_revision=1)]},
    )
    assert bad_reindex.status_code == 400
    assert client.get("/api/vault/records?collection=garage_books").json()[0]["revision"] == 1


def test_garage_cap_counts_archived_books_in_the_final_write():
    client = authenticated_client(app, email="g01-cap@example.com")
    _setup(client)
    for index in range(store.MAX_GARAGE_BOOKS):
        assert _upsert(client, _book(_gar(f"cap-{index}"))).status_code == 200
    overflow = _upsert(client, _book(_gar("cap-overflow")))
    assert overflow.status_code == 409
    assert "12" in overflow.json()["detail"]
    listed = client.get("/api/vault/records?collection=garage_books").json()
    assert len(listed) == store.MAX_GARAGE_BOOKS
    updated = _upsert(
        client,
        {
            **_book(_gar("cap-0"), expected_revision=1),
            "ciphertext_b64": _b64(80),
        },
    )
    assert updated.status_code == 200, updated.text
    assert len(client.get("/api/vault/records?collection=garage_books").json()) == 12


def test_two_creates_racing_at_eleven_keep_the_cap(tmp_path):
    from apps.server.database import open_database
    from apps.server.identity.session import create_user

    database = open_database(f"sqlite:///{tmp_path / 'garage-race.db'}")
    Base.metadata.create_all(database.engine)
    with database.sessionmaker() as db:
        user = create_user(db, email="garage-race@example.invalid", display_name="Race")
        db.flush()
        owner = int(user.id)
        store.create_vault(
            db,
            owner,
            kdf_algorithm="PBKDF2",
            kdf_salt_b64=_b64(16),
            kdf_iterations=600000,
            wrapped_dek_b64=_b64(48),
        )
        for index in range(11):
            store.upsert_records(db, owner, [_book(_gar(f"race-{index}"))])
        db.commit()
    barrier = Barrier(2)

    def create(label: str):
        with database.sessionmaker() as db:
            barrier.wait(timeout=10)
            try:
                store.upsert_records(db, owner, [_book(_gar(label))])
                db.commit()
                return "ok"
            except Exception as exc:
                db.rollback()
                return getattr(exc, "status_code", type(exc).__name__)

    with ThreadPoolExecutor(max_workers=2) as workers:
        first = workers.submit(create, "race-a")
        second = workers.submit(create, "race-b")
        results = sorted([first.result(timeout=20), second.result(timeout=20)], key=str)
    with database.sessionmaker() as db:
        assert store.garage_book_count(db, owner) == 12
    database.engine.dispose()
    assert results.count("ok") == 1
    assert 409 in results


def test_recovery_descriptors_include_garage_v2_and_refuse_overflow(monkeypatch):
    client = authenticated_client(app, email="g01-recovery@example.com")
    owner = client.get("/api/auth/me").json()["user"]["id"]
    _setup(client)
    client_id = _gar("recovery")
    assert _upsert(client, _book(client_id)).status_code == 200
    snapshot = client.get("/api/vault/recovery-snapshot")
    assert snapshot.status_code == 200, snapshot.text
    descriptor = next(
        row for row in snapshot.json()["collections"] if row["collection"] == "garage_books"
    )
    assert descriptor == {"collection": "garage_books", "schema_versions": [2], "count": 1}
    monkeypatch.setattr(store, "MAX_RECOVERY_RECORDS", 0)
    refused = client.get("/api/vault/recovery-snapshot")
    assert refused.status_code == 413
    assert "No partial backup was created" in refused.json()["detail"]
    kept = client.get("/api/vault/records?collection=garage_books").json()
    assert [row["client_id"] for row in kept] == [client_id]
    assert owner


def test_pre_garage_merge_keeps_books_and_replace_removes_them():
    client = authenticated_client(app, email="g01-restore@example.com")
    _setup(client)
    book = _book(_gar("kept-book"))
    finance = {
        "collection": "transactions",
        "client_id": "txn_pregarage01",
        "ciphertext_b64": _b64(),
        "schema_version": 2,
        "key_version": 1,
        "indexes": [],
    }
    assert _upsert(client, book).status_code == 200
    snapshot = client.get("/api/vault/recovery-snapshot").json()
    merge_counts = {row["collection"]: 0 for row in snapshot["collections"]}
    merge_counts["transactions"] = 1
    merge = client.post(
        "/api/vault/restore/stages",
        json={
            "source_hash": hashlib.sha256(b"pre-garage merge").hexdigest(),
            "base_fingerprint": snapshot["fingerprint"],
            "mode": "merge",
            "key_version": 1,
            "expected_counts": merge_counts,
            "batch_count": 1,
        },
    )
    stale_counts = dict(merge_counts)
    stale_counts.pop("garage_books")
    stale = client.post(
        "/api/vault/restore/stages",
        json={
            "source_hash": hashlib.sha256(b"missing garage counts").hexdigest(),
            "base_fingerprint": snapshot["fingerprint"],
            "mode": "merge",
            "key_version": 1,
            "expected_counts": stale_counts,
            "batch_count": 1,
        },
    )
    assert stale.status_code == 422
    assert merge.status_code == 200, merge.text
    uploaded = client.put(
        f"/api/vault/restore/stages/{merge.json()['id']}/batches",
        json={"batch_index": 0, "records": [finance]},
    )
    assert uploaded.status_code == 200, uploaded.text
    activated = client.post(
        f"/api/vault/restore/stages/{merge.json()['id']}/activate",
        json={"confirmation": ""},
    )
    assert activated.status_code == 200, activated.text
    after_merge = {
        row["collection"]: row
        for row in client.get("/api/vault/recovery-snapshot").json()["records"]
    }
    assert after_merge["garage_books"]["client_id"] == book["client_id"]
    assert after_merge["transactions"]["client_id"] == finance["client_id"]

    live = client.get("/api/vault/recovery-snapshot").json()
    replace_counts = {row["collection"]: 0 for row in live["collections"]}
    replace_counts["transactions"] = 1
    replace = client.post(
        "/api/vault/restore/stages",
        json={
            "source_hash": hashlib.sha256(b"pre-garage replace").hexdigest(),
            "base_fingerprint": live["fingerprint"],
            "mode": "replace",
            "key_version": 1,
            "expected_counts": replace_counts,
            "batch_count": 1,
        },
    )
    assert replace.status_code == 200, replace.text
    assert (
        client.put(
            f"/api/vault/restore/stages/{replace.json()['id']}/batches",
            json={"batch_index": 0, "records": [finance]},
        ).status_code
        == 200
    )
    replaced = client.post(
        f"/api/vault/restore/stages/{replace.json()['id']}/activate",
        json={"confirmation": "REPLACE"},
    )
    assert replaced.status_code == 200, replaced.text
    remaining = client.get("/api/vault/recovery-snapshot").json()["records"]
    assert [row["collection"] for row in remaining] == ["transactions"]


def test_restore_refuses_more_than_twelve_garage_books():
    client = authenticated_client(app, email="g01-restore-cap@example.com")
    _setup(client)
    records = [_book(_gar(f"restore-{index}")) for index in range(13)]
    snapshot = client.get("/api/vault/recovery-snapshot").json()
    counts = {row["collection"]: 0 for row in snapshot["collections"]}
    counts["garage_books"] = 13
    stage = client.post(
        "/api/vault/restore/stages",
        json={
            "source_hash": hashlib.sha256(b"garage cap restore").hexdigest(),
            "base_fingerprint": snapshot["fingerprint"],
            "mode": "replace",
            "key_version": 1,
            "expected_counts": counts,
            "batch_count": 1,
        },
    )
    assert stage.status_code == 200, stage.text
    uploaded = client.put(
        f"/api/vault/restore/stages/{stage.json()['id']}/batches",
        json={"batch_index": 0, "records": records},
    )
    assert uploaded.status_code == 200, uploaded.text
    refused = client.post(
        f"/api/vault/restore/stages/{stage.json()['id']}/activate",
        json={"confirmation": "REPLACE"},
    )
    assert refused.status_code == 409
    assert client.get("/api/vault/records?collection=garage_books").json() == []


def test_older_pending_stage_stays_inert_and_can_be_discarded():
    client = authenticated_client(app, email="g01-stale-stage@example.com")
    _setup(client)
    book = _book(_gar("stale-stage"))
    assert _upsert(client, book).status_code == 200
    before = client.get("/api/vault/recovery-snapshot").json()
    owner = client.get("/api/auth/me").json()["user"]["id"]
    with SessionLocal() as db:
        stage = VaultRestoreStage(
            id="stale-stage-g01",
            user_id=owner,
            vault_wrap_hash=hashlib.sha256(_b64(48).encode()).hexdigest(),
            source_hash=hashlib.sha256(b"old file").hexdigest(),
            base_fingerprint=before["fingerprint"],
            mode="merge",
            key_version=1,
            expected_counts_json='{"transactions": 0}',
            batch_count=0,
            status="pending",
            result_json="{}",
        )
        db.add(stage)
        db.commit()
    listed = client.get("/api/vault/restore/stages")
    assert listed.status_code == 200
    assert listed.json()[0]["id"] == "stale-stage-g01"
    activated = client.post(
        "/api/vault/restore/stages/stale-stage-g01/activate",
        json={"confirmation": ""},
    )
    assert activated.status_code == 409
    assert "preview the file again" in activated.json()["detail"].lower()
    assert client.get("/api/vault/recovery-snapshot").json() == before
    discarded = client.delete("/api/vault/restore/stages/stale-stage-g01")
    assert discarded.status_code == 200
    assert client.get("/api/vault/restore/stages").json() == []


def test_domain_reset_preserves_unrelated_and_unknown_ciphertext():
    client = authenticated_client(app, email="g01-domain-reset@example.com")
    _setup(client)
    owner = client.get("/api/auth/me").json()["user"]["id"]
    assert _upsert(client, _book(_gar("domain"))).status_code == 200
    assert (
        client.post(
            "/api/vault/records/upsert",
            json={
                "records": [
                    {
                        "collection": "transactions",
                        "client_id": "txn_domainreset1",
                        "ciphertext_b64": _b64(),
                        "schema_version": 2,
                        "key_version": 1,
                    }
                ]
            },
        ).status_code
        == 200
    )
    with SessionLocal() as db:
        db.add(
            EncryptedRecord(
                user_id=owner,
                collection="future_private",
                client_id="future_private_1",
                ciphertext_b64=_b64(),
                schema_version=2,
                key_version=1,
                revision=4,
            )
        )
        db.add(
            EncryptedRecord(
                user_id=owner,
                collection="health_stats",
                client_id="hlt_domainreset1",
                ciphertext_b64=_b64(),
                schema_version=2,
                key_version=1,
                revision=2,
            )
        )
        db.commit()
        store.reset_domain_records(db, owner, store.COLLECTION_POLICY.finance)
        db.commit()
        remaining = {
            row.collection: row
            for row in db.query(EncryptedRecord).filter(EncryptedRecord.user_id == owner)
        }
        assert "transactions" not in remaining
        assert remaining["garage_books"].revision == 1
        assert remaining["health_stats"].revision == 2
        assert remaining["future_private"].revision == 4
        store.reset_domain_records(db, owner, store.COLLECTION_POLICY.health)
        db.commit()
        after_health = {
            row.collection: row
            for row in db.query(EncryptedRecord).filter(EncryptedRecord.user_id == owner)
        }
        assert "health_stats" not in after_health
        assert after_health["garage_books"].revision == 1
        assert after_health["future_private"].revision == 4
        store.reset_domain_records(db, owner, store.COLLECTION_POLICY.garage)
        db.commit()
        leftover = {
            row.collection
            for row in db.query(EncryptedRecord).filter(EncryptedRecord.user_id == owner)
        }
        assert leftover == {"future_private"}


def test_wipe_and_account_deletion_remove_garage_rows():
    owner = authenticated_client(app, email="g01-wipe@example.com")
    other = authenticated_client(app, email="g01-wipe-keep@example.com")
    admin = authenticated_client(app, email="g01-wipe-admin@example.com", role=UserRole.admin)
    _setup(owner)
    _setup(other)
    assert _upsert(owner, _book(_gar("wipe-owner"))).status_code == 200
    assert _upsert(other, _book(_gar("wipe-other"))).status_code == 200
    owner_id = owner.get("/api/auth/me").json()["user"]["id"]
    other_id = other.get("/api/auth/me").json()["user"]["id"]
    reset = owner.post("/api/auth/reset-data", json={"confirm": "CLEAR MY DATA"})
    assert reset.status_code == 200, reset.text
    assert owner.get("/api/vault/records?collection=garage_books").json() == []
    assert len(other.get("/api/vault/records?collection=garage_books").json()) == 1
    deleted = admin.delete(f"/api/admin/users/{other_id}")
    assert deleted.status_code == 200, deleted.text
    with SessionLocal() as db:
        assert db.query(EncryptedRecord).filter(EncryptedRecord.user_id == owner_id).count() == 0
        assert db.query(EncryptedRecord).filter(EncryptedRecord.user_id == other_id).count() == 0


def test_synthetic_marker_never_appears_in_rows_logs_or_responses(caplog):
    client = authenticated_client(app, email="g01-marker@example.com")
    _setup(client)
    client_id = _gar("marker")
    cipher = base64.b64encode(b"opaque-garage-ciphertext-bytes").decode("ascii")
    with caplog.at_level(logging.DEBUG):
        created = client.post(
            "/api/vault/records/upsert",
            json={
                "records": [
                    {
                        "collection": "garage_books",
                        "client_id": client_id,
                        "ciphertext_b64": cipher,
                        "schema_version": 2,
                        "key_version": 1,
                    }
                ]
            },
        )
        listed = client.get("/api/vault/records?collection=garage_books")
        snapshot = client.get("/api/vault/recovery-snapshot")
    assert created.status_code == 200, created.text
    blob = created.text + listed.text + snapshot.text + caplog.text
    assert MARKER not in blob
    with SessionLocal() as db:
        rows = db.query(EncryptedRecord).all()
        stored = " ".join(f"{row.collection} {row.client_id} {row.ciphertext_b64}" for row in rows)
        assert MARKER not in stored
        tables = inspect(db.connection()).get_table_names()
        assert "garage_vehicles" not in tables
        assert "vehicles" not in tables


def test_garage_list_returns_non_v2_ciphertext_instead_of_hiding_it():
    owner = authenticated_client(app, email="g01-legacy@example.com")
    _setup(owner)
    current_id = _gar("current-book")
    assert _upsert(owner, _book(current_id)).status_code == 200
    legacy_id = _gar("legacy-book")
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "g01-legacy@example.com").one()
        db.add(
            EncryptedRecord(
                user_id=user.id,
                collection="garage_books",
                client_id=legacy_id,
                ciphertext_b64=_b64(64),
                schema_version=1,
                key_version=1,
                revision=1,
            )
        )
        db.commit()
    listed = owner.get("/api/vault/records?collection=garage_books")
    assert listed.status_code == 200
    versions = {item["client_id"]: item["schema_version"] for item in listed.json()}
    assert versions[current_id] == 2
    assert versions[legacy_id] == 1
    unscoped = owner.get("/api/vault/records")
    assert {
        item["client_id"] for item in unscoped.json() if item["collection"] == "garage_books"
    } == {
        current_id,
        legacy_id,
    }
