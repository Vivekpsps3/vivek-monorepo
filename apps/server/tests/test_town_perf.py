"""AC-I14: GET /api/town p50 over 200 habits and three years of check-ins.

The 600 ms assertion is the budget, about twice the earlier CI median
(p50 261.66 ms). Check-in reads force INDEXED BY
sqlite_autoindex_habit_checkins_1. Without the hint the planner picks the
wrong index and CI p50 was 889 ms. The gate stays 600 ms.
This file is marked perf so coverage runs skip it. CI runs it once,
without coverage, and prints the profile.
"""

import cProfile
import pstats
import statistics
import time
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, insert, text

from apps.server.auth import Principal
from apps.server.database import open_database
from apps.server.main import Dependencies, Settings, create_app
from apps.server.town.clock import get_town_clock
from apps.server.town.models import Habit, HabitCheckin, TownBase

pytestmark = pytest.mark.perf

PERF_CLOCK = datetime(2026, 10, 29, 12, 0, tzinfo=UTC)
_START = date(2023, 10, 30)
_END = date(2026, 10, 29)


def _seed(database) -> None:
    TownBase.metadata.create_all(database.engine)
    span = (_END - _START).days + 1
    daily = [_START + timedelta(days=offset) for offset in range(span)]
    weekly = [day for day in daily if day.weekday() in {0, 2, 4}]
    created_at = datetime(2023, 10, 30, tzinfo=UTC)
    habits = [
        {
            "id": index + 1,
            "user_id": 1,
            "name": f"Habit {index:03d}",
            "slot": index if index < 6 else 0,
            "building_style": "cottage",
            "per_week": 7 if index % 2 == 0 else 3,
            "created_on": _START,
            "created_at": created_at,
            "archived_at": None if index < 6 else created_at,
            "archived_on": None if index < 6 else _END,
            "name_key": f"habit {index:03d}",
        }
        for index in range(200)
    ]
    with database.engine.begin() as connection:
        connection.execute(insert(Habit), habits)
        batch: list[dict] = []
        for index in range(200):
            days = daily if index % 2 == 0 else weekly
            habit_id = index + 1
            for day in days:
                batch.append(
                    {"habit_id": habit_id, "user_id": 1, "day": day, "created_at": created_at}
                )
                if len(batch) >= 5000:
                    connection.execute(insert(HabitCheckin), batch)
                    batch.clear()
        if batch:
            connection.execute(insert(HabitCheckin), batch)


def test_get_town_p50_stays_under_600ms(tmp_path):
    database = open_database(f"sqlite:///{tmp_path / 'town.db'}")
    _seed(database)
    application = create_app(
        Settings(
            database_url=database.url, release="test", web_root=tmp_path / "web", openapi=False
        ),
        Dependencies(
            database=database,
            principal=Principal(1, "ada", "Ada"),
            check_schema=False,
            check_frontend=False,
        ),
    )
    application.dependency_overrides[get_town_clock] = lambda: PERF_CLOCK
    samples: list[float] = []
    statements: list[str] = []

    def hear(_conn, _cursor, statement, _params, _context, _many) -> None:
        statements.append(statement)

    event.listen(database.engine, "before_cursor_execute", hear)
    try:
        with database.engine.connect() as connection:
            checkin_rows = int(
                connection.execute(text("SELECT COUNT(*) FROM habit_checkins")).scalar_one()
            )
        with TestClient(application) as client:
            statements.clear()
            warmup = client.get("/api/town", params={"tz": "UTC"})
            checkin_sql = [item for item in statements if "habit_checkins" in item.lower()]
            event.remove(database.engine, "before_cursor_execute", hear)
            print(
                f"GET /api/town sql={len(statements)} checkin_sql={len(checkin_sql)} "
                f"checkin_rows={checkin_rows}"
            )
            assert warmup.status_code == 200
            assert len(warmup.json()["habits"]) == 6
            assert len(warmup.json()["archived"]) == 194
            # One town read stays grouped. 200 habits and the check-in rows are not one query each.
            assert 1 <= len(checkin_sql) <= 12
            assert len(statements) <= 40
            assert checkin_rows > 50_000
            assert checkin_rows / len(checkin_sql) > 1_000
            profiler = cProfile.Profile()
            profiler.enable()
            profiled = client.get("/api/town", params={"tz": "UTC"})
            profiler.disable()
            assert profiled.status_code == 200
            pstats.Stats(profiler).sort_stats(pstats.SortKey.CUMULATIVE).print_stats(25)
            for _ in range(20):
                started = time.perf_counter()
                response = client.get("/api/town", params={"tz": "UTC"})
                samples.append((time.perf_counter() - started) * 1000)
                assert response.status_code == 200
    finally:
        database.engine.dispose()
    p50 = statistics.median(samples)
    print(f"GET /api/town p50_ms={p50:.2f} min_ms={min(samples):.2f} max_ms={max(samples):.2f}")
    assert sum(samples) < 30000
    assert p50 < 600
