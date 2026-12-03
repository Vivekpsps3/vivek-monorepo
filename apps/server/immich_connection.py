"""Owner-scoped Immich probe. The API key is not stored or logged."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import traceback
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from apps.server.auth import Principal, require_principal
from apps.server.database import get_db, release_for_provider_io
from apps.server.identity.challenge_auth import _normalize_origin

router = APIRouter(prefix="/api/photos/immich", tags=["photos"])
logger = logging.getLogger("apps.server.immich_connection")

VERSION_PATH = "/api/server/version"
ME_PATH = "/api/users/me"
_USER_ID = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_REDACTIONS = (
    (re.compile(r'(?i)("api_key"\s*:\s*")(.*?)(")'), r"\1[redacted]\3"),
    (re.compile(r"(?i)(x-api-key\s*[:=]\s*)(\S+)"), r"\1[redacted]"),
    (re.compile(r"(?i)([?&]apiKey=)[^&\s\"'<>]*"), r"\1[redacted]"),
    (re.compile(r"(?i)([?&]api_key=)[^&\s\"'<>]*"), r"\1[redacted]"),
)
_transport: httpx.BaseTransport | None = None

MISSING = "Enter a photo server address and API key."
BAD_ORIGIN = "Check the photo server address and try again."
NOT_ALLOWED = "Immich origin is not allowed."


def _redact(value: str) -> str:
    for pattern, replacement in _REDACTIONS:
        value = pattern.sub(replacement, value)
    return value


class ImmichSecretFilter(logging.Filter):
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


def redact_immich_logs() -> None:
    loggers = [
        logging.getLogger(),
        *[
            item
            for item in logging.Logger.manager.loggerDict.values()
            if isinstance(item, logging.Logger)
        ],
    ]
    for item in loggers:
        for handler in item.handlers:
            if not any(isinstance(existing, ImmichSecretFilter) for existing in handler.filters):
                handler.addFilter(ImmichSecretFilter())


def allowed_origins() -> frozenset[str]:
    raw = os.getenv("IMMICH_ALLOWED_ORIGINS", "")
    return frozenset(
        origin for item in raw.split(",") if (origin := _normalize_origin(item)) is not None
    )


def _client() -> httpx.Client:
    kwargs: dict[str, Any] = {"timeout": 5.0, "follow_redirects": False}
    if _transport is not None:
        kwargs["transport"] = _transport
    return httpx.Client(**kwargs)


def _call(client: httpx.Client, origin: str, api_key: str, path: str) -> tuple[int, str]:
    try:
        response = client.get(
            f"{origin}{path}",
            headers={"x-api-key": api_key, "Accept": "application/json"},
        )
    except Exception:
        logger.info("immich_probe_unreachable")
        return 0, ""
    if response.status_code != 200:
        return response.status_code, ""
    return response.status_code, response.text


def _version(payload: object) -> tuple[int, int, int] | None:
    if not isinstance(payload, dict):
        return None
    major, minor, patch = payload.get("major"), payload.get("minor"), payload.get("patch")
    if type(major) is not int or type(minor) is not int or type(patch) is not int:
        return None
    if not 0 <= major <= 999 or not 0 <= minor <= 999 or not 0 <= patch <= 999:
        return None
    return major, minor, patch


def _user_id(payload: object) -> str | None:
    if not isinstance(payload, dict):
        return None
    user_id = payload.get("id")
    if not isinstance(user_id, str) or _USER_ID.fullmatch(user_id) is None:
        return None
    return user_id


def _result(state: str, origin: str, version: str | None = None) -> dict[str, Any]:
    return {"state": state, "origin": origin, "version": version, "immich_user_id": None}


def probe_immich(origin: str, api_key: str) -> dict[str, Any]:
    """Call version, then the key owner, and return no secret."""
    with _client() as client:
        status, body = _call(client, origin, api_key, VERSION_PATH)
        if status in {401, 403}:
            return _result("rejected", origin)
        if status != 200:
            return _result("unreachable", origin)
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            return _result("unreachable", origin)
        version = _version(parsed)
        if version is None:
            return _result("unreachable", origin)
        text = f"{version[0]}.{version[1]}.{version[2]}"
        if version[0] != 3 or version[1] != 3:
            return _result("unsupported_version", origin, text)
        status, body = _call(client, origin, api_key, ME_PATH)
        if status != 200:
            return _result("rejected", origin, text)
        try:
            me = json.loads(body)
        except json.JSONDecodeError:
            return _result("rejected", origin, text)
        user_id = _user_id(me)
        if user_id is None:
            return _result("rejected", origin, text)
        return {
            "state": "connected",
            "origin": origin,
            "version": text,
            "immich_user_id": user_id,
        }


def _invalid(detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": detail},
        headers={"Cache-Control": "no-store, private"},
    )


@router.post("/probe")
async def probe_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    raw = await request.body()
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _invalid(MISSING)
    if not isinstance(payload, dict) or set(payload) - {"origin", "api_key"}:
        return _invalid(MISSING)
    origin_value = payload.get("origin")
    api_key = payload.get("api_key")
    payload.clear()
    if (
        not isinstance(origin_value, str)
        or not isinstance(api_key, str)
        or not origin_value.strip()
        or not api_key.strip()
    ):
        return _invalid(MISSING)
    if len(origin_value) > 300 or len(api_key) > 512:
        return _invalid(BAD_ORIGIN)
    origin = _normalize_origin(origin_value)
    if origin is None:
        return _invalid(BAD_ORIGIN)
    if origin not in allowed_origins():
        return _invalid(NOT_ALLOWED)
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(probe_immich, origin, api_key)
    except Exception:
        logger.info("immich_probe_unreachable")
        result = _result("unreachable", origin)
    logger.info(
        "immich_probe owner=%s state=%s version=%s",
        principal.id,
        result["state"],
        result["version"] or "",
    )
    return JSONResponse(result, headers={"Cache-Control": "no-store, private"})
