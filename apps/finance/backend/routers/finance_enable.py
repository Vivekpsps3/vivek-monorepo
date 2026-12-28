"""Session-only Finance API enable and disable. The browser posts only the child key."""

from __future__ import annotations

import base64

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from apps.finance.backend.services.ledger_crypto import (
    destroy_ledger_key,
    ledger_enabled,
    store_ledger_key,
)
from apps.server.database import get_db
from apps.server.errors import APIError
from apps.server.identity.models import User
from apps.server.identity.session import get_current_user

router = APIRouter(prefix="/api/account/finance-api", tags=["finance api"])


class EnableIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ledger_key_b64: str = Field(min_length=1, max_length=128)


@router.get("")
def finance_api_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db, scope="function"),
):
    return {"enabled": ledger_enabled(db, current_user.id)}


@router.post("")
def enable_finance_api(
    body: EnableIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db, scope="function"),
):
    try:
        raw = base64.b64decode(body.ledger_key_b64, validate=True)
    except Exception as exc:
        raise APIError(
            422,
            "validation_error",
            "The ledger key must be 32 bytes.",
            field_errors={"ledger_key_b64": "Expected base64"},
        ) from exc
    store_ledger_key(db, current_user.id, raw)
    return {"enabled": True}


@router.delete("", status_code=204)
def disable_finance_api(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db, scope="function"),
):
    destroy_ledger_key(db, current_user.id)
