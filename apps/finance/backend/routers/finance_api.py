"""Plaintext Finance API after the owner enables ledger access.

Until enable, authenticated callers receive 403 finance_api_disabled.
Retired /api/transactions stays 404 through the factory catch-all.
"""

from __future__ import annotations

import re
import secrets
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from sqlalchemy.orm import Session

from apps.finance.backend.models import EncryptedRecord, utc_now
from apps.finance.backend.services.encrypted_storage import LEDGER_COLLECTIONS
from apps.finance.backend.services.ledger_crypto import (
    decrypt_record,
    encrypt_record,
    ledger_enabled,
    list_plain,
    require_ledger_key,
)
from apps.server.auth import Principal, require_principal
from apps.server.database import get_db
from apps.server.errors import APIError
from apps.server.path_ids import MAX_PATH_ID


def _record_id(value: object) -> int:
    try:
        if re.fullmatch(r"[+-]?[0-9]+", str(value)):
            parsed = int(str(value))
            if 1 <= parsed <= MAX_PATH_ID:
                return parsed
    except ValueError:
        pass
    raise APIError(404, "not_found", "Record not found")


RecordId = Annotated[int, BeforeValidator(_record_id)]

router = APIRouter(prefix="/api/finance", tags=["finance api"])

COLLECTION_ROUTES = {
    "accounts": "bank_accounts",
    "assets": "assets",
    "liabilities": "liabilities",
    "holdings": "holdings",
    "jobs": "job_incomes",
    "bills": "fixed_expenses",
    "subscriptions": "subscriptions",
    "planning-profiles": "planning_profiles",
}


def _page(items: list[dict], limit: int, offset: int) -> dict:
    sliced = items[offset : offset + limit]
    return {"items": sliced, "total": len(items), "limit": limit, "offset": offset}


def _records(db: Session, user_id: int, collection: str) -> list[dict]:
    return [
        row["record"]
        for row in list_plain(db, user_id, collection)
        if isinstance(row["record"], dict)
    ]


def _amount(value: Any) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return 0.0 if number != number else number


class TransactionIn(BaseModel):
    model_config = ConfigDict(extra="allow")
    date: str = Field(min_length=8, max_length=32)
    type: str = Field(min_length=1, max_length=32)
    category: str = Field(min_length=1, max_length=80)
    amount: float
    description: str | None = None


def _next_id(records: list[dict]) -> int:
    ids = [int(row["id"]) for row in records if isinstance(row.get("id"), int)]
    return (max(ids) if ids else 0) + 1


def _find(
    db: Session, user_id: int, collection: str, record_id: int
) -> tuple[EncryptedRecord, dict, bytes]:
    key = require_ledger_key(db, user_id)
    rows = (
        db.query(EncryptedRecord)
        .filter(EncryptedRecord.user_id == user_id, EncryptedRecord.collection == collection)
        .all()
    )
    for row in rows:
        payload = decrypt_record(key, row)
        if isinstance(payload, dict) and payload.get("id") == record_id:
            return row, payload, key
    raise APIError(404, "not_found", "Record not found")


@router.get("/status")
def finance_status(
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    enabled = ledger_enabled(db, principal.id)
    if not enabled:
        raise APIError(
            403,
            "finance_api_disabled",
            "Enable Finance API access in Settings before using these routes.",
        )
    return {"enabled": True, "collections": sorted(LEDGER_COLLECTIONS)}


@router.get("/transactions")
def list_transactions(
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    return _page(list_plain(db, principal.id, "transactions"), limit, offset)


@router.post("/transactions", status_code=201)
def create_transaction(
    body: TransactionIn,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    key = require_ledger_key(db, principal.id)
    existing = _records(db, principal.id, "transactions")
    record = body.model_dump()
    record["id"] = _next_id(existing)
    client_id = f"txn_{secrets.token_hex(8)}"
    now = utc_now()
    row = EncryptedRecord(
        user_id=principal.id,
        collection="transactions",
        client_id=client_id,
        ciphertext_b64=encrypt_record(key, record, "transactions", client_id, 2, 1),
        schema_version=2,
        key_version=1,
        revision=1,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.flush()
    return {"client_id": client_id, "revision": 1, "record": record}


@router.get("/transactions/{record_id}")
def read_transaction(
    record_id: RecordId,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    row, payload, _key = _find(db, principal.id, "transactions", record_id)
    return {"client_id": row.client_id, "revision": row.revision, "record": payload}


@router.put("/transactions/{record_id}")
def update_transaction(
    record_id: RecordId,
    body: TransactionIn,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    row, payload, key = _find(db, principal.id, "transactions", record_id)
    updated = {**payload, **body.model_dump(), "id": record_id}
    row.ciphertext_b64 = encrypt_record(
        key, updated, "transactions", row.client_id, row.schema_version, row.key_version
    )
    row.revision = int(row.revision) + 1
    row.updated_at = utc_now()
    db.flush()
    return {"client_id": row.client_id, "revision": row.revision, "record": updated}


@router.delete("/transactions/{record_id}", status_code=204)
def delete_transaction(
    record_id: RecordId,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    row, _payload, _key = _find(db, principal.id, "transactions", record_id)
    db.delete(row)
    db.flush()


def _collection_list(name: str):
    collection = COLLECTION_ROUTES[name]

    def handler(
        principal: Principal = Depends(require_principal),
        db: Session = Depends(get_db, scope="function"),
        limit: int = Query(default=50, ge=1, le=200),
        offset: int = Query(default=0, ge=0),
    ):
        return _page(list_plain(db, principal.id, collection), limit, offset)

    handler.__name__ = f"list_{name.replace('-', '_')}"
    return handler


for _name in COLLECTION_ROUTES:
    router.add_api_route(f"/{_name}", _collection_list(_name), methods=["GET"])


@router.get("/totals")
def totals(
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    transactions = _records(db, principal.id, "transactions")
    income = sum(_amount(row.get("amount")) for row in transactions if row.get("type") == "income")
    spending = sum(
        _amount(row.get("amount")) for row in transactions if row.get("type") == "expense"
    )
    return {
        "income": income,
        "spending": spending,
        "net": income - spending,
        "count": len(transactions),
    }


@router.get("/cashflow")
def cashflow(
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    jobs = _records(db, principal.id, "job_incomes")
    bills = _records(db, principal.id, "fixed_expenses")
    subscriptions = _records(db, principal.id, "subscriptions")
    income = sum(
        _amount(row.get("amount") or row.get("net_pay") or row.get("gross_pay")) for row in jobs
    )
    outflow = sum(_amount(row.get("amount")) for row in bills) + sum(
        _amount(row.get("amount")) for row in subscriptions
    )
    return {"income": income, "outflow": outflow, "net": income - outflow}


@router.get("/net-worth")
def net_worth(
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    assets = _records(db, principal.id, "assets")
    liabilities = _records(db, principal.id, "liabilities")
    holdings = _records(db, principal.id, "holdings")
    asset_total = sum(_amount(row.get("current_value")) for row in assets)
    liability_total = sum(
        _amount(row.get("current_balance") or row.get("balance") or row.get("amount"))
        for row in liabilities
    )
    holding_total = 0.0
    for row in holdings:
        if row.get("lifecycle_status") in {"inactive", "staged"}:
            continue
        if row.get("market_value") is not None:
            holding_total += _amount(row.get("market_value"))
        elif row.get("value") is not None:
            holding_total += _amount(row.get("value"))
        else:
            holding_total += _amount(row.get("shares")) * _amount(
                row.get("current_price") or row.get("purchase_price")
            )
    return {
        "assets": asset_total,
        "holdings": holding_total,
        "liabilities": liability_total,
        "net_worth": asset_total + holding_total - liability_total,
    }


@router.get("/planning-profiles/{record_id}/simulate")
def simulate_profile(
    record_id: RecordId,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    _row, payload, _key = _find(db, principal.id, "planning_profiles", record_id)
    return {
        "profile": payload,
        "note": "Simulation stays a read of the saved profile inputs. Path generation remains in the browser planner.",
    }


@router.post("/imports/preview")
def import_preview(
    body: dict,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    require_ledger_key(db, principal.id)
    rows = body.get("rows") if isinstance(body, dict) else None
    if not isinstance(rows, list):
        raise APIError(
            422,
            "validation_error",
            "Send preview rows.",
            field_errors={"rows": "Expected a list"},
        )
    existing = {
        row.get("dedupe_key")
        for row in _records(db, principal.id, "transactions")
        if row.get("dedupe_key")
    }
    preview = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        key = row.get("dedupe_key")
        preview.append({**row, "status": "duplicate" if key in existing else "new"})
    return {"rows": preview}


@router.post("/imports/commit")
def import_commit(
    body: dict,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
):
    key = require_ledger_key(db, principal.id)
    rows = body.get("rows") if isinstance(body, dict) else None
    if not isinstance(rows, list):
        raise APIError(
            422,
            "validation_error",
            "Send rows to commit.",
            field_errors={"rows": "Expected a list"},
        )
    existing = _records(db, principal.id, "transactions")
    next_id = _next_id(existing)
    created = []
    now = utc_now()
    for row in rows:
        if not isinstance(row, dict) or row.get("status") == "duplicate":
            continue
        record = {
            "id": next_id,
            "date": row.get("date"),
            "type": row.get("type") or "expense",
            "category": row.get("category") or "Imported",
            "amount": row.get("amount") or 0,
            "description": row.get("description"),
            "source": "import",
            "dedupe_key": row.get("dedupe_key"),
        }
        client_id = f"txn_{secrets.token_hex(8)}"
        db.add(
            EncryptedRecord(
                user_id=principal.id,
                collection="transactions",
                client_id=client_id,
                ciphertext_b64=encrypt_record(key, record, "transactions", client_id, 2, 1),
                schema_version=2,
                key_version=1,
                revision=1,
                created_at=now,
                updated_at=now,
            )
        )
        created.append(record)
        next_id += 1
    db.flush()
    return {"created": created, "count": len(created)}
