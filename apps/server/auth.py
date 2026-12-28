"""One principal for every domain route.

The server identity package owns users, challenges and the existing session cookie.
Domains ask this dependency for the signed-in person instead of keeping a
second principal type or calling Finance over HTTP.

Owner APIs accept either the session cookie or an ``Authorization: Bearer`` key.
A key cannot mint another key. Mixed cookie and Bearer on one request is rejected.
A bad Bearer never falls back to the cookie.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from apps.server.database import get_db
from apps.server.errors import APIError

WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@dataclass(frozen=True)
class Principal:
    id: int
    username: str | None
    display_name: str
    auth: str = "session"
    scopes: frozenset[str] = field(default_factory=frozenset)
    key_id: str | None = None


def _bearer_token(request: Request) -> str | None:
    header = request.headers.get("authorization")
    if not header:
        return None
    scheme, _, remainder = header.partition(" ")
    if scheme.lower() != "bearer":
        return None
    token = remainder.strip()
    return token or None


def _session_cookie(request: Request) -> bool:
    from apps.server.identity.session import SESSION_COOKIE_NAME

    return bool(request.cookies.get(SESSION_COOKIE_NAME))


def reject_mixed_credentials(request: Request) -> None:
    if _bearer_token(request) and _session_cookie(request):
        raise APIError(
            400,
            "mixed_credentials",
            "Send either a session cookie or an API key, not both.",
        )


def _session_only(path: str, method: str) -> bool:
    if path.startswith("/api/admin"):
        return True
    if path.startswith("/api/vault"):
        return True
    if path.startswith("/api/account/calendar-feeds"):
        return True
    if path.startswith("/api/account/api-keys"):
        return True
    if path.startswith("/api/account/finance-api"):
        return True
    if path.startswith("/api/photos/immich"):
        return True
    if path.startswith("/api/notes/vault"):
        return True
    if path.startswith("/api/market"):
        return True
    if path.startswith("/api/auth/") and path != "/api/auth/me":
        return True
    if (
        path.startswith("/api/account/")
        and not path.startswith("/api/account/api-keys")
        and path != "/api/auth/me"
    ):
        # Name, username, and birthday stay browser session settings.
        return True
    if method in WRITE_METHODS:
        if path.startswith("/api/town/stamps"):
            return True
        if path.startswith("/api/town/minigames"):
            return True
        if path.startswith("/api/town/quests"):
            return True
        if path.startswith("/api/town/residents"):
            return True
        if path == "/api/town/discoveries" or path.startswith("/api/town/discoveries/"):
            return True
        if path.startswith("/api/town/layouts"):
            return True
        if path == "/travel/api/settings/flightaware":
            return True
    return False


def _needed_scope(path: str, method: str) -> str | None:
    write = method in WRITE_METHODS
    if path == "/api/auth/me":
        return "account:read"
    if path.startswith("/api/town"):
        return "town:write" if write else "town:read"
    if path.startswith("/travel/api"):
        return "travel:write" if write else "travel:read"
    if path.startswith("/media/api"):
        return "media:write" if write else "media:read"
    if path.startswith("/api/search"):
        return "search:read"
    if path.startswith("/api/world"):
        return "world:write" if write else "world:read"
    if path.startswith("/api/pixels"):
        return "pixels:read"
    if path.startswith("/api/finance"):
        return "finance:write" if write else "finance:read"
    return None


def enforce_bearer_policy(request: Request, principal: Principal) -> None:
    if principal.auth != "bearer":
        return
    path = request.url.path
    method = request.method
    if _session_only(path, method):
        raise APIError(403, "session_required", "This action requires a signed-in browser session.")
    needed = _needed_scope(path, method)
    if needed and needed not in principal.scopes:
        raise APIError(403, "missing_scope", "This API key does not include the required scope.")


def require_session(
    request: Request, response: Response, db: Session = Depends(get_db, scope="function")
) -> Principal:
    from apps.server.identity.session import get_current_user

    reject_mixed_credentials(request)
    if _bearer_token(request):
        raise APIError(403, "session_required", "This action requires a signed-in browser session.")
    user = get_current_user(request, response, db)
    username = user.username if isinstance(user.username, str) else None
    display_name = user.display_name if isinstance(user.display_name, str) else None
    return Principal(int(user.id), username, display_name or username or "You")


def require_principal(
    request: Request, response: Response, db: Session = Depends(get_db, scope="function")
) -> Principal:
    from apps.server.identity.api_keys import authenticate_bearer
    from apps.server.identity.session import get_current_user

    reject_mixed_credentials(request)
    token = _bearer_token(request)
    if token:
        principal, _row = authenticate_bearer(db, token)
        enforce_bearer_policy(request, principal)
        return principal
    user = get_current_user(request, response, db)
    username = user.username if isinstance(user.username, str) else None
    display_name = user.display_name if isinstance(user.display_name, str) else None
    return Principal(int(user.id), username, display_name or username or "You")


def require_live_principal(
    request: Request, response: Response, db: Session = Depends(get_db, scope="function")
) -> Principal:
    """Resolve the request cookie or Bearer. A pinned test principal must not hide logout."""
    return require_principal(request, response, db)
