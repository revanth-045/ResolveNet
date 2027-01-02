import secrets
import importlib
import pytest
from fastapi.testclient import TestClient
from app.main import app


@pytest.fixture
def shop(tmp_path, monkeypatch):
    mod = importlib.import_module("app.retailer.shop")
    monkeypatch.setattr(mod, "DATABASE_PATH", tmp_path/"test.sqlite")
    mod.attempts.clear()
    return TestClient(app, base_url="http://testserver/api/shop/")


def register(shop, handle):
    credentials = dict(handle=handle, password=secrets.token_hex(12))
    result = shop.post("account/register", json=credentials)
    assert result.status_code == 200
    return credentials, {"Authorization": "Bearer "+result.json()["token"]}


def test_cart_security(shop):
    assert shop.get("cart").status_code == 401
    user, a = register(shop, "visitor_a")
    _, b = register(shop, "visitor_b")
    assert shop.post("account/register", json=user).status_code == 409
    assert shop.post("account/login", json={**user, "password":"bad-password"}).status_code == 401
    line = dict(sku="wired", qty=2)
    assert shop.put("cart", json={**line,"price":1}, headers=a).status_code == 422
    assert shop.put("cart", json=dict(sku="pods",qty=1), headers=a).status_code == 409
    assert shop.put("cart", json=line, headers=a).json()["total"] == 1298
    assert shop.get("cart", headers=b).json()["total"] == 0
    shop.post("logout", headers=a)
    assert shop.get("cart", headers=a).status_code == 401
    token = shop.post("account/login", json=user).json()["token"]
    assert shop.get("cart", headers={"Authorization":"Bearer "+token}).json()["total"] == 1298


def test_order(shop):
    _, a = register(shop,"visitor_a")
    def update(n):
        return shop.put("cart", json=dict(sku="wired",qty=n), headers=a).json()
    data = dict(location="Madhapur",slot="10 am – 1 pm", revision=update(1)["revision"])
    current = update(2)
    assert shop.post("checkout", json=data, headers=a).status_code == 409
    data["revision"] = current["revision"]
    result = shop.post("checkout", json=data, headers=a).json()
    assert not result["items"] and result["orders"][0]["total"] == 1298
    assert shop.post("checkout", json=data, headers=a).status_code == 409
    assert next(i for i in shop.get("catalog").json() if i["sku"]=="wired")["stock"] == 14


def test_guest_sessions(shop):
    def guest():
        return {"Authorization": "Bearer "+shop.post("auth/guest").json()["token"]}
    first, second = guest(), guest()
    assert shop.get("auth/me", headers=first).json()["label"] == "Guest"
    assert shop.put("cart", headers=first, json=dict(sku="wired",qty=1)).json()["total"] == 649
    assert shop.get("cart", headers=second).json()["total"] == 0
    shop.post("logout", headers=first)
    assert shop.get("cart", headers=first).status_code == 401
    assert shop.get("cart", headers=second).status_code == 200


def test_google_sessions(shop, monkeypatch):
    from google.oauth2 import id_token
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    def login():
        return shop.post("auth/google", json={"credential":"mock"})
    assert login().status_code == 503
    monkeypatch.setenv("GOOGLE_CLIENT_ID","demo")
    def invalid(*args):
        raise ValueError()
    monkeypatch.setattr(id_token, "verify_oauth2_token", invalid)
    assert login().status_code == 401
    claims = dict(iss="accounts.google.com",sub="123",aud="wrong")
    monkeypatch.setattr(id_token, "verify_oauth2_token", lambda *args:claims)
    assert login().status_code == 401
    claims["aud"]="demo"
    def headers():
        return {"Authorization":"Bearer "+login().json()["token"]}
    first=headers()
    assert shop.put("cart", headers=first, json=dict(sku="wired",qty=1)).json()["total"] == 649
    shop.post("logout", headers=first)
    assert shop.get("cart", headers=headers()).json()["total"] == 649
    claims["sub"]="456"
    assert shop.get("cart", headers=headers()).json()["total"] == 0
