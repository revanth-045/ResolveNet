import sqlite3

import pytest

from app.retailer.database import connection, initialize


def test_database_survives_reinitialization(tmp_path):
    path = tmp_path / "data" / "retailer.sqlite3"
    initialize(path)
    assert path.read_bytes().startswith(b"SQLite format 3")
    with connection(path) as db:
        db.execute("CREATE TABLE probe (id INTEGER PRIMARY KEY)")
        db.execute("INSERT INTO probe VALUES (1)")
        db.execute("PRAGMA user_version = 1")
    initialize(path)
    with connection(path) as db:
        assert db.execute("SELECT id FROM probe").fetchone()["id"] == 1
        assert db.execute("PRAGMA user_version").fetchone()[0] == 1
        assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1


def test_failed_transaction_rolls_back_and_closes(tmp_path):
    path = tmp_path / "test.sqlite3"
    with connection(path) as db:
        db.execute("CREATE TABLE probe (id INTEGER PRIMARY KEY)")
    with pytest.raises(sqlite3.IntegrityError):
        with connection(path) as db:
            db.executemany("INSERT INTO probe VALUES (?)", [(1,), (1,)])
    with pytest.raises(sqlite3.ProgrammingError):
        db.execute("SELECT 1")
    with connection(path) as db:
        assert db.execute("SELECT COUNT(*) FROM probe").fetchone()[0] == 0
