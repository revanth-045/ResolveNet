"""Fictional providers. Each process owns its own SQLite file."""
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

PROVIDERS = {
    "east": ("Circuit Works", "Madhapur", 3200, 1),
    "west": ("ByteCare", "Kondapur", 2450, 3),
    "courier": ("Swift Pickup", "Hyderabad", 199, 0),
    "central": ("Metro Fix", "Jubilee Hills", 1800, 2),
}


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: Literal["Orbit Air 14", "Orbit Pro 16"]
    issue: Literal["display_fault", "accidental_damage", "liquid_damage"]
    covered: StrictBool


class Cancellation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirmation: str = Field(min_length=1, max_length=64)
    approved: StrictBool


class Reservation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: str = Field(pattern=r"^[a-f0-9-]{36}$")
    request: Request
    slot: str = Field(max_length=60)
    amount: StrictInt = Field(ge=0)
    approved: StrictBool


def create(provider, directory=None, *, cloud=False):
    name, area, price, days = PROVIDERS[provider]
    folder = directory or Path(__file__).resolve().parents[1] / "data"
    if not cloud:
        folder.mkdir(exist_ok=True, parents=True)
    path = folder / (provider + ".sqlite3")
    app = FastAPI(title=name)
    pickup = provider == "courier"

    def connect():
        if cloud:
            from .cloud_db import CloudStore
            return CloudStore(provider)
        db = sqlite3.connect(path)
        db.row_factory = sqlite3.Row
        return db

    with closing(connect()) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS stock(model TEXT PRIMARY KEY, units INTEGER CHECK(units>=0));
        CREATE TABLE IF NOT EXISTS cancelled(reference TEXT PRIMARY KEY, confirmation TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS bookings(reference TEXT PRIMARY KEY, payload TEXT NOT NULL,
          confirmation TEXT UNIQUE, slot TEXT NOT NULL, amount INTEGER NOT NULL);
        """)
        for model in ["Orbit Air 14", "Orbit Pro 16"]:
            units = 0 if provider == "east" and model == "Orbit Air 14" else 100
            db.execute("INSERT OR IGNORE INTO stock VALUES (?,?)", (model, units))

    def offer(db, req):
        units = db.execute("SELECT units FROM stock WHERE model=?", (req.model,)).fetchone()[0]
        tomorrow = datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=1)
        day = str(tomorrow if pickup else tomorrow + timedelta(days=1))
        slots = [day + " · " + t for t in (["09–11 IST", "14–16 IST"] if pickup else ["10:00 IST"])]
        slots = [s for s in slots if db.execute("SELECT count(*) FROM bookings WHERE slot=?", (s,)).fetchone()[0] < 50]
        cost = price if pickup else (0 if req.covered else price + (500 if req.issue == "liquid_damage" else 0))
        return dict(provider=provider, name=name, area=area, amount=cost, days=days, slots=slots,
                    available=bool(slots and units), reason="Part unavailable" if not units else ("Fully booked" if not slots else ""))

    @app.post("/api/quote")
    def quote(req: Request):
        with closing(connect()) as db:
            return offer(db, req)

    def receipt(row):
        return dict(provider=provider, reference=row["reference"], status="confirmed",
                    confirmation=row["confirmation"], slot=row["slot"], amount=row["amount"])

    @app.get("/api/bookings/{reference}")
    def status(reference: str):
        with closing(connect()) as db:
            row = db.execute("SELECT * FROM bookings WHERE reference=?", (reference,)).fetchone()
            if not row:
                raise HTTPException(404, "No reservation found")
            return receipt(row)

    @app.post("/api/bookings/{reference}/cancel")
    def cancel(reference: str, request: Cancellation):
        if not request.approved:
            raise HTTPException(403, "Approval required")
        with closing(connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM bookings WHERE reference=?", (reference,)).fetchone()
            if row is None:
                row = db.execute("SELECT * FROM cancelled WHERE reference=?", (reference,)).fetchone()
                if not row or row["confirmation"] != request.confirmation:
                    raise HTTPException(404, "No matching reservation")
            else:
                if row["confirmation"] != request.confirmation:
                    raise HTTPException(404, "No matching reservation")
                if not pickup:
                    model = json.loads(row["payload"])["request"]["model"]
                    db.execute("UPDATE stock SET units=units+1 WHERE model=?", (model,))
                db.execute("INSERT INTO cancelled VALUES (?,?)", (reference, request.confirmation))
                db.execute("DELETE FROM bookings WHERE reference=?", (reference,))
        return dict(reference=reference, provider=provider, status="cancelled")

    @app.post("/api/bookings")
    def book(order: Reservation):
        if not order.approved:
            raise HTTPException(403, "Approval required")
        payload = json.dumps(order.model_dump(), sort_keys=True)
        with closing(connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT 1 FROM cancelled WHERE reference=?", (order.reference,)).fetchone():
                raise HTTPException(409, "Already cancelled")
            previous = db.execute("SELECT * FROM bookings WHERE reference=?", (order.reference,)).fetchone()
            if previous:
                if previous["payload"] != payload:
                    raise HTTPException(409, "Reference already used for another request")
                return receipt(previous)
            q = offer(db, order.request)
            if not q["available"] or order.slot not in q["slots"] or order.amount != q["amount"]:
                raise HTTPException(409, "Quote changed. Replan for a new approval.")
            code = provider.upper() + "-" + uuid4().hex[:10].upper()
            db.execute("INSERT INTO bookings VALUES (?,?,?,?,?)",
                       (order.reference, payload, code, order.slot, order.amount))
            if not pickup:
                db.execute("UPDATE stock SET units=units-1 WHERE model=?", (order.request.model,))
        return status(order.reference)

    return app
