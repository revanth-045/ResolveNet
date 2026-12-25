"""Fictional customer accounts for the local demo only."""
from .database import DATABASE_PATH, connection, initialize

DEMO_CUSTOMER = "C001"


def seed(path=DATABASE_PATH):
    initialize(path)
    with connection(path) as db:
        db.executemany("INSERT INTO customers VALUES (?, ?) ON CONFLICT(id) DO NOTHING", [
            (DEMO_CUSTOMER, "Arun Rao"), ("C002", "Maya Sen"),
        ])
        db.executemany("INSERT INTO products VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING", [
            ("P001", "Orbit Air 14", "OA14-HYD-26031"),
            ("P002", "Orbit Pro 16", "OP16-HYD-24018"),
            ("P003", "Orbit Air 13", "OA13-HYD-26040"),
        ])
        db.executemany("INSERT INTO invoices VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING", [
            ("INV-26031", DEMO_CUSTOMER, "P001", "2026-03-12", 6299900),
            ("INV-24018", DEMO_CUSTOMER, "P002", "2024-01-18", 8499900),
            ("INV-26040", "C002", "P003", "2026-05-03", 5599900),
        ])


if __name__ == "__main__":
    seed()
