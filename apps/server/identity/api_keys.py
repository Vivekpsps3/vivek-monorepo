"""Owner API keys. Raw secrets are returned once and stored as HMAC hashes."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import traceback
from datetime import timedelta
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from apps.server.auth import Principal, require_session
from apps.server.database import get_db
from apps.server.errors import APIError
from apps.server.identity.challenge_auth import (
    PURPOSE_API_KEY_MINT,
    PURPOSE_API_KEY_ROTATE,
    bound_challenge_origin,
    verify_challenge,
)
from apps.server.identity.models import ApiKey, User
from apps.server.identity.session import get_current_user, utc_now_naive
from apps.server.path_ids import MAX_PATH_ID

router = APIRouter(prefix="/api/account/api-keys", tags=["api keys"])


def _key_row_id(value: object) -> int:
    try:
        if re.fullmatch(r"[+-]?[0-9]+", str(value)):
            parsed = int(str(value))
            if 1 <= parsed <= MAX_PATH_ID:
                return parsed
    except ValueError:
        pass
    raise APIError(404, "api_key_not_found", "API key not found")


KeyRowId = Annotated[int, BeforeValidator(_key_row_id)]

KIND = "usr"
DEFAULT_SCOPES = (
    "account:read",
    "town:read",
    "town:write",
    "travel:read",
    "travel:write",
    "media:read",
    "media:write",
    "search:read",
)
ALL_SCOPES = frozenset(
    {
        *DEFAULT_SCOPES,
        "world:read",
        "world:write",
        "pixels:read",
        "finance:read",
        "finance:write",
    }
)
DEFAULT_EXPIRY_DAYS = 90
MAX_EXPIRY_DAYS = 365
ROTATE_OVERLAP = timedelta(hours=24)
MAX_KEYS = 20
_KEY_RE = re.compile(r"^vk_(usr)_(dev|live)_([A-Za-z0-9]{8,32})_([A-Za-z0-9_-]{16,128})$")
_pepper_cache: dict[str, bytes] = {}


def _environment() -> str:
    release = os.getenv("SITE_RELEASE", "development").strip().lower()
    return "live" if release not in {"", "development", "test", "dev"} else "dev"


def _sqlite_file() -> str | None:
    url = os.getenv("SITE_DATABASE_URL", "")
    if url.startswith("sqlite:///") and url != "sqlite:///:memory:":
        path = url.removeprefix("sqlite:///")
        if path.startswith("/"):
            return path
    return None


def api_key_pepper() -> bytes:
    configured = os.getenv("SITE_API_KEY_PEPPER", "").strip()
    if configured:
        return hashlib.sha256(configured.encode()).digest()
    cache_key = _sqlite_file() or "memory"
    cached = _pepper_cache.get(cache_key)
    if cached:
        return cached
    path = _sqlite_file()
    if path:
        secret_path = path + ".api-key-pepper"
        try:
            raw = Path(secret_path).read_bytes()
            if len(raw) >= 32:
                _pepper_cache[cache_key] = raw[:32]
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
            _pepper_cache[cache_key] = fresh
            return fresh
        except OSError:
            try:
                raw = Path(secret_path).read_bytes()
                if len(raw) >= 32:
                    _pepper_cache[cache_key] = raw[:32]
                    return raw[:32]
            except OSError:
                pass
    fresh = secrets.token_bytes(32)
    _pepper_cache[cache_key] = fresh
    return fresh


def hash_secret(secret: str) -> str:
    return hmac.new(api_key_pepper(), secret.encode(), hashlib.sha256).hexdigest()


def parse_key(raw: str) -> tuple[str, str, str, str] | None:
    match = _KEY_RE.fullmatch(raw.strip())
    if not match:
        return None
    return match.group(1), match.group(2), match.group(3), match.group(4)


def mint_secret() -> tuple[str, str, str]:
    key_id = secrets.token_hex(8)
    secret = secrets.token_urlsafe(32)
    env = _environment()
    token = f"vk_{KIND}_{env}_{key_id}_{secret}"
    return key_id, secret, token


def public_key(row: ApiKey) -> dict:
    return {
        "id": row.id,
        "key_id": row.key_id,
        "kind": row.kind,
        "environment": row.environment,
        "name": row.name,
        "prefix": f"vk_{row.kind}_{row.environment}_{row.key_id}",
        "last4": row.last4,
        "scopes": json.loads(row.scopes),
        "expires_at": row.expires_at.isoformat(),
        "revoked_at": row.revoked_at.isoformat() if row.revoked_at else None,
        "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
        "created_at": row.created_at.isoformat(),
        "overlap_until": (
            row.previous_valid_until.isoformat() if row.previous_valid_until else None
        ),
    }


def _normalize_scopes(scopes: list[str] | None) -> list[str]:
    chosen = scopes if scopes else list(DEFAULT_SCOPES)
    cleaned: list[str] = []
    for scope in chosen:
        if scope not in ALL_SCOPES:
            raise APIError(
                422,
                "validation_error",
                "Choose known API key scopes.",
                field_errors={"scopes": "Unknown scope"},
            )
        if scope not in cleaned:
            cleaned.append(scope)
    if "finance:write" in cleaned and "finance:read" not in cleaned:
        cleaned.append("finance:read")
    if "town:write" in cleaned and "town:read" not in cleaned:
        cleaned.append("town:read")
    if "travel:write" in cleaned and "travel:read" not in cleaned:
        cleaned.append("travel:read")
    if "media:write" in cleaned and "media:read" not in cleaned:
        cleaned.append("media:read")
    if "world:write" in cleaned and "world:read" not in cleaned:
        cleaned.append("world:read")
    return cleaned


def _expiry(days: int | None):
    lifetime = DEFAULT_EXPIRY_DAYS if days is None else days
    if lifetime < 1 or lifetime > MAX_EXPIRY_DAYS:
        raise APIError(
            422,
            "validation_error",
            "Choose an expiry from 1 to 365 days.",
            field_errors={"expires_in_days": "Use 1 to 365 days"},
        )
    return utc_now_naive() + timedelta(days=lifetime)


class ChallengeProof(BaseModel):
    model_config = ConfigDict(extra="forbid")
    challenge_id: str = Field(min_length=1, max_length=128)
    challenge: str = Field(min_length=1, max_length=256)
    message: str = Field(min_length=1, max_length=1024)
    signature_b64: str = Field(min_length=1, max_length=256)


class MintIn(ChallengeProof):
    name: str = Field(min_length=1, max_length=80)
    scopes: list[str] | None = None
    expires_in_days: int | None = Field(default=None, ge=1, le=MAX_EXPIRY_DAYS)
    finance: bool = False

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Enter a name")
        return name


class RotateIn(ChallengeProof):
    pass


class RenewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expires_in_days: int | None = Field(default=None, ge=1, le=MAX_EXPIRY_DAYS)


def _consume_proof(db: Session, user: User, request: Request, body: ChallengeProof, purpose: str):
    origin = bound_challenge_origin(request, purpose)
    if not verify_challenge(
        db,
        user,
        body.challenge_id,
        body.challenge,
        body.message,
        body.signature_b64,
        origin,
        purpose,
    ):
        raise APIError(
            403,
            "challenge_required",
            "Confirm this action with your vault passphrase.",
        )


def authenticate_bearer(db: Session, raw: str) -> tuple[Principal, ApiKey]:
    parsed = parse_key(raw)
    if parsed is None:
        raise APIError(401, "invalid_api_key", "Invalid or expired API key")
    _kind, _env, key_id, secret = parsed
    row = db.query(ApiKey).filter(ApiKey.key_id == key_id).first()
    if row is None:
        raise APIError(401, "invalid_api_key", "Invalid or expired API key")
    now = utc_now_naive()
    digest = hash_secret(secret)
    current = hmac.compare_digest(row.secret_hash, digest)
    previous = (
        row.previous_secret_hash
        and row.previous_valid_until
        and row.previous_valid_until > now
        and hmac.compare_digest(row.previous_secret_hash, digest)
    )
    if not current and not previous:
        raise APIError(401, "invalid_api_key", "Invalid or expired API key")
    if row.revoked_at is not None:
        raise APIError(401, "revoked_api_key", "This API key was revoked")
    if row.expires_at <= now:
        raise APIError(401, "expired_api_key", "This API key expired")
    user = db.query(User).filter(User.id == row.user_id).first()
    if not user or not user.is_active:
        raise APIError(401, "invalid_api_key", "Invalid or expired API key")
    row.last_used_at = now
    username = user.username if isinstance(user.username, str) else None
    display_name = user.display_name if isinstance(user.display_name, str) else None
    scopes = frozenset(json.loads(row.scopes))
    principal = Principal(
        int(user.id),
        username,
        display_name or username or "You",
        auth="bearer",
        scopes=scopes,
        key_id=row.key_id,
    )
    return principal, row


def _redact(value: str) -> str:
    value = re.sub(r"(?i)(authorization:\s*bearer\s+)\S+", r"\1[redacted]", value)
    value = re.sub(r"(?i)(bearer\s+)vk_[A-Za-z0-9_-]+", r"\1[redacted]", value)
    value = re.sub(r"vk_[A-Za-z0-9_-]+", "vk_[redacted]", value)
    return value


class ApiKeyLogFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        redacted = _redact(message)
        if redacted != message:
            record.msg, record.args = redacted, ()
        if record.exc_info:
            rendered = "".join(traceback.format_exception(*record.exc_info))
            redacted_trace = _redact(rendered)
            if redacted_trace != rendered:
                record.exc_text = redacted_trace
                record.exc_info = None
        elif record.exc_text:
            record.exc_text = _redact(record.exc_text)
        return True


def redact_api_key_logs() -> None:
    loggers = [
        logging.getLogger(),
        *[
            item
            for item in logging.Logger.manager.loggerDict.values()
            if isinstance(item, logging.Logger)
        ],
    ]
    for logger in loggers:
        for handler in logger.handlers:
            if not any(isinstance(item, ApiKeyLogFilter) for item in handler.filters):
                handler.addFilter(ApiKeyLogFilter())


@router.get("")
def list_keys(
    principal: Principal = Depends(require_session),
    db: Session = Depends(get_db, scope="function"),
):
    return [
        public_key(row)
        for row in db.query(ApiKey).filter(ApiKey.user_id == principal.id).order_by(ApiKey.id)
    ]


@router.post("", status_code=201)
def mint_key(
    body: MintIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db, scope="function"),
):
    scopes = _normalize_scopes(body.scopes)
    if body.finance and "finance:read" not in scopes:
        scopes.append("finance:read")
    if any(scope.startswith("finance:") for scope in scopes):
        from apps.finance.backend.services.ledger_crypto import ledger_enabled

        if not ledger_enabled(db, user.id):
            raise APIError(
                403,
                "finance_api_disabled",
                "Enable Finance API access in Settings before minting a Finance key.",
            )
    expires_at = _expiry(body.expires_in_days)
    active = db.query(ApiKey).filter(ApiKey.user_id == user.id, ApiKey.revoked_at.is_(None)).count()
    if active >= MAX_KEYS:
        raise APIError(409, "api_key_limit", "Revoke an unused key before creating another.")
    _consume_proof(db, user, request, body, PURPOSE_API_KEY_MINT)
    key_id, secret, token = mint_secret()
    row = ApiKey(
        user_id=user.id,
        key_id=key_id,
        kind=KIND,
        environment=_environment(),
        name=body.name,
        secret_hash=hash_secret(secret),
        last4=secret[-4:],
        scopes=json.dumps(scopes),
        expires_at=expires_at,
        created_at=utc_now_naive(),
    )
    db.add(row)
    db.flush()
    return {**public_key(row), "token": token}


@router.post("/{key_id}/renew")
def renew_key(
    key_id: KeyRowId,
    body: RenewIn,
    principal: Principal = Depends(require_session),
    db: Session = Depends(get_db, scope="function"),
):
    row = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.user_id == principal.id).first()
    if row is None or row.revoked_at is not None:
        raise APIError(404, "api_key_not_found", "API key not found")
    row.expires_at = _expiry(body.expires_in_days)
    db.flush()
    return public_key(row)


@router.post("/{key_id}/rotate")
def rotate_key(
    key_id: KeyRowId,
    body: RotateIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db, scope="function"),
):
    row = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.user_id == user.id).first()
    if row is None or row.revoked_at is not None:
        raise APIError(404, "api_key_not_found", "API key not found")
    _consume_proof(db, user, request, body, PURPOSE_API_KEY_ROTATE)
    _new_id, secret, token = mint_secret()
    # Keep the public key id so automations only swap the secret suffix.
    token = f"vk_{row.kind}_{row.environment}_{row.key_id}_{secret}"
    now = utc_now_naive()
    row.previous_secret_hash = row.secret_hash
    row.previous_valid_until = now + ROTATE_OVERLAP
    row.secret_hash = hash_secret(secret)
    row.last4 = secret[-4:]
    db.flush()
    return {**public_key(row), "token": token}


@router.delete("/{key_id}", status_code=204)
def revoke_key(
    key_id: KeyRowId,
    principal: Principal = Depends(require_session),
    db: Session = Depends(get_db, scope="function"),
):
    row = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.user_id == principal.id).first()
    if row is None:
        raise APIError(404, "api_key_not_found", "API key not found")
    if row.revoked_at is None:
        row.revoked_at = utc_now_naive()
        row.previous_secret_hash = None
        row.previous_valid_until = None
    db.flush()
