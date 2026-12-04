"""Owner-scoped note directory ciphertext. The server never sees the path or a note."""

import base64
import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import pytest
from sqlalchemy import delete

from apps.finance.backend.main import Base, app, engine
from apps.finance.backend.tests.conftest import authenticated_client

CLIENT_ID = "note_connection"


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(delete(table))


def _b64(n: int = 64) -> str:
    return base64.b64encode(b"x" * n).decode("ascii")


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


def test_another_owner_cannot_read_or_delete_the_note_connection():
    owner = authenticated_client(app, email="note-owner@example.com")
    other = authenticated_client(app, email="note-other@example.com")
    _setup(owner)
    _setup(other)
    created = owner.post(
        "/api/vault/records/upsert",
        json={
            "records": [
                {
                    "collection": "note_connections",
                    "client_id": CLIENT_ID,
                    "ciphertext_b64": _b64(64),
                    "schema_version": 2,
                    "key_version": 1,
                }
            ]
        },
    )
    assert created.status_code == 200, created.text
    assert other.get("/api/vault/records?collection=note_connections").json() == []
    denied = other.post(
        "/api/vault/records/delete",
        json={
            "records": [
                {
                    "collection": "note_connections",
                    "client_id": CLIENT_ID,
                    "expected_revision": 1,
                }
            ]
        },
    )
    assert denied.status_code == 200
    assert denied.json() == {"deleted": 0}
    rows = owner.get("/api/vault/records?collection=note_connections").json()
    assert [row["client_id"] for row in rows] == [CLIENT_ID]
    assert rows[0]["revision"] == 1
    assert "path" not in rows[0]
    assert "obsidian-vault" not in created.text
