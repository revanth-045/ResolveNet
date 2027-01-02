"""Orbit demo store. Prices, inventory and cart ownership are retailer-only."""
import os
import hashlib
import hmac
import json
import secrets
import time
from datetime import datetime, timedelta, timezone
import sqlite3
from contextlib import closing
from collections import deque
from threading import Lock

from fastapi import Depends, FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal
from .database import DATABASE_PATH

shop = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
PRODUCTS = [
    ("case-s23", "Graphite cover", "Galaxy S23 Ultra", "cover", 499, 9),
    ("case-15", "Clear cover", "iPhone 15", "cover", 399, 8),
    ("glass-s23", "Curved screen guard", "Galaxy S23 Ultra", "glass", 349, 14),
    ("glass-15", "Tempered screen guard", "iPhone 15", "glass", 299, 11),
    ("buds", "Pulse wireless earphones", "Bluetooth 5.3", "audio", 1299, 10),
    ("wired", "Loop wired earphones", "USB-C digital audio", "audio", 649, 16),
    ("charge", "20 W wall charger", "USB-C PD", "charger", 799, 8),
    ("cable", "Braided cable", "USB-C to USB-C · 1 m", "cable", 249, 18),
    ("pods", "Studio wireless headphones", "Bluetooth", "audio", 1799, 0),
]
SCHEMA = """
CREATE TABLE IF NOT EXISTS inventory(sku TEXT PRIMARY KEY,name TEXT,fit TEXT,kind TEXT,price INTEGER,stock INTEGER CHECK(stock>=0));
CREATE TABLE IF NOT EXISTS shoppers(handle TEXT PRIMARY KEY,salt BLOB,digest BLOB);
CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,handle TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS basket(handle TEXT,sku TEXT,qty INTEGER,PRIMARY KEY(handle,sku));
CREATE TABLE IF NOT EXISTS pickups(id TEXT PRIMARY KEY,handle TEXT,receipt TEXT);
"""


def local_store():
    DATABASE_PATH.parent.mkdir(exist_ok=True, parents=True)
    # FastAPI may schedule successive synchronous dependencies on different threads.
    with closing(sqlite3.connect(DATABASE_PATH, check_same_thread=False)) as db, db:
        db.row_factory = sqlite3.Row
        initialize_store(db)
        yield db


def store():
    if os.getenv("RESOLVE_POSTGRES") == "1":
        from ..cloud_db import CloudStore
        with closing(CloudStore("retailer")) as db, db:
            yield db
        return
    yield from local_store()


def initialize_store(db):
    db.executescript(SCHEMA)
    db.executemany("INSERT OR IGNORE INTO inventory VALUES(?,?,?,?,?,?)", PRODUCTS)
    db.commit()


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Credentials(Form):
    handle: str = Field(pattern=r"^[a-z0-9_]{3,24}$")
    password: str = Field(min_length=10, max_length=100)


class Line(Form):
    sku: str
    qty: int = Field(ge=0, le=5)


class Checkout(Form):
    location: Literal["Madhapur", "Jubilee Hills", "Kondapur"]
    slot: Literal["10 am – 1 pm", "2 pm – 6 pm"]
    revision: str


def key(request):
    return hashlib.sha256(request.headers.get("authorization", "").encode()).hexdigest()


def owner(request: Request, db=Depends(store)):
    row = db.execute("SELECT handle FROM sessions WHERE key=? AND expires>?", (key(request), time.time())).fetchone()
    if not row:
        raise HTTPException(401, "Sign in to access your cart.")
    return row[0]


attempts = deque()
lock = Lock()


@shop.post("/account/{action}")
def account(action: Literal["register", "login"], form: Credentials, request: Request, db=Depends(store)):
    now = int(time.time())
    with lock:
        while attempts and attempts[0][0] <= now - 60:
            attempts.popleft()
        if len(attempts) >= 80 or sum(h == form.handle for _, h in attempts) >= 10:
            raise HTTPException(429, "Please retry in a minute.")
        attempts.append((now, form.handle))
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM shoppers WHERE handle=?", (form.handle,)).fetchone()
        salt = row["salt"] if row else secrets.token_bytes(16)
        digest = hashlib.scrypt(form.password.encode(), salt=salt, n=32768, r=8, p=1, maxmem=67108864)
        if action == "register":
            if row:
                raise HTTPException(409, "That username is taken.")
            db.execute("INSERT INTO shoppers VALUES(?,?,?)", (form.handle, salt, digest))
        elif not row or not hmac.compare_digest(digest, row["digest"]):
            raise HTTPException(401, "Check your username and password.")
        return issue_session(db, form.handle)


def label(handle):
    if handle.startswith("guest:"):
        return "Guest"
    if handle.startswith("google:"):
        return "Google account"
    return handle


def issue_session(db, handle):
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    for table in ("basket", "pickups"):
        db.execute(f"DELETE FROM {table} WHERE handle IN (SELECT handle FROM sessions WHERE expires<=? AND handle LIKE ?)", (now, "guest:%"))
    db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
    db.execute("INSERT INTO sessions VALUES(?,?,?)",
               (hashlib.sha256(("Bearer "+token).encode()).hexdigest(), handle, now+7200))
    db.commit()
    return {"token": token, "label": label(handle)}


@shop.get("/auth/me")
def me(user=Depends(owner)):
    return {"label": label(user)}


@shop.post("/auth/guest")
def guest(db=Depends(store)):
    db.execute("BEGIN IMMEDIATE")
    return issue_session(db, "guest:"+secrets.token_hex(20))


@shop.get("/auth/config")
def config():
    return {"client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip()}


class GoogleLogin(Form):
    credential: str = Field(min_length=1, max_length=8192)


@shop.post("/auth/google")
def google_login(form: GoogleLogin, db=Depends(store)):
    from google.auth import exceptions
    from google.auth.transport.requests import Request as GoogleRequest
    from google.oauth2.id_token import verify_oauth2_token
    client = config()["client_id"]
    if not client:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        claims = verify_oauth2_token(form.credential, GoogleRequest(), client)
    except exceptions.TransportError:
        raise HTTPException(503, "Google is unavailable. Try again later.")
    except (ValueError, exceptions.GoogleAuthError):
        raise HTTPException(401, "Invalid Google sign-in.")
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject or claims.get("aud") != client or claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(401, "Invalid Google identity.")
    db.execute("BEGIN IMMEDIATE")
    return issue_session(db, "google:"+hashlib.sha256(subject.encode()).hexdigest())


@shop.post("/logout")
def logout(request: Request, db=Depends(store)):
    db.execute("BEGIN IMMEDIATE")
    for table in ("basket", "pickups"):
        db.execute(f"DELETE FROM {table} WHERE handle IN (SELECT handle FROM sessions WHERE key=? AND handle LIKE ?)", (key(request), "guest:%"))
    db.execute("DELETE FROM sessions WHERE key=?", (key(request),))
    db.commit()


@shop.get("/catalog")
def catalog(db=Depends(store)):
    return [dict(r) for r in db.execute("SELECT * FROM inventory")]


def summary(db, user):
    items = [dict(r) for r in db.execute(
        "SELECT sku,name,fit,price,qty FROM inventory JOIN basket USING(sku) WHERE handle=? ORDER BY sku", (user,))]
    total = sum(i["price"] * i["qty"] for i in items)
    revision = hashlib.sha256(json.dumps(items).encode()).hexdigest()
    return dict(items=items, total=total, revision=revision)


@shop.get("/cart")
def cart(user=Depends(owner), db=Depends(store)):
    orders = db.execute("SELECT receipt FROM pickups WHERE handle=? ORDER BY rowid DESC LIMIT 5", (user,))
    return dict(handle=label(user), orders=[json.loads(r[0]) for r in orders], **summary(db, user))


@shop.put("/cart")
def change(line: Line, user=Depends(owner), db=Depends(store)):
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT stock FROM inventory WHERE sku=?", (line.sku,)).fetchone()
    if not row or line.qty > row[0]:
        raise HTTPException(409, "Insufficient stock. Refresh the catalogue.")
    db.execute("DELETE FROM basket WHERE handle=? AND sku=?", (user, line.sku))
    if line.qty:
        db.execute("INSERT INTO basket VALUES(?,?,?)", (user, line.sku, line.qty))
    db.commit()
    return cart(user, db)


@shop.post("/checkout")
def checkout(form: Checkout, user=Depends(owner), db=Depends(store)):
    db.execute("BEGIN IMMEDIATE")
    order = summary(db, user)
    if not order["items"] or order["revision"] != form.revision:
        raise HTTPException(409, "Cart changed. Refresh and review it again.")
    for item in order["items"]:
        if not db.execute("UPDATE inventory SET stock=stock-? WHERE sku=? AND stock>=?",
                          (item["qty"], item["sku"], item["qty"])).rowcount:
            raise HTTPException(409, "An item sold out. Refresh and edit the cart.")
    tomorrow = datetime.now(timezone(timedelta(hours=5, minutes=30))).date() + timedelta(days=1)
    order.update(date=tomorrow.isoformat(), id="ORB-"+secrets.token_hex(6).upper(), location=form.location, slot=form.slot)
    db.execute("INSERT INTO pickups(id,handle,receipt) VALUES(?,?,?)", (order["id"], user, json.dumps(order)))
    db.execute("DELETE FROM basket WHERE handle=?", (user,))
    db.commit()
    return cart(user, db)
