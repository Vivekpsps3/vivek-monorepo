"""Owner-scoped Immich probe. The API key is not stored or logged."""

from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
import os
import re
import traceback
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session

from apps.server.auth import Principal, require_principal
from apps.server.database import get_db, release_for_provider_io
from apps.server.identity.challenge_auth import _normalize_origin

router = APIRouter(prefix="/api/photos/immich", tags=["photos"])
logger = logging.getLogger("apps.server.immich_connection")

VERSION_PATH = "/api/server/version"
ME_PATH = "/api/users/me"
BUCKET_PATH = "/api/timeline/bucket"
BUCKETS_PATH = "/api/timeline/buckets"
DAY_PAGE_SIZE = 50
MAX_THUMB_BYTES = 1_500_000
READ_LOG = "immich_read_unreachable"
_USER_ID = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_COLUMNS = ("ownerId", "visibility", "isTrashed", "fileCreatedAt", "localOffsetHours")
_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
_NO_STORE = {"Cache-Control": "no-store, private"}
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
DAY_FIELDS = "Enter a photo server address, API key, and day."
DAY_BAD = "Enter a day as YYYY-MM-DD."
MONTH_BAD = "Enter a month as YYYY-MM."
PAGE_BAD = "Show this day again."
THUMB_FIELDS = "Enter a photo server address, API key, and asset."
ASSET_BAD = "That photo could not be read."
THUMB_FAILED = "Thumbnail failed."
KEY_REJECTED = "The photo server rejected the key."
VERSION_BAD = "This Immich version is not supported."
SERVER_DOWN = "The photo server did not respond."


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


def _call(
    client: httpx.Client,
    origin: str,
    api_key: str,
    path: str,
    params: dict[str, str] | None = None,
    failure_log: str = "immich_probe_unreachable",
) -> tuple[int, str]:
    try:
        response = client.get(
            f"{origin}{path}",
            params=params,
            headers={"x-api-key": api_key, "Accept": "application/json"},
        )
    except Exception:
        logger.info(failure_log)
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
        return _probe(client, origin, api_key)


def _probe(
    client: httpx.Client,
    origin: str,
    api_key: str,
    failure_log: str = "immich_probe_unreachable",
) -> dict[str, Any]:
    status, body = _call(client, origin, api_key, VERSION_PATH, None, failure_log)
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
    if version[:2] not in {(3, 3), (3, 4)}:
        return _result("unsupported_version", origin, text)
    status, body = _call(client, origin, api_key, ME_PATH, None, failure_log)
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


def _valid_day(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return None
    if parsed.date().isoformat() != value:
        return None
    return value


def _decode_cursor(token: object) -> str | None:
    if not isinstance(token, str) or not token or len(token) > 128:
        return None
    padded = token + ("=" * (-len(token) % 4))
    try:
        asset_id = base64.urlsafe_b64decode(padded).decode()
    except (ValueError, UnicodeDecodeError, binascii.Error):
        return None
    if _USER_ID.fullmatch(asset_id) is None:
        return None
    return asset_id


def _encode_cursor(asset_id: str) -> str:
    return base64.urlsafe_b64encode(asset_id.encode()).decode().rstrip("=")


def _blank_excluded() -> dict[str, int]:
    return {"locked": 0, "trash": 0, "hidden": 0, "archive": 0, "partner": 0}


def _utc_text(instant: datetime) -> str:
    utc = instant.astimezone(UTC)
    millis = utc.microsecond // 1000
    return utc.strftime("%Y-%m-%dT%H:%M:%S.") + f"{millis:03d}Z"


def _civil(file_created_at: object, offset: object) -> tuple[str, str, str] | None:
    """Civil date is fileCreatedAt plus localOffsetHours, read as a UTC calendar date."""
    if isinstance(offset, bool) or not isinstance(offset, (int, float)):
        return None
    if not isinstance(file_created_at, str):
        return None
    hours = float(offset)
    if hours != hours or hours in {float("inf"), float("-inf")} or hours < -18 or hours > 18:
        return None
    text = file_created_at[:-1] + "+00:00" if file_created_at.endswith("Z") else file_created_at
    try:
        instant = datetime.fromisoformat(text)
    except ValueError:
        return None
    if instant.tzinfo is None:
        # Immich's timeline serializes a UTC SQL timestamp without a zone suffix.
        if text[10:11] != "T" or len(text) < 19:
            return None
        instant = instant.replace(tzinfo=UTC)
    instant = instant.astimezone(UTC)
    shifted = (instant + timedelta(hours=hours)).astimezone(UTC)
    return shifted.strftime("%Y-%m-%d"), shifted.strftime("%H:%M"), _utc_text(instant)


def _column_rows(payload: object) -> list[dict[str, Any]] | None:
    if not isinstance(payload, dict):
        return None
    ids = payload.get("id")
    if not isinstance(ids, list):
        return None
    columns: dict[str, list[Any]] = {}
    for key in _COLUMNS:
        value = payload.get(key)
        if not isinstance(value, list) or len(value) != len(ids):
            return None
        columns[key] = value
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for index, asset_id in enumerate(ids):
        if not isinstance(asset_id, str) or _USER_ID.fullmatch(asset_id) is None:
            return None
        if asset_id in seen:
            continue
        seen.add(asset_id)
        owner = columns["ownerId"][index]
        visibility = columns["visibility"][index]
        trashed = columns["isTrashed"][index]
        created = columns["fileCreatedAt"][index]
        offset = columns["localOffsetHours"][index]
        if (
            not isinstance(owner, str)
            or not isinstance(visibility, str)
            or type(trashed) is not bool
        ):
            return None
        if not isinstance(created, str):
            return None
        if offset is not None and type(offset) not in (int, float):
            return None
        rows.append(
            {
                "id": asset_id,
                "ownerId": owner,
                "visibility": visibility,
                "isTrashed": trashed,
                "fileCreatedAt": created,
                "localOffsetHours": offset,
            }
        )
    return rows


def _day_body(
    state: str,
    origin: str,
    day: str,
    version: str | None = None,
    assets: list[dict[str, Any]] | None = None,
    next_cursor: str | None = None,
    total: int = 0,
    empty: bool = False,
    missing: int = 0,
    excluded: dict[str, int] | None = None,
    user_id: str | None = None,
) -> dict[str, Any]:
    return {
        "state": state,
        "origin": origin,
        "date": day,
        "version": version,
        "immich_user_id": user_id,
        "assets": assets or [],
        "next_cursor": next_cursor,
        "total": total,
        "empty": empty,
        "missing_capture_date": missing,
        "excluded": excluded or _blank_excluded(),
    }


def _select_period(
    rows: list[dict[str, Any]], owner_id: str, period: str
) -> tuple[list[dict[str, Any]], int, dict[str, int]]:
    included: list[dict[str, Any]] = []
    missing = 0
    excluded = _blank_excluded()
    for row in rows:
        if row["ownerId"] != owner_id:
            excluded["partner"] += 1
            continue
        if row["isTrashed"]:
            excluded["trash"] += 1
            continue
        visibility = row["visibility"]
        if visibility in excluded:
            excluded[visibility] += 1
            continue
        if visibility != "timeline":
            continue
        located = _civil(row["fileCreatedAt"], row["localOffsetHours"])
        if located is None:
            missing += 1
            continue
        civil, clock, created = located
        if not civil.startswith(period):
            continue
        included.append(
            {
                "id": row["id"],
                "capture_date": civil,
                "file_created_at": created,
                "local_offset_hours": row["localOffsetHours"],
                "capture_clock": clock,
            }
        )
    return included, missing, excluded


def _slice_day(
    included: list[dict[str, Any]], cursor: str | None
) -> tuple[list[dict[str, Any]], str | None] | None:
    start = 0
    if cursor is not None:
        ids = [item["id"] for item in included]
        if cursor not in ids:
            return None
        start = ids.index(cursor) + 1
    chunk = included[start : start + DAY_PAGE_SIZE]
    next_cursor = None
    if chunk and start + DAY_PAGE_SIZE < len(included):
        next_cursor = _encode_cursor(chunk[-1]["id"])
    return chunk, next_cursor


def _timeline_query(owner: str) -> dict[str, str]:
    return {"userId": owner, "visibility": "timeline", "isTrashed": "false", "withStacked": "true"}


def read_months(origin: str, api_key: str) -> dict[str, Any]:
    with _client() as client:
        probed = _probe(client, origin, api_key, READ_LOG)
        if probed["state"] != "connected":
            return probed
        status, body = _call(
            client,
            origin,
            api_key,
            BUCKETS_PATH,
            _timeline_query(probed["immich_user_id"]),
            READ_LOG,
        )
    version = probed["version"]
    if status in {401, 403}:
        return _result("rejected", origin, version)
    if status != 200:
        return _result("unreachable", origin, version)
    try:
        buckets = json.loads(body)
    except json.JSONDecodeError:
        return _result("unreadable", origin, version)
    if not isinstance(buckets, list):
        return _result("unreadable", origin, version)
    months = set()
    for bucket in buckets:
        stamp = bucket.get("timeBucket") if isinstance(bucket, dict) else None
        if not isinstance(stamp, str) or _valid_day(stamp) is None or not stamp.endswith("-01"):
            return _result("unreadable", origin, version)
        months.add(stamp[:7])
    return {**probed, "state": "ready", "months": sorted(months, reverse=True)}


def read_day(origin: str, api_key: str, day: str, cursor: str | None) -> dict[str, Any] | None:
    """Page one civil day or month. Nothing is stored. None means a stale cursor."""
    with _client() as client:
        probed = _probe(client, origin, api_key, READ_LOG)
        version = probed.get("version")
        if probed["state"] != "connected":
            return _day_body(probed["state"], origin, day, version)
        status, body = _call(
            client,
            origin,
            api_key,
            BUCKET_PATH,
            {
                **_timeline_query(probed["immich_user_id"]),
                "timeBucket": f"{day[:7]}-01T00:00:00.000Z",
            },
            READ_LOG,
        )
        if status in {401, 403}:
            return _day_body("rejected", origin, day, version)
        if status != 200:
            return _day_body("unreachable", origin, day, version)
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            return _day_body("unreadable", origin, day, version)
        rows = _column_rows(parsed)
        if rows is None:
            return _day_body("unreadable", origin, day, version)
        included, missing, excluded = _select_period(rows, probed["immich_user_id"], day)
        if len(day) == 7:
            included.sort(
                key=lambda item: (item["capture_date"], item["file_created_at"]), reverse=True
            )
        paged = _slice_day(included, cursor)
        if paged is None:
            return None
        chunk, next_cursor = paged
        return _day_body(
            "ready",
            origin,
            day,
            version,
            chunk,
            next_cursor,
            len(included),
            len(included) == 0,
            missing,
            excluded,
            probed["immich_user_id"],
        )


def _thumb_state(name: str) -> dict[str, str]:
    detail = {
        "rejected": KEY_REJECTED,
        "unsupported_version": VERSION_BAD,
        "unreachable": SERVER_DOWN,
    }.get(name, THUMB_FAILED)
    return {"kind": "json", "state": name if name != "ok" else "thumb_failed", "detail": detail}


def read_thumbnail(origin: str, api_key: str, asset_id: str) -> dict[str, Any]:
    """Fetch one thumbnail. Redirects are not followed, so an original is never downloaded."""
    with _client() as client:
        probed = _probe(client, origin, api_key, READ_LOG)
        if probed["state"] != "connected":
            return _thumb_state(probed["state"])
        url = f"{origin}/api/assets/{asset_id}/thumbnail"
        try:
            with client.stream(
                "GET",
                url,
                params={"size": "thumbnail", "edited": "false"},
                headers={
                    "x-api-key": api_key,
                    "Accept": "image/jpeg,image/png,image/webp,image/gif",
                },
            ) as response:
                if response.status_code in {401, 403}:
                    return _thumb_state("rejected")
                if response.status_code != 200 or response.is_redirect:
                    return _thumb_state("thumb_failed")
                ctype = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
                if ctype not in _IMAGE_TYPES:
                    return _thumb_state("thumb_failed")
                chunks: list[bytes] = []
                total = 0
                for chunk in response.iter_bytes():
                    total += len(chunk)
                    if total > MAX_THUMB_BYTES:
                        return _thumb_state("thumb_failed")
                    chunks.append(chunk)
                if total == 0:
                    return _thumb_state("thumb_failed")
                return {"kind": "image", "body": b"".join(chunks), "type": ctype}
        except Exception:
            logger.info(READ_LOG)
            return _thumb_state("unreachable")
    return _thumb_state("thumb_failed")


def _origin_key(
    origin_value: object, api_key: object, missing: str
) -> tuple[str, str] | JSONResponse:
    if (
        not isinstance(origin_value, str)
        or not isinstance(api_key, str)
        or not origin_value.strip()
        or not api_key.strip()
    ):
        return _invalid(missing)
    if len(origin_value) > 300 or len(api_key) > 512:
        return _invalid(BAD_ORIGIN)
    origin = _normalize_origin(origin_value)
    if origin is None:
        return _invalid(BAD_ORIGIN)
    if origin not in allowed_origins():
        return _invalid(NOT_ALLOWED)
    return origin, api_key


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
    return JSONResponse(result, headers=_NO_STORE)


@router.post("/months")
async def months_route(
    request: Request,
    _principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _invalid(MISSING)
    if not isinstance(payload, dict) or set(payload) - {"origin", "api_key"}:
        return _invalid(MISSING)
    gated = _origin_key(payload.get("origin"), payload.get("api_key"), MISSING)
    payload.clear()
    if isinstance(gated, JSONResponse):
        return gated
    origin, api_key = gated
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(read_months, origin, api_key)
    except Exception:
        logger.info(READ_LOG)
        result = _result("unreachable", origin)
    return JSONResponse(result, headers=_NO_STORE)


@router.post("/month")
@router.post("/day")
async def day_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    raw = await request.body()
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _invalid(DAY_FIELDS)
    if not isinstance(payload, dict) or set(payload) - {"origin", "api_key", "date", "cursor"}:
        return _invalid(DAY_FIELDS)
    selected = payload.get("date")
    month = request.url.path.endswith("/month")
    cursor_value = payload.get("cursor", None)
    origin_value = payload.get("origin")
    api_key = payload.get("api_key")
    payload.clear()
    if month:
        if not isinstance(selected, str) or _valid_day(f"{selected}-01") is None:
            return _invalid(MONTH_BAD)
    elif not isinstance(selected, str) or _valid_day(selected) is None:
        return _invalid(DAY_BAD)
    if cursor_value is None:
        cursor = None
    else:
        cursor = _decode_cursor(cursor_value)
        if cursor is None:
            return _invalid(PAGE_BAD)
    gated = _origin_key(origin_value, api_key, DAY_FIELDS)
    if isinstance(gated, JSONResponse):
        return gated
    origin, api_key = gated
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(read_day, origin, api_key, selected, cursor)
    except Exception:
        logger.info(READ_LOG)
        result = _day_body("unreachable", origin, selected)
    finally:
        api_key = ""
    if result is None:
        logger.info("immich_day owner=%s state=invalid", principal.id)
        return _invalid(PAGE_BAD)
    logger.info(
        "immich_day owner=%s state=%s date=%s total=%s",
        principal.id,
        result["state"],
        result["date"],
        result["total"],
    )
    return JSONResponse(result, headers=_NO_STORE)


@router.post("/thumbnail")
async def thumbnail_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> Response:
    raw = await request.body()
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _invalid(THUMB_FIELDS)
    if not isinstance(payload, dict) or set(payload) - {"origin", "api_key", "asset_id"}:
        return _invalid(THUMB_FIELDS)
    asset_id = payload.get("asset_id")
    origin_value = payload.get("origin")
    api_key = payload.get("api_key")
    payload.clear()
    if not isinstance(asset_id, str) or _USER_ID.fullmatch(asset_id) is None:
        return _invalid(ASSET_BAD)
    gated = _origin_key(origin_value, api_key, THUMB_FIELDS)
    if isinstance(gated, JSONResponse):
        return gated
    origin, api_key = gated
    release_for_provider_io(db)
    try:
        outcome = await asyncio.to_thread(read_thumbnail, origin, api_key, asset_id)
    except Exception:
        logger.info(READ_LOG)
        outcome = _thumb_state("unreachable")
    finally:
        api_key = ""
    logger.info("immich_thumb owner=%s state=%s", principal.id, outcome.get("state", "ready"))
    if outcome.get("kind") == "image":
        return Response(content=outcome["body"], media_type=outcome["type"], headers=_NO_STORE)
    return JSONResponse(
        {"state": outcome["state"], "detail": outcome["detail"]},
        status_code=502,
        headers=_NO_STORE,
    )
