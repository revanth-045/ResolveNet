"""SQLite storage owned by the retailer service."""
import os
import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

DATABASE_PATH = Path(os.getenv("RESOLVE_FIXTURES", Path(__file__).resolve().parents[2] / "data")) / "retailer.sqlite3"


@contextmanager
def connection(path: Path = DATABASE_PATH) -> Iterator[sqlite3.Connection]:
    """Commit on success, roll back on exceptions and always close the connection."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        with db:
            yield db


def initialize(path: Path = DATABASE_PATH) -> None:
    with connection(path) as db:
        if db.execute("PRAGMA user_version").fetchone()[0] == 0:
            db.executescript(Path(__file__).with_name("schema.sql").read_text())


if __name__ == "__main__":
    initialize()
    print(f"Retailer database ready at {DATABASE_PATH}")
