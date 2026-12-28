from __future__ import annotations

import base64
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from apps.finance.backend.kdf_policy import MAX_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS
from apps.finance.backend.models import (
    EncryptedRecord,
    EncryptedRecordIndex,
    UserVault,
    VaultRestoreBatch,
    VaultRestoreStage,
    utc_now,
)


class CollectionContractError(ValueError):
    """A server-accepted collection is missing from the owner/recovery policy."""


@dataclass(frozen=True)
class CollectionPolicy:
    """Finance bags, Health collections and Garage books are different owner subsets.

    Recovery membership is their union. It is not a third hand-maintained list.
    """

    finance: frozenset[str]
    health: frozenset[str]
    garage: frozenset[str]

    @property
    def recovery(self) -> frozenset[str]:
        return self.finance | self.health | self.garage

    @property
    def v2_only(self) -> frozenset[str]:
        return self.health | self.garage


# One server policy. Client copies are language-boundary subsets pinned by
# scripts/check_collection_policy.py. A future DEK rotation must re-encrypt
# every recovery collection, including Town Health and Garage.
FINANCE_OWNER_COLLECTIONS = frozenset(
    {
        "transactions",
        "bank_accounts",
        "import_batches",
        "assets",
        "liabilities",
        "holdings",
        "brokerage_accounts",
        "job_incomes",
        "fixed_expenses",
        "subscriptions",
        "planning_profiles",
        "stock_lab_scenarios",
        "immich_connections",
        "note_connections",
        "frame_bindings",
    }
)
LEDGER_COLLECTIONS = frozenset(
    {
        "transactions",
        "bank_accounts",
        "import_batches",
        "assets",
        "liabilities",
        "holdings",
        "brokerage_accounts",
        "job_incomes",
        "fixed_expenses",
        "subscriptions",
        "planning_profiles",
        "stock_lab_scenarios",
    }
)
HEALTH_OWNER_COLLECTIONS = frozenset(
    {
        "health_stats",
        "health_prs",
        "health_workouts",
        "town_reviews",
    }
)
GARAGE_OWNER_COLLECTIONS = frozenset({"garage_books"})
COLLECTION_POLICY = CollectionPolicy(
    finance=FINANCE_OWNER_COLLECTIONS,
    health=HEALTH_OWNER_COLLECTIONS,
    garage=GARAGE_OWNER_COLLECTIONS,
)
ALLOWED_COLLECTIONS = COLLECTION_POLICY.recovery
MAX_GARAGE_BOOKS = 12
GARAGE_CLIENT_ID_RE = re.compile(r"^gar_[A-Za-z0-9_-]{22}$")


def assert_collection_contract(
    accepted: frozenset[str] | set[str],
    policy: CollectionPolicy,
) -> None:
    """Fail when an accepted name is outside the owner/recovery policy.

    The subsets must each be non-empty and pairwise disjoint. Recovery is
    exactly the names the server accepts.
    """
    accepted_names = set(accepted)
    finance = set(policy.finance)
    health = set(policy.health)
    garage = set(policy.garage)
    recovery = finance | health | garage
    missing = accepted_names - recovery
    if missing:
        names = ", ".join(sorted(missing))
        raise CollectionContractError(
            f"server-accepted names absent from owner/recovery policy: {names}"
        )
    if finance & health:
        raise CollectionContractError("Finance and Health subsets overlap")
    if finance & garage:
        raise CollectionContractError("Finance and Garage subsets overlap")
    if health & garage:
        raise CollectionContractError("Health and Garage subsets overlap")
    if not finance or not health or not garage:
        raise CollectionContractError("Finance, Health and Garage subsets must differ")
    extra = recovery - accepted_names
    if extra:
        names = ", ".join(sorted(extra))
        raise CollectionContractError(
            f"owner/recovery policy names a collection the server does not accept: {names}"
        )


assert_collection_contract(ALLOWED_COLLECTIONS, COLLECTION_POLICY)

CLIENT_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{8,128}$")
MAX_CIPHERTEXT_BYTES = 512_000
MAX_BATCH = 200
CURRENT_RECORD_SCHEMA_VERSION = 2


def requires_current_schema(collection: str) -> bool:
    return collection in COLLECTION_POLICY.v2_only


def schema_versions_for(collection: str) -> tuple[int, ...]:
    if requires_current_schema(collection):
        return (CURRENT_RECORD_SCHEMA_VERSION,)
    return (1, CURRENT_RECORD_SCHEMA_VERSION)


def garage_book_count(db: Session, user_id: int) -> int:
    return (
        db.query(EncryptedRecord)
        .filter(
            EncryptedRecord.user_id == user_id,
            EncryptedRecord.collection == "garage_books",
        )
        .count()
    )


def enforce_garage_book_cap(db: Session, user_id: int) -> None:
    if garage_book_count(db, user_id) > MAX_GARAGE_BOOKS:
        raise HTTPException(
            status_code=409,
            detail=f"Garage is limited to {MAX_GARAGE_BOOKS} vehicle books.",
        )


def _b64_decode(value: str) -> bytes:
    """Decode non-empty RFC 4648 base64 without normalizing client input."""
    raw = value or ""
    if not raw:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")
    try:
        decoded = base64.b64decode(raw, altchars=b"-_", validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 payload") from exc
    if not decoded:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")
    return decoded


def _b64_len(value: str) -> int:
    return len(_b64_decode(value))


def validate_collection(collection: str) -> str:
    if collection not in ALLOWED_COLLECTIONS:
        raise HTTPException(status_code=400, detail=f"Unknown collection: {collection}")
    return collection


def validate_client_id(client_id: str, collection: str | None = None) -> str:
    if not CLIENT_ID_RE.match(client_id or ""):
        raise HTTPException(status_code=400, detail="Invalid client_id")
    if collection in COLLECTION_POLICY.garage and not GARAGE_CLIENT_ID_RE.match(client_id):
        raise HTTPException(status_code=400, detail="Invalid client_id")
    return client_id


def get_vault(db: Session, user_id: int) -> UserVault | None:
    return db.query(UserVault).filter(UserVault.user_id == user_id).one_or_none()


def create_vault(
    db: Session,
    user_id: int,
    *,
    kdf_algorithm: str,
    kdf_salt_b64: str,
    kdf_iterations: int,
    wrapped_dek_b64: str,
    recovery_wrapped_dek_b64: str = "",
    key_version: int = 1,
) -> UserVault:
    if get_vault(db, user_id):
        raise HTTPException(status_code=409, detail="Vault already exists")
    if kdf_algorithm != "PBKDF2":
        raise HTTPException(status_code=400, detail="Only PBKDF2 is supported")
    if kdf_iterations < MIN_PBKDF2_ITERATIONS or kdf_iterations > MAX_PBKDF2_ITERATIONS:
        raise HTTPException(status_code=400, detail="Invalid KDF iterations")
    if _b64_len(kdf_salt_b64) < 16:
        raise HTTPException(status_code=400, detail="KDF salt too short")
    if _b64_len(wrapped_dek_b64) < 32:
        raise HTTPException(status_code=400, detail="Wrapped DEK too short")
    vault = UserVault(
        user_id=user_id,
        kdf_algorithm=kdf_algorithm,
        kdf_salt_b64=kdf_salt_b64,
        kdf_iterations=kdf_iterations,
        wrapped_dek_b64=wrapped_dek_b64,
        recovery_wrapped_dek_b64=recovery_wrapped_dek_b64 or "",
        key_version=key_version,
    )
    db.add(vault)
    return vault


def update_vault_wraps(
    db: Session,
    user_id: int,
    *,
    kdf_salt_b64: str | None = None,
    kdf_iterations: int | None = None,
    wrapped_dek_b64: str | None = None,
    recovery_wrapped_dek_b64: str | None = None,
    key_version: int | None = None,
) -> UserVault:
    vault = get_vault(db, user_id)
    if not vault:
        raise HTTPException(status_code=404, detail="Vault not found")
    if kdf_salt_b64 is not None:
        if _b64_len(kdf_salt_b64) < 16:
            raise HTTPException(status_code=400, detail="KDF salt too short")
        vault.kdf_salt_b64 = kdf_salt_b64
    if kdf_iterations is not None:
        if kdf_iterations < MIN_PBKDF2_ITERATIONS or kdf_iterations > MAX_PBKDF2_ITERATIONS:
            raise HTTPException(status_code=400, detail="Invalid KDF iterations")
        vault.kdf_iterations = kdf_iterations
    if wrapped_dek_b64 is not None:
        if _b64_len(wrapped_dek_b64) < 32:
            raise HTTPException(status_code=400, detail="Wrapped DEK too short")
        vault.wrapped_dek_b64 = wrapped_dek_b64
    if recovery_wrapped_dek_b64 is not None:
        vault.recovery_wrapped_dek_b64 = recovery_wrapped_dek_b64
    if key_version is not None:
        if key_version < vault.key_version:
            raise HTTPException(status_code=400, detail="key_version cannot decrease")
        vault.key_version = key_version
    vault.updated_at = utc_now()
    return vault


def list_records(
    db: Session,
    user_id: int,
    *,
    collection: str | None = None,
    since_revision: int | None = None,
) -> list[EncryptedRecord]:
    q = db.query(EncryptedRecord).filter(EncryptedRecord.user_id == user_id)
    if collection:
        validate_collection(collection)
        q = q.filter(EncryptedRecord.collection == collection)
    if since_revision is not None:
        q = q.filter(EncryptedRecord.revision > since_revision)
    return q.order_by(EncryptedRecord.revision.asc(), EncryptedRecord.id.asc()).all()


def validate_record(item: dict[str, Any]) -> dict[str, Any]:
    """One wire validator for ordinary writes and inert restore staging."""
    collection = validate_collection(str(item.get("collection", "")))
    client_id = validate_client_id(str(item.get("client_id", "")), collection)
    ciphertext_b64 = str(item.get("ciphertext_b64", ""))
    if not ciphertext_b64 or _b64_len(ciphertext_b64) > MAX_CIPHERTEXT_BYTES:
        raise HTTPException(status_code=400, detail="Invalid ciphertext")
    schema_version = int(item.get("schema_version", 1))
    key_version = int(item.get("key_version", 1))
    # Security (2026-10-30): Health-owned collections are v2-only; the Health
    # client refuses v1 rows, so never let one be written. Membership is the
    # Health subset, not a name prefix. Garage books use the same v2-only rule.
    if collection in COLLECTION_POLICY.health and schema_version != CURRENT_RECORD_SCHEMA_VERSION:
        raise HTTPException(status_code=422, detail="Health records require schema_version 2")
    if collection in COLLECTION_POLICY.garage and schema_version != CURRENT_RECORD_SCHEMA_VERSION:
        raise HTTPException(status_code=422, detail="Garage records require schema_version 2")
    if schema_version not in {1, CURRENT_RECORD_SCHEMA_VERSION} or key_version < 1:
        raise HTTPException(status_code=400, detail="Invalid version fields")
    indexes = item.get("indexes") or []
    if not isinstance(indexes, list):
        raise HTTPException(400, "Invalid blind indexes")
    if collection in COLLECTION_POLICY.garage and indexes:
        raise HTTPException(status_code=400, detail="Garage records do not use indexes")
    normalized_indexes = []
    for idx in indexes:
        name = str(idx.get("index_name", ""))
        value = str(idx.get("index_value_b64", ""))
        if not name or not value or _b64_len(value) > 128:
            raise HTTPException(400, "Invalid blind index")
        normalized_indexes.append({"index_name": name[:64], "index_value_b64": value})
    return {
        "collection": collection,
        "client_id": client_id,
        "ciphertext_b64": ciphertext_b64,
        "schema_version": schema_version,
        "key_version": key_version,
        "expected_revision": item.get("expected_revision"),
        "indexes": normalized_indexes,
    }


def _update_existing_record(
    db: Session,
    user_id: int,
    row: EncryptedRecord,
    expected: int,
    ciphertext_b64: str,
    schema_version: int,
    key_version: int,
) -> None:
    # The revision is checked by the write itself, including a stale read held
    # while another transaction activates a restore. Refresh the ORM identity
    # only after winning; never flush old attributes over a newer record.
    changed = (
        db.query(EncryptedRecord)
        .filter(
            EncryptedRecord.id == row.id,
            EncryptedRecord.user_id == user_id,
            EncryptedRecord.collection == row.collection,
            EncryptedRecord.client_id == row.client_id,
            EncryptedRecord.revision == expected,
        )
        .update(
            {
                "ciphertext_b64": ciphertext_b64,
                "schema_version": schema_version,
                "key_version": key_version,
                "revision": expected + 1,
                "updated_at": utc_now(),
            },
            synchronize_session=False,
        )
    )
    if changed != 1:
        raise HTTPException(409, "Record changed while saving. Reload before retrying.")
    db.refresh(row)


def upsert_records(db: Session, user_id: int, items: list[dict[str, Any]]) -> list[EncryptedRecord]:
    if not items:
        raise HTTPException(status_code=400, detail="No records provided")
    if len(items) > MAX_BATCH:
        raise HTTPException(status_code=400, detail=f"Batch too large (max {MAX_BATCH})")
    if any(str(item.get("collection", "")) in COLLECTION_POLICY.garage for item in items):
        vault = get_vault(db, user_id)
        if vault:
            db.query(UserVault).filter(UserVault.id == vault.id).update(
                {UserVault.updated_at: vault.updated_at},
                synchronize_session=False,
            )
    out: list[EncryptedRecord] = []
    for item in items:
        item = validate_record(item)
        collection = item["collection"]
        client_id = item["client_id"]
        ciphertext_b64 = item["ciphertext_b64"]
        schema_version = item["schema_version"]
        key_version = item["key_version"]
        row = (
            db.query(EncryptedRecord)
            .filter(
                EncryptedRecord.user_id == user_id,
                EncryptedRecord.collection == collection,
                EncryptedRecord.client_id == client_id,
            )
            .one_or_none()
        )
        if row:
            expected_revision = item.get("expected_revision")
            if expected_revision is None:
                raise HTTPException(
                    status_code=400, detail="expected_revision is required for updates"
                )
            expected = int(expected_revision)
            if expected != row.revision:
                raise HTTPException(
                    status_code=409,
                    detail=f"Revision conflict for {collection}/{client_id}",
                )
            _update_existing_record(
                db, user_id, row, expected, ciphertext_b64, schema_version, key_version
            )
        else:
            if item.get("expected_revision") is not None:
                raise HTTPException(409, "Record was deleted. Reload before saving.")
            row = EncryptedRecord(
                user_id=user_id,
                collection=collection,
                client_id=client_id,
                ciphertext_b64=ciphertext_b64,
                schema_version=schema_version,
                key_version=key_version,
                revision=1,
            )
            db.add(row)
        db.query(EncryptedRecordIndex).filter(
            EncryptedRecordIndex.user_id == user_id,
            EncryptedRecordIndex.collection == collection,
            EncryptedRecordIndex.client_id == client_id,
        ).delete(synchronize_session=False)
        for idx in item["indexes"]:
            db.add(
                EncryptedRecordIndex(
                    user_id=user_id,
                    collection=collection,
                    client_id=client_id,
                    index_name=idx["index_name"],
                    index_value_b64=idx["index_value_b64"],
                )
            )
        out.append(row)
    db.flush()
    enforce_garage_book_cap(db, user_id)
    return out


def reindex_records(
    db: Session, user_id: int, items: list[dict[str, Any]]
) -> tuple[list[EncryptedRecord], list[str]]:
    """Update blind indexes in place. A missing row is skipped and never inserted."""
    if not items:
        raise HTTPException(status_code=400, detail="No records provided")
    if len(items) > MAX_BATCH:
        raise HTTPException(status_code=400, detail=f"Batch too large (max {MAX_BATCH})")
    updated: list[EncryptedRecord] = []
    skipped: list[str] = []
    for item in items:
        collection = validate_collection(str(item.get("collection", "")))
        client_id = validate_client_id(str(item.get("client_id", "")), collection)
        ciphertext_b64 = str(item.get("ciphertext_b64", ""))
        if not ciphertext_b64 or _b64_len(ciphertext_b64) > MAX_CIPHERTEXT_BYTES:
            raise HTTPException(status_code=400, detail="Invalid ciphertext")
        schema_version = int(item.get("schema_version", 1))
        key_version = int(item.get("key_version", 1))
        if (
            collection in COLLECTION_POLICY.health
            and schema_version != CURRENT_RECORD_SCHEMA_VERSION
        ):
            raise HTTPException(status_code=422, detail="Health records require schema_version 2")
        if (
            collection in COLLECTION_POLICY.garage
            and schema_version != CURRENT_RECORD_SCHEMA_VERSION
        ):
            raise HTTPException(status_code=422, detail="Garage records require schema_version 2")
        if schema_version not in {1, CURRENT_RECORD_SCHEMA_VERSION} or key_version < 1:
            raise HTTPException(status_code=400, detail="Invalid version fields")
        indexes = item.get("indexes") or []
        if collection in COLLECTION_POLICY.garage and indexes:
            raise HTTPException(status_code=400, detail="Garage records do not use indexes")
        row = (
            db.query(EncryptedRecord)
            .filter(
                EncryptedRecord.user_id == user_id,
                EncryptedRecord.collection == collection,
                EncryptedRecord.client_id == client_id,
            )
            .one_or_none()
        )
        if row is None:
            skipped.append(client_id)
            continue
        expected_revision = item.get("expected_revision")
        if expected_revision is None:
            raise HTTPException(status_code=400, detail="expected_revision is required for updates")
        expected = int(expected_revision)
        if expected != row.revision:
            raise HTTPException(
                status_code=409,
                detail=f"Revision conflict for {collection}/{client_id}",
            )
        if not isinstance(indexes, list):
            raise HTTPException(status_code=400, detail="indexes must be a list")
        parsed: list[tuple[str, str]] = []
        for idx in indexes:
            name = str(idx.get("index_name", ""))
            value = str(idx.get("index_value_b64", ""))
            if not name or not value:
                raise HTTPException(status_code=400, detail="Invalid blind index")
            if _b64_len(value) > 128:
                raise HTTPException(status_code=400, detail="Blind index too long")
            parsed.append((name[:64], value))
        # Same dedupe_key hashes to one HKDF value. The unique index cannot store
        # the second row. Skip it so re-index can finish instead of retrying forever.
        savepoint = db.begin_nested()
        try:
            _update_existing_record(
                db, user_id, row, expected, ciphertext_b64, schema_version, key_version
            )
            db.query(EncryptedRecordIndex).filter(
                EncryptedRecordIndex.user_id == user_id,
                EncryptedRecordIndex.collection == collection,
                EncryptedRecordIndex.client_id == client_id,
            ).delete(synchronize_session=False)
            for name, value in parsed:
                db.add(
                    EncryptedRecordIndex(
                        user_id=user_id,
                        collection=collection,
                        client_id=client_id,
                        index_name=name,
                        index_value_b64=value,
                    )
                )
            db.flush()
        except IntegrityError as exc:
            savepoint.rollback()
            db.expire(row)
            if "unique" not in str(getattr(exc, "orig", exc)).lower():
                raise
            skipped.append(client_id)
            continue
        else:
            savepoint.commit()
        updated.append(row)
    db.flush()
    return updated, skipped


def delete_records(db: Session, user_id: int, items: list[dict[str, Any]]) -> int:
    if len(items) > MAX_BATCH:
        raise HTTPException(status_code=400, detail=f"Batch too large (max {MAX_BATCH})")
    deleted = 0
    for item in items:
        collection = validate_collection(str(item.get("collection", "")))
        client_id = validate_client_id(str(item.get("client_id", "")), collection)
        expected_revision = int(item["expected_revision"])
        deleted_count = (
            db.query(EncryptedRecord)
            .filter(
                EncryptedRecord.user_id == user_id,
                EncryptedRecord.collection == collection,
                EncryptedRecord.client_id == client_id,
                EncryptedRecord.revision == expected_revision,
            )
            .delete(synchronize_session=False)
        )
        if not deleted_count:
            existing = (
                db.query(EncryptedRecord.id)
                .filter(
                    EncryptedRecord.user_id == user_id,
                    EncryptedRecord.collection == collection,
                    EncryptedRecord.client_id == client_id,
                )
                .one_or_none()
            )
            if existing:
                raise HTTPException(
                    status_code=409,
                    detail=f"Revision conflict for {collection}/{client_id}",
                )
            continue
        deleted += deleted_count
        db.query(EncryptedRecordIndex).filter(
            EncryptedRecordIndex.user_id == user_id,
            EncryptedRecordIndex.collection == collection,
            EncryptedRecordIndex.client_id == client_id,
        ).delete(synchronize_session=False)
    return deleted


def lookup_blind_index(
    db: Session, user_id: int, *, collection: str, index_name: str, index_value_b64: str
) -> list[str]:
    validate_collection(collection)
    rows = (
        db.query(EncryptedRecordIndex)
        .filter(
            EncryptedRecordIndex.user_id == user_id,
            EncryptedRecordIndex.collection == collection,
            EncryptedRecordIndex.index_name == index_name,
            EncryptedRecordIndex.index_value_b64 == index_value_b64,
        )
        .all()
    )
    return [r.client_id for r in rows]


def collection_counts(db: Session, user_id: int) -> dict[str, int]:
    counts = {name: 0 for name in sorted(ALLOWED_COLLECTIONS)}
    rows = (
        db.query(EncryptedRecord.collection, EncryptedRecord.id)
        .filter(EncryptedRecord.user_id == user_id)
        .all()
    )
    for collection, _ in rows:
        if collection in counts:
            counts[collection] += 1
    return counts


def reset_domain_records(db: Session, user_id: int, collections: frozenset[str]) -> None:
    """Delete one owner subset. Other domains and unknown ciphertext stay."""
    names = tuple(sorted(collections))
    if not names:
        return
    db.query(EncryptedRecordIndex).filter(
        EncryptedRecordIndex.user_id == user_id,
        EncryptedRecordIndex.collection.in_(names),
    ).delete(synchronize_session=False)
    db.query(EncryptedRecord).filter(
        EncryptedRecord.user_id == user_id,
        EncryptedRecord.collection.in_(names),
    ).delete(synchronize_session=False)


def wipe_encrypted_user_data(db: Session, user_id: int) -> None:
    stage_ids = db.query(VaultRestoreStage.id).filter(VaultRestoreStage.user_id == user_id)
    db.query(VaultRestoreBatch).filter(VaultRestoreBatch.stage_id.in_(stage_ids)).delete(
        synchronize_session=False
    )
    db.query(VaultRestoreStage).filter(VaultRestoreStage.user_id == user_id).delete(
        synchronize_session=False
    )
    db.query(EncryptedRecordIndex).filter(EncryptedRecordIndex.user_id == user_id).delete(
        synchronize_session=False
    )
    db.query(EncryptedRecord).filter(EncryptedRecord.user_id == user_id).delete(
        synchronize_session=False
    )
    db.query(UserVault).filter(UserVault.user_id == user_id).delete(synchronize_session=False)
    from apps.finance.backend.services.ledger_crypto import destroy_ledger_key

    destroy_ledger_key(db, user_id)


# Recovery returns only ciphertext. Read through one cursor so the manifest and
# records describe one database snapshot, not independently paginated collections.
MAX_RECOVERY_RECORDS = 10_000
MAX_RECOVERY_CIPHERTEXT_CHARS = 24 * 1024 * 1024


def recovery_snapshot(db: Session, user_id: int) -> dict[str, Any]:
    counts = dict.fromkeys(sorted(COLLECTION_POLICY.recovery), 0)
    records: list[dict[str, Any]] = []
    size = 0
    rows = (
        db.query(EncryptedRecord)
        .filter(EncryptedRecord.user_id == user_id)
        .order_by(EncryptedRecord.collection, EncryptedRecord.client_id)
        .yield_per(100)
    )
    for row in rows:
        if row.collection not in counts:
            raise HTTPException(
                422, "Recovery cannot include an unsupported collection. Update the app."
            )
        versions = schema_versions_for(row.collection)
        if row.schema_version not in versions or row.key_version < 1:
            raise HTTPException(
                422, "Recovery cannot include an unsupported record version. Update the app."
            )
        size += len(row.ciphertext_b64)
        if len(records) >= MAX_RECOVERY_RECORDS or size > MAX_RECOVERY_CIPHERTEXT_CHARS:
            raise HTTPException(
                413, "Vault exceeds the portable recovery limit. No partial backup was created."
            )
        counts[row.collection] += 1
        records.append(
            {
                "collection": row.collection,
                "client_id": row.client_id,
                "ciphertext_b64": row.ciphertext_b64,
                "schema_version": row.schema_version,
                "key_version": row.key_version,
                "revision": row.revision,
                "updated_at": row.updated_at.isoformat(),
            }
        )
    return {
        "fingerprint": snapshot_fingerprint(records),
        "collections": [
            {
                "collection": name,
                "schema_versions": list(schema_versions_for(name)),
                "count": count,
            }
            for name, count in counts.items()
        ],
        "records": records,
    }


def snapshot_fingerprint(records: list[dict[str, Any]]) -> str:
    digest = hashlib.sha256()
    for row in sorted(records, key=lambda r: (r["collection"], r["client_id"])):
        digest.update(
            json.dumps(
                [
                    row["collection"],
                    row["client_id"],
                    row["revision"],
                    row["schema_version"],
                    row["key_version"],
                    row["ciphertext_b64"],
                ],
                separators=(",", ":"),
            ).encode()
        )
    return digest.hexdigest()
