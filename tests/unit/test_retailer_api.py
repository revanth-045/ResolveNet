import sqlite3
import pytest
import httpx
from app.main import app
from app.retailer import api
from app.retailer.seed import seed
from app.retailer.database import connection


@pytest.fixture
def store(tmp_path, monkeypatch):
    path = tmp_path / "retailer.sqlite3"
    seed(path)
    seed(path)
    monkeypatch.setattr(api, "DATABASE_PATH", path)
    return path


def test_data_constraints(store):
    with connection(store) as db:
        assert db.execute("SELECT count(*) FROM invoices").fetchone()[0] == 3
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("UPDATE invoices SET customer_id='missing'")
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("UPDATE products SET serial_number='duplicate'")
        with pytest.raises(sqlite3.IntegrityError):
            db.execute("UPDATE invoices SET amount_paise=-1")


@pytest.mark.anyio
async def test_account_scope(store):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url="http://test/api/retailer/") as client:
        items = (await client.get("products?customer_id=C002")).json()
        assert [p["invoice_id"] for p in items] == ["INV-26031", "INV-24018"]
        assert "serial_number" not in items[0]
        assert (await client.get("invoices/INV-24018")).json()["amount_paise"] == 8499900
        for number in ["INV-26040", "INV-99999"]:
            assert (await client.get("invoices/" + number)).status_code == 404
