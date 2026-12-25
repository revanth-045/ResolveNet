from datetime import date
import httpx
import pytest
from app.manufacturer import service

AIR = dict(serial_number="OA14-HYD-26031", purchased_on="2026-03-12", issue="display_fault")


@pytest.mark.parametrize("change,day,status,covered", [
    ({}, "2027-03-11", "covered", True),
    ({}, "2027-03-12", "expired", False),
    ({"issue":"accidental_damage"}, "2026-12-25", "excluded", False),
    ({"issue":"liquid_damage"}, "2026-12-25", "excluded", False),
    ({"issue":"other"}, "2026-12-25", "review", None),
    ({"serial_number":"UNKNOWN"}, "2026-12-25", "unverified", None),
    ({"purchased_on":"2026-03-11"}, "2026-12-25", "unverified", None),
    ({}, "2026-03-11", "unverified", None),
])
def test_warranty(tmp_path, change, day, status, covered):
    path = tmp_path / "demo.sqlite3"
    service.seed(path)
    service.seed(path)
    result = service.decide(service.Claim(**(AIR | change)), date.fromisoformat(day), path)
    assert result["status"] == status
    assert result["covered"] is covered
    if status == "unverified":
        assert "expires_on" not in result


@pytest.mark.anyio
async def test_manufacturer_api(tmp_path, monkeypatch):
    path = tmp_path / "demo.sqlite3"
    service.seed(path)
    monkeypatch.setattr(service, "DB", path)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=service.app),
                                 base_url="http://test") as client:
        for change in [{"price":123}, {"issue":"invalid"}, {"purchased_on":"2026-02-30"}]:
            assert (await client.post("/api/manufacturer/coverage", json=AIR | change)).status_code == 422
        response = await client.post("/api/manufacturer/coverage", json=AIR)
        assert response.status_code == 200
        assert "serial_number" not in response.json()
