"""Fictional manufacturer registry. No access to retailer storage."""
import os
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field

DB = Path(os.getenv("RESOLVE_FIXTURES", Path(__file__).resolve().parents[2] / "data")) / "manufacturer.sqlite3"
app = FastAPI(title="Orbit Care • demo warranty service")


class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid")
    serial_number: str = Field(pattern=r"^[A-Z0-9-]{5,40}$")
    purchased_on: date
    issue: Literal["display_fault", "accidental_damage", "liquid_damage", "other"]


def seed(path=DB):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS warranties (
            serial TEXT PRIMARY KEY NOT NULL, purchased TEXT NOT NULL,
            expires TEXT NOT NULL CHECK(expires >= purchased))""")
        db.executemany("INSERT INTO warranties VALUES (?,?,?) ON CONFLICT(serial) DO NOTHING", [
            ("OA14-HYD-26031", "2026-03-12", "2027-03-11"),
            ("OP16-HYD-24018", "2024-01-18", "2025-01-17"),
            ("OA13-HYD-26040", "2026-05-03", "2027-05-02"),
        ])


def decide(claim, today, path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        row = db.execute("SELECT purchased, expires FROM warranties WHERE serial=?",
                         (claim.serial_number,)).fetchone()
    if not row or row[0] != claim.purchased_on.isoformat() or claim.purchased_on > today:
        return dict(status="unverified", covered=None, reason="Serial and purchase date could not be verified.")
    term = dict(expires_on=row[1])
    if today > date.fromisoformat(row[1]):
        return dict(**term, status="expired", covered=False, reason="The warranty period has ended.")
    if claim.issue in ("accidental_damage", "liquid_damage"):
        return dict(**term, status="excluded", covered=False, reason="Accidental and liquid damage are excluded.")
    if claim.issue == "display_fault":
        return dict(**term, status="covered", covered=True, reason="The plan covers a display defect without external damage.")
    return dict(**term, status="review", covered=None, reason="A technician needs to assess this issue.")


@app.post("/api/manufacturer/coverage")
def coverage(claim: Claim):
    return decide(claim, date.today(), DB)


if __name__ == "__main__":
    seed()
