"""Decrypt and re-encrypt ledger records with the owner-enabled child key."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
from pathlib import Path
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy.orm import Session

from apps.finance.backend.models import EncryptedRecord, FinanceLedgerKey, utc_now
from apps.finance.backend.services.encrypted_storage import LEDGER_COLLECTIONS
from apps.server.errors import APIError

_WRAP_CACHE: dict[str, bytes] = {}


def _sqlite_file() -> str | None:
    url = os.getenv("SITE_DATABASE_URL", "")
    if url.startswith("sqlite:///") and url != "sqlite:///:memory:":
        path = url.removeprefix("sqlite:///")
        if path.startswith("/"):
            return path
    return None


def wrap_secret() -> bytes:
    configured = os.getenv("FINANCE_API_WRAP_SECRET", "").strip()
    if configured:
        return hashlib.sha256(configured.encode()).digest()
    cache_key = _sqlite_file() or "memory"
    cached = _WRAP_CACHE.get(cache_key)
    if cached:
        return cached
    path = _sqlite_file()
    if path:
        secret_path = path + ".finance-api-wrap"
        try:
            raw = Path(secret_path).read_bytes()
            if len(raw) >= 32:
                _WRAP_CACHE[cache_key] = raw[:32]
                return raw[:32]
        except OSError:
            pass
        fresh = secrets.token_bytes(32)
        try:
            fd = os.open(secret_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            try:
                os.write(fd, fresh)
            finally:
                os.close(fd)
            _WRAP_CACHE[cache_key] = fresh
            return fresh
        except OSError:
            try:
                raw = Path(secret_path).read_bytes()
                if len(raw) >= 32:
                    _WRAP_CACHE[cache_key] = raw[:32]
                    return raw[:32]
            except OSError:
                pass
    fresh = secrets.token_bytes(32)
    _WRAP_CACHE[cache_key] = fresh
    return fresh


def wrap_ledger_key(raw: bytes) -> str:
    iv = secrets.token_bytes(12)
    packed = iv + AESGCM(wrap_secret()).encrypt(iv, raw, b"finance-ledger-wrap-v1")
    return base64.b64encode(packed).decode()


def unwrap_ledger_key(wrapped_b64: str) -> bytes:
    packed = base64.b64decode(wrapped_b64)
    iv, body = packed[:12], packed[12:]
    return AESGCM(wrap_secret()).decrypt(iv, body, b"finance-ledger-wrap-v1")


def ledger_enabled(db: Session, user_id: int) -> bool:
    return (
        db.query(FinanceLedgerKey.id).filter(FinanceLedgerKey.user_id == user_id).first()
        is not None
    )


def require_ledger_key(db: Session, user_id: int) -> bytes:
    row = db.query(FinanceLedgerKey).filter(FinanceLedgerKey.user_id == user_id).first()
    if row is None:
        raise APIError(
            403,
            "finance_api_disabled",
            "Enable Finance API access in Settings before using these routes.",
        )
    try:
        key = unwrap_ledger_key(row.wrapped_key_b64)
    except Exception as exc:
        raise APIError(
            403,
            "finance_api_disabled",
            "Enable Finance API access in Settings before using these routes.",
        ) from exc
    if len(key) != 32:
        raise APIError(
            403,
            "finance_api_disabled",
            "Enable Finance API access in Settings before using these routes.",
        )
    return key


def store_ledger_key(db: Session, user_id: int, raw: bytes) -> None:
    if len(raw) != 32:
        raise APIError(
            422,
            "validation_error",
            "The ledger key must be 32 bytes.",
            field_errors={"ledger_key_b64": "Expected 32 bytes"},
        )
    wrapped = wrap_ledger_key(raw)
    row = db.query(FinanceLedgerKey).filter(FinanceLedgerKey.user_id == user_id).first()
    now = utc_now()
    if row is None:
        db.add(
            FinanceLedgerKey(
                user_id=user_id, wrapped_key_b64=wrapped, created_at=now, updated_at=now
            )
        )
    else:
        row.wrapped_key_b64 = wrapped
        row.updated_at = now
    db.flush()


def destroy_ledger_key(db: Session, user_id: int) -> None:
    db.query(FinanceLedgerKey).filter(FinanceLedgerKey.user_id == user_id).delete(
        synchronize_session=False
    )
    db.flush()


def _aad(collection: str, client_id: str, schema_version: int, key_version: int) -> bytes | None:
    if schema_version == 1:
        return None
    if schema_version == 2:
        return json.dumps(
            [collection, client_id, schema_version, key_version], separators=(",", ":")
        ).encode()
    raise APIError(422, "unsupported_record", "A ledger record uses an unsupported schema.")


def decrypt_record(key: bytes, row: EncryptedRecord) -> Any:
    packed = base64.b64decode(row.ciphertext_b64)
    iv, body = packed[:12], packed[12:]
    plain = AESGCM(key).decrypt(
        iv, body, _aad(row.collection, row.client_id, row.schema_version, row.key_version)
    )
    return json.loads(plain.decode())


def encrypt_record(
    key: bytes,
    value: Any,
    collection: str,
    client_id: str,
    schema_version: int,
    key_version: int,
) -> str:
    iv = secrets.token_bytes(12)
    plain = json.dumps(value, separators=(",", ":")).encode()
    packed = iv + AESGCM(key).encrypt(
        iv, plain, _aad(collection, client_id, schema_version, key_version)
    )
    return base64.b64encode(packed).decode()


def list_plain(db: Session, user_id: int, collection: str) -> list[dict]:
    if collection not in LEDGER_COLLECTIONS:
        raise APIError(404, "not_found", "Not found")
    key = require_ledger_key(db, user_id)
    rows = (
        db.query(EncryptedRecord)
        .filter(EncryptedRecord.user_id == user_id, EncryptedRecord.collection == collection)
        .order_by(EncryptedRecord.id)
        .all()
    )
    items = []
    for row in rows:
        payload = decrypt_record(key, row)
        if isinstance(payload, dict):
            payload = {**payload, "id": payload.get("id"), "client_id": row.client_id}
        items.append(
            {
                "client_id": row.client_id,
                "revision": row.revision,
                "schema_version": row.schema_version,
                "record": payload,
            }
        )
    return items
