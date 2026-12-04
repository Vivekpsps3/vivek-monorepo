"""Read-only projection of one owner-sent vault directory.

The directory path is not stored and is not logged. Note bodies are not logged.
Nothing under the directory is created, renamed, or deleted. A memory date is a
configured daily-note filename or an explicit date property, never file time.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import traceback
from datetime import date
from pathlib import Path
from stat import S_ISREG
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from apps.server.auth import Principal, require_principal
from apps.server.database import get_db, release_for_provider_io

router = APIRouter(prefix="/api/notes/vault", tags=["notes"])
logger = logging.getLogger("apps.server.note_connection")

MAX_NOTES = 200
MAX_DATES = 24
MAX_BYTES = 65_536
TITLE_LIMIT = 120
EXCERPT_LIMIT = 280
_NO_STORE = {"Cache-Control": "no-store, private"}
MISSING = "Enter a vault directory."
BAD_PATH = "That vault directory is not valid."
BAD_DAILY = "That daily folder is not valid."
ENTER_DAY = "Enter a date."
BAD_DAY = "Use a real date, like 2024-03-10."
_FRONT = re.compile(r"\A---\r?\n.*?\n---\r?\n?", re.DOTALL)
_FRONT_BODY = re.compile(r"\A---\r?\n(.*?)\n---\r?\n?", re.DOTALL)
_BLOCK = re.compile(
    r"<(script|style|iframe|object|embed|svg)\b[^>]*>.*?</\1\s*>",
    re.IGNORECASE | re.DOTALL,
)
_IMAGE = re.compile(r"!\[([^\]]*)\]\([^)]*\)")
_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
_WIKI = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]")
_HEADING = re.compile(r"^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*$", re.MULTILINE)
_FENCE = re.compile(r"```.*?```", re.DOTALL)
_TAG = re.compile(r"<[^>]*>")
_JS = re.compile(r"javascript\s*:", re.IGNORECASE)
_UNSAFE = re.compile(r"[<>]")
_SPACE = re.compile(r"\s+")
_LIST_ITEM = re.compile(r"^[ \t]+-\s+(.*)$")
_DATE_VALUE = re.compile(r"\A(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?\Z")
_DAY_NAME = re.compile(r"\A\d{4}-\d{2}-\d{2}\Z")
_REDACTIONS = ((re.compile(r'(?i)("(?:path|excerpt|title)"\s*:\s*")(.*?)(")'), r"\1[redacted]\3"),)


def _redact(value: str) -> str:
    for pattern, replacement in _REDACTIONS:
        value = pattern.sub(replacement, value)
    return value


class NoteSecretFilter(logging.Filter):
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


def redact_note_logs() -> None:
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
            if not any(isinstance(existing, NoteSecretFilter) for existing in handler.filters):
                handler.addFilter(NoteSecretFilter())


def _invalid(detail: str) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": detail}, headers=_NO_STORE)


def _empty(state: str) -> dict[str, Any]:
    return {"state": state, "notes": [], "excluded": False, "truncated": False}


def _day_body(
    state: str, notes: list[dict[str, Any]] | None = None, truncated: bool = False
) -> dict[str, Any]:
    return {"state": state, "notes": notes or [], "created": False, "truncated": truncated}


def _plain(value: str, limit: int) -> str:
    text = _FENCE.sub(" ", value)
    text = _BLOCK.sub(" ", text)

    def wiki(match: re.Match[str]) -> str:
        label = match.group(2) or match.group(1) or ""
        return label.strip()

    text = _IMAGE.sub(r"\1", text)
    text = _LINK.sub(r"\1", text)
    text = _WIKI.sub(wiki, text)
    text = text.replace("[[", " ").replace("]]", " ")
    text = _TAG.sub(" ", text)
    text = _JS.sub("", text)
    text = _UNSAFE.sub("", text)
    text = _SPACE.sub(" ", text).strip()
    return text[:limit].strip()


def project_note(raw: str, stem: str) -> tuple[str, str]:
    """Title and excerpt. Wiki links keep only their visible label."""
    text = raw.replace("\x00", "")
    if text.startswith("---"):
        text = _FRONT.sub("", text, count=1)
    heading = _HEADING.search(text)
    title_source = heading.group(1) if heading else stem
    if heading:
        text = text[: heading.start()] + text[heading.end() :]
    title = _plain(title_source, TITLE_LIMIT) or _plain(stem, TITLE_LIMIT) or "Note"
    return title, _plain(text, EXCERPT_LIMIT)


def _unquote(value: str) -> str:
    text = value.strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        return text[1:-1].strip()
    return text


def _civil(value: str) -> str | None:
    text = _unquote(value)
    match = _DATE_VALUE.fullmatch(text)
    if not match:
        return None
    try:
        date.fromisoformat(match.group(1))
    except ValueError:
        return None
    if match.group(2) is not None:
        hour = int(match.group(2) or "")
        minute = int(match.group(3) or "")
        second = int(match.group(4) or "")
        if hour > 23 or minute > 59 or second > 59:
            return None
    return match.group(1)


def _days_in_token(value: str) -> list[str]:
    text = _unquote(value)
    if text.startswith("[") and text.endswith("]"):
        found: list[str] = []
        for part in text[1:-1].split(","):
            day = _civil(part)
            if day:
                found.append(day)
        return found
    day = _civil(text)
    return [day] if day else []


def _frontmatter_days(raw: str) -> list[str]:
    match = _FRONT_BODY.match(raw.replace("\x00", ""))
    if not match:
        return []
    days: list[str] = []
    pending = False
    for line in match.group(1).splitlines():
        item = _LIST_ITEM.fullmatch(line)
        if pending and item:
            days.extend(_days_in_token(item.group(1)))
            continue
        pending = False
        if not line.strip() or line[:1] in " \t-#":
            continue
        if ":" not in line:
            continue
        _key, value = line.split(":", 1)
        value = value.strip()
        if not value:
            pending = True
            continue
        if value[0] in "|>":
            continue
        days.extend(_days_in_token(value))
    return days


def _daily_folder(value: object) -> str | None:
    if value is None:
        return ""
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return ""
    if raw == ".":
        return "."
    if (
        len(raw) > 240
        or raw.startswith("/")
        or raw.startswith(".")
        or "\\" in raw
        or "\x00" in raw
        or "\n" in raw
        or "\r" in raw
        or _UNSAFE.search(raw)
    ):
        return None
    parts = raw.split("/")
    if any(part in ("", ".", "..") or part.startswith(".") or part == "Excluded" for part in parts):
        return None
    return "/".join(parts)


def _daily_day(relative: str, daily: str) -> str | None:
    if not daily:
        return None
    parent = Path(relative).parent.as_posix()
    if daily == ".":
        if parent != ".":
            return None
    elif parent != daily:
        return None
    stem = Path(relative).stem
    if _DAY_NAME.fullmatch(stem) is None:
        return None
    return _civil(stem)


def _memberships(relative: str, raw: str, daily: str) -> list[dict[str, str]]:
    found: list[dict[str, str]] = []
    named = _daily_day(relative, daily)
    if named:
        found.append({"day": named, "source": "daily-filename"})
    for value in _frontmatter_days(raw):
        found.append({"day": value, "source": "frontmatter"})
    unique: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in found:
        key = (item["day"], item["source"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(item)
    unique.sort(key=lambda item: (item["day"], item["source"]))
    return unique[:MAX_DATES]


def _root(value: object) -> Path | str:
    if not isinstance(value, str):
        return "invalid"
    raw = value.strip()
    if not raw or len(raw) > 4096 or "\x00" in raw or "\n" in raw or "\r" in raw:
        return "invalid"
    if not raw.startswith("/"):
        return "invalid"
    candidate = Path(raw)
    try:
        if not candidate.exists():
            return "missing"
        if not candidate.is_dir():
            return "invalid"
        resolved = candidate.resolve(strict=True)
    except PermissionError:
        return "unreadable"
    except OSError:
        return "unreadable"
    if not resolved.is_dir() or len(resolved.parts) < 3:
        return "invalid"
    return resolved


def _relative(root: Path, full: Path) -> str | None:
    try:
        relative = full.resolve().relative_to(root)
    except (OSError, ValueError):
        return None
    if relative.is_absolute() or ".." in relative.parts:
        return None
    if any(part.startswith(".") or part == "Excluded" for part in relative.parts):
        return None
    text = relative.as_posix()
    if len(text) > 240 or not text.endswith(".md"):
        return None
    return text


def _read_file(path: Path) -> tuple[str, str] | None:
    flags = os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW
    try:
        handle = os.open(path, flags)
    except OSError:
        return None
    chunks: list[bytes] = []
    remaining = MAX_BYTES
    identity = ""
    try:
        info = os.fstat(handle)
        if not S_ISREG(info.st_mode):
            return None
        identity = f"{info.st_dev}:{info.st_ino}"
        while remaining > 0:
            block = os.read(handle, min(65_536, remaining))
            if not block:
                break
            chunks.append(block)
            remaining -= len(block)
    except OSError:
        return None
    finally:
        os.close(handle)
    if not identity:
        return None
    return b"".join(chunks).decode("utf-8", "replace"), identity


def _collect(root: Path, daily: str) -> tuple[list[dict[str, Any]], bool, bool] | str:
    try:
        os.listdir(root)
    except PermissionError:
        return "unreadable"
    except OSError:
        return "unreadable"
    found: list[tuple[str, Path]] = []
    excluded = False

    def skip_name(name: str) -> bool:
        nonlocal excluded
        if name.startswith(".") or name == "Excluded":
            excluded = True
            return True
        return False

    for directory, dirnames, filenames in os.walk(root, followlinks=False):
        current = Path(directory)
        kept: list[str] = []
        for name in dirnames:
            if skip_name(name) or (current / name).is_symlink():
                continue
            kept.append(name)
        dirnames[:] = kept
        for name in filenames:
            if skip_name(name) or not name.endswith(".md"):
                continue
            full = current / name
            if full.is_symlink():
                continue
            relative = _relative(root, full)
            if relative is None:
                continue
            found.append((relative, full))
    found.sort(key=lambda item: item[0].casefold())
    truncated = len(found) > MAX_NOTES
    notes: list[dict[str, Any]] = []
    for relative, full in found[:MAX_NOTES]:
        loaded = _read_file(full)
        if loaded is None:
            continue
        raw, identity = loaded
        stem = Path(relative).stem
        title, excerpt = project_note(raw, stem)
        notes.append(
            {
                "id": relative,
                "identity": identity,
                "title": title,
                "excerpt": excerpt,
                "dates": _memberships(relative, raw, daily),
            }
        )
    return notes, excluded, truncated


def probe_vault(path: str) -> dict[str, str]:
    root = _root(path)
    if isinstance(root, str):
        return {"state": root}
    try:
        os.listdir(root)
    except PermissionError:
        return {"state": "unreadable"}
    except OSError:
        return {"state": "unreadable"}
    return {"state": "connected"}


def read_vault(path: str, daily: str = "") -> dict[str, Any]:
    root = _root(path)
    if isinstance(root, str):
        return _empty(root)
    collected = _collect(root, daily)
    if isinstance(collected, str):
        return _empty(collected)
    notes, excluded, truncated = collected
    return {"state": "ready", "notes": notes, "excluded": excluded, "truncated": truncated}


def open_day(path: str, day: str, daily: str = "") -> dict[str, Any]:
    root = _root(path)
    if isinstance(root, str):
        return _day_body(root)
    collected = _collect(root, daily)
    if isinstance(collected, str):
        return _day_body(collected)
    notes, _excluded, truncated = collected
    matched = [note for note in notes if any(item["day"] == day for item in note["dates"])]
    if not matched:
        if truncated:
            return _day_body("incomplete", truncated=True)
        return _day_body("missing-note")
    return _day_body("ready", matched, truncated)


def _check_path(path: object) -> str | JSONResponse:
    if not isinstance(path, str) or not path.strip():
        return _invalid(MISSING)
    if (
        len(path) > 4096
        or "\x00" in path
        or "\n" in path
        or "\r" in path
        or not path.startswith("/")
    ):
        return _invalid(BAD_PATH)
    return path


def _request_path(payload: object) -> str | JSONResponse:
    if not isinstance(payload, dict) or set(payload) != {"path"}:
        return _invalid(MISSING)
    path = payload.get("path")
    payload.clear()
    return _check_path(path)


def _read_request(payload: object) -> tuple[str, str] | JSONResponse:
    if (
        not isinstance(payload, dict)
        or not set(payload) <= {"path", "daily"}
        or "path" not in payload
    ):
        return _invalid(MISSING)
    path = payload.get("path")
    daily_value = payload.get("daily") if "daily" in payload else None
    payload.clear()
    checked = _check_path(path)
    if isinstance(checked, JSONResponse):
        return checked
    folder = _daily_folder(daily_value)
    if folder is None:
        return _invalid(BAD_DAILY)
    return checked, folder


def _query_day(value: object) -> str | None:
    if not isinstance(value, str) or _DAY_NAME.fullmatch(value.strip()) is None:
        return None
    return _civil(value.strip())


def _day_request(payload: object) -> tuple[str, str, str] | JSONResponse:
    if not isinstance(payload, dict) or not set(payload) <= {"path", "day", "daily"}:
        return _invalid(MISSING)
    if "path" not in payload:
        return _invalid(MISSING)
    if "day" not in payload:
        return _invalid(ENTER_DAY)
    path = payload.get("path")
    day = payload.get("day")
    daily_value = payload.get("daily") if "daily" in payload else None
    payload.clear()
    checked = _check_path(path)
    if isinstance(checked, JSONResponse):
        return checked
    folder = _daily_folder(daily_value)
    if folder is None:
        return _invalid(BAD_DAILY)
    selected = _query_day(day)
    if selected is None:
        return _invalid(BAD_DAY)
    return checked, folder, selected


async def _body(request: Request) -> object | JSONResponse:
    raw = await request.body()
    try:
        return json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return _invalid(MISSING)


@router.post("/probe")
async def probe_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    payload = await _body(request)
    if isinstance(payload, JSONResponse):
        return payload
    path = _request_path(payload)
    if isinstance(path, JSONResponse):
        return path
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(probe_vault, path)
    except Exception:
        logger.info("note_probe_unreachable")
        result = {"state": "unreadable"}
    logger.info("note_probe owner=%s state=%s", principal.id, result["state"])
    return JSONResponse(result, headers=_NO_STORE)


@router.post("/read")
async def read_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    payload = await _body(request)
    if isinstance(payload, JSONResponse):
        return payload
    parsed = _read_request(payload)
    if isinstance(parsed, JSONResponse):
        return parsed
    path, folder = parsed
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(read_vault, path, folder)
    except Exception:
        logger.info("note_read_unreachable")
        result = _empty("unreadable")
    logger.info(
        "note_read owner=%s state=%s count=%s",
        principal.id,
        result["state"],
        len(result["notes"]),
    )
    return JSONResponse(result, headers=_NO_STORE)


@router.post("/day")
async def day_route(
    request: Request,
    principal: Principal = Depends(require_principal),
    db: Session = Depends(get_db, scope="function"),
) -> JSONResponse:
    payload = await _body(request)
    if isinstance(payload, JSONResponse):
        return payload
    parsed = _day_request(payload)
    if isinstance(parsed, JSONResponse):
        return parsed
    path, folder, day = parsed
    release_for_provider_io(db)
    try:
        result = await asyncio.to_thread(open_day, path, day, folder)
    except Exception:
        logger.info("note_day_unreachable")
        result = _day_body("unreadable")
    logger.info(
        "note_day owner=%s state=%s count=%s",
        principal.id,
        result["state"],
        len(result["notes"]),
    )
    return JSONResponse(result, headers=_NO_STORE)
