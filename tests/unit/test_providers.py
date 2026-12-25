import httpx
import pytest
from uuid import uuid4
from app.providers import create


@pytest.mark.anyio
@pytest.mark.parametrize("name", ["east", "west", "central", "courier"])
async def test_booking(tmp_path, name):
    app = create(name, tmp_path)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://demo") as client:
        req = dict(model="Orbit Air 14", issue="display_fault", covered=True)
        air = (await client.post("/api/quote", json=req)).json()
        assert air["available"] == (name != "east")
        assert air["amount"] == (199 if name == "courier" else 0)
        req.update(model="Orbit Pro 16", covered=False)
        q = (await client.post("/api/quote", json=req)).json()
        order = dict(request=req, reference=str(uuid4()), amount=q["amount"], slot=q["slots"][0], approved=False)
        assert (await client.post("/api/bookings",json=order)).status_code == 403
        order["approved"] = True
        assert (await client.post("/api/bookings",json=order | {"amount":1})).status_code == 409
        result = (await client.post("/api/bookings",json=order)).json()
        assert result["status"] == "confirmed"
        assert (await client.post("/api/bookings",json=order)).json() == result
        assert (await client.get("/api/bookings/"+order["reference"])).json() == result
        assert (await client.post("/api/bookings",json=order | {"slot":"invalid"})).status_code == 409
        cancel = "/api/bookings/"+order["reference"]+"/cancel"
        approval = {"confirmation":result["confirmation"],"approved":True}
        assert (await client.post(cancel,json=approval | {"approved":False})).status_code == 403
        assert (await client.post(cancel,json=approval | {"confirmation":"wrong"})).status_code == 404
        for _ in range(2):
            assert (await client.post(cancel,json=approval)).json()["status"] == "cancelled"
        assert (await client.post("/api/bookings",json=order)).status_code == 409
