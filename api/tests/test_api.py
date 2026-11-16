from __future__ import annotations

import asyncio
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.pipeline import analyze_image
from app.public_data import PublicDataClient, PublicDataError

SEARCH = "/medilens-demo/api/medicines"

BASE = Settings(
    public_data_service_key="test-public-key",
    otc_search_enabled=True,
    permit_search_enabled=True,
    search_per_ip_per_minute=100,
)

OTC_ITEM = {
    "item_seq": "200000001",
    "item_name": "데모펜정500밀리그램",
    "entp_name": "테스트제약",
    "source": "e약은요",
    "etc_otc": "일반의약품",
    "overview": {"efficacy": "효능", "use_method": None, "warning": None, "interaction": None, "side_effect": None, "storage": None},
    "overview_source": "e약은요",
}
PERMIT_ITEMS = [
    {**OTC_ITEM, "source": "허가정보", "overview": None, "overview_source": None},
    {"item_seq": "200000002", "item_name": "로사펜정10밀리그램", "entp_name": "A", "source": "허가정보", "etc_otc": "전문의약품", "overview": None, "overview_source": None},
    {"item_seq": "200000003", "item_name": "로사민정", "entp_name": "B", "source": "허가정보", "etc_otc": "전문의약품", "overview": None, "overview_source": None},
]


def fake_public(otc=None, permits=None) -> PublicDataClient:
    public = PublicDataClient("test", 1)

    async def fake_otc(name: str, rows: int = 20):
        if isinstance(otc, Exception):
            raise otc
        return [OTC_ITEM] if otc is None and "데모펜" in name else (otc or [])

    async def fake_permits(name: str, rows: int = 20):
        if isinstance(permits, Exception):
            raise permits
        source = PERMIT_ITEMS if permits is None else permits
        return [dict(item) for item in source if name[:2] in item["item_name"]]

    public.search_otc = fake_otc  # type: ignore[method-assign]
    public.search_permits = fake_permits  # type: ignore[method-assign]
    return public


def make_client(settings: Settings = BASE, otc=None, permits=None) -> TestClient:
    app = create_app(settings)
    stub = fake_public(otc, permits)
    app.state.public.search_otc = stub.search_otc
    app.state.public.search_permits = stub.search_permits
    return TestClient(app)


def test_healthz_reports_features_without_secrets():
    response = make_client().get("/healthz")
    assert response.status_code == 200
    assert response.json()["features"] == {"otc_search": True, "permit_search": True}
    assert "test-public-key" not in response.text


def test_no_public_scan_endpoint():
    assert make_client().post("/medilens-demo/api/scans").status_code in (404, 405)


def test_search_disabled_without_public_key():
    client = make_client(replace(BASE, public_data_service_key=""))
    response = client.get(SEARCH, params={"q": "데모펜"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "feature_disabled"


def test_search_links_overview_only_by_item_seq():
    body = make_client().get(SEARCH, params={"q": "데모펜"}).json()
    assert body["otc"]["status"] == "ok"
    assert body["permits"]["items"][0]["overview"]["efficacy"] == "효능"

    body = make_client().get(SEARCH, params={"q": "로사"}).json()
    assert body["otc"]["items"] == []
    assert all(item["overview"] is None for item in body["permits"]["items"])


def test_search_distinguishes_empty_and_failure():
    empty = make_client(permits=[]).get(SEARCH, params={"q": "없는약"})
    assert empty.status_code == 200
    assert empty.json()["otc"] == {"status": "ok", "items": []}

    partial = make_client(otc=PublicDataError("x")).get(SEARCH, params={"q": "로사"})
    assert partial.status_code == 200
    assert partial.json()["otc"]["status"] == "error"

    failed = make_client(otc=PublicDataError("x"), permits=PublicDataError("x")).get(SEARCH, params={"q": "로사"})
    assert failed.status_code == 502
    assert failed.json()["error"]["code"] == "upstream_error"


@pytest.mark.parametrize("query", ["", "   ", "가" * 41])
def test_search_validates_query(query):
    assert make_client().get(SEARCH, params={"q": query}).status_code == 400


def test_search_rate_limit_trusts_real_ip_only_when_configured():
    client = make_client(replace(BASE, search_per_ip_per_minute=1, trust_proxy_headers=True))
    get = lambda ip: client.get(SEARCH, params={"q": "로사"}, headers={"X-Real-IP": ip})  # noqa: E731
    assert get("1.1.1.1").status_code == 200
    assert get("2.2.2.2").status_code == 200
    limited = get("1.1.1.1")
    assert limited.status_code == 429
    assert limited.headers["retry-after"] == "60"


# ---- 예시 사진 사전 분석 파이프라인 ----


async def extractor(_: bytes):
    return {
        "medicines": [
            {"name": "로사펜정", "dosage_per_take": 1, "dosage_unit": "정", "daily_count": 2, "days": None,
             "checked_times": ["아침", "저녁"], "meal_timing": "식후", "guidance": None},
            {"name": "데모펜정500밀리그램", "dosage_per_take": 99, "dosage_unit": "정", "daily_count": 3, "days": 3,
             "checked_times": ["아침", "엉뚱한값"], "meal_timing": "모름", "guidance": ""},
        ]
    }


def test_pipeline_separates_ocr_and_official_values():
    result = asyncio.run(analyze_image(b"img", extractor=extractor, settings=BASE, public=fake_public()))
    first, second = result["medicines"]
    # 식별할 수 없는 값은 null, 비슷한 이름은 후보로만 제시한다.
    assert first["ocr"]["days"] is None
    assert first["official"] is None
    assert first["candidates"][0]["item_name"] == "로사펜정10밀리그램"
    # 범위를 벗어난 값과 스키마 밖 값은 null 처리한다.
    assert second["ocr"]["dosage_per_take"] is None
    assert second["ocr"]["checked_times"] == ["아침"]
    assert second["ocr"]["meal_timing"] is None
    assert second["ocr"]["guidance"] is None
    assert second["official"]["item_seq"] == "200000001"
    assert result["warnings"] == []


def test_pipeline_keeps_working_when_public_data_fails_or_is_disabled():
    failing = fake_public(otc=PublicDataError("x"), permits=PublicDataError("x"))
    result = asyncio.run(analyze_image(b"img", extractor=extractor, settings=BASE, public=failing))
    assert all(m["candidates"] == [] and m["official"] is None for m in result["medicines"])
    assert result["warnings"]

    keyless = replace(BASE, public_data_service_key="")
    result = asyncio.run(analyze_image(b"img", extractor=extractor, settings=keyless, public=failing))
    assert result["warnings"] == []
