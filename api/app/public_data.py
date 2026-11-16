"""식품의약품안전처 공공데이터 조회.

- e약은요(DrbEasyDrugInfoService): 공급 실적이 있는 일반의약품의 개요(공식 설명).
- 의약품 제품 허가정보(DrugPrdtPrmsnInfoService08): 처방약을 포함한 허가 품목 후보.
  원본은 Service07을 사용했으나 현재 공식 문서 기준인 08 버전으로 구현한다.
두 서비스는 공공데이터포털에서 각각 활용 신청해야 하며 같은 인증키를 사용한다.
"""

from __future__ import annotations

import html
import re
import time
from dataclasses import dataclass
from typing import Any

import httpx

OTC_URL = "https://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList"
PERMIT_URL = "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08/getDrugPrdtPrmsnInq08"
OTC_SOURCE = "식품의약품안전처 의약품개요정보(e약은요)"
PERMIT_SOURCE = "식품의약품안전처 의약품 제품 허가정보"


class PublicDataError(Exception):
    """조회 실패(네트워크, 인증, 형식 오류). '결과 없음'과 구분한다."""


_TAG = re.compile(r"<[^>]+>")


def clean_text(value: Any) -> str | None:
    if value is None:
        return None
    text = html.unescape(_TAG.sub(" ", str(value)))
    text = re.sub(r"[ \t]+", " ", text).strip()
    return text or None


def normalize_name(value: str) -> str:
    return re.sub(r"\s+", "", value or "").lower()


def _pick(item: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        if item.get(key) not in (None, ""):
            return item[key]
    return None


def _extract_items(payload: Any) -> list[dict[str, Any]]:
    if not isinstance(payload, dict):
        raise PublicDataError("unexpected payload")
    # 일부 응답은 response.header/body로 한 번 더 감싸져 있다.
    root = payload.get("response", payload)
    header = root.get("header") or {}
    code = str(header.get("resultCode", "00"))
    if code not in {"00", "0", "000"}:
        raise PublicDataError(f"result code {code}")
    body = root.get("body") or {}
    items = body.get("items")
    if items in (None, "", []):
        return []
    if isinstance(items, dict):
        items = items.get("item", items)
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        raise PublicDataError("unexpected items")
    return [item for item in items if isinstance(item, dict)]


@dataclass
class _CacheEntry:
    expires: float
    value: list[dict[str, Any]]


class PublicDataClient:
    def __init__(self, service_key: str, timeout: float, cache_seconds: int = 300) -> None:
        self._key = service_key
        self._timeout = timeout
        self._cache_seconds = cache_seconds
        self._cache: dict[tuple[str, str], _CacheEntry] = {}

    async def _get(self, url: str, params: dict[str, str]) -> list[dict[str, Any]]:
        cache_key = (url, repr(sorted(params.items())))
        now = time.monotonic()
        cached = self._cache.get(cache_key)
        if cached and cached.expires > now:
            return cached.value
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.get(url, params={"serviceKey": self._key, **params})
        except httpx.HTTPError as error:
            raise PublicDataError(type(error).__name__) from None
        if response.status_code != 200:
            raise PublicDataError(f"status {response.status_code}")
        try:
            payload = response.json()
        except ValueError:
            # 인증키 오류 등은 XML로 응답한다.
            raise PublicDataError("non-json response") from None
        items = _extract_items(payload)
        if len(self._cache) > 500:
            self._cache = {k: v for k, v in self._cache.items() if v.expires > now}
        self._cache[cache_key] = _CacheEntry(now + self._cache_seconds, items)
        return items

    async def search_otc(self, name: str, rows: int = 20) -> list[dict[str, Any]]:
        items = await self._get(
            OTC_URL,
            {"itemName": name.replace(" ", ""), "type": "json", "pageNo": "1", "numOfRows": str(rows)},
        )
        return [to_otc_item(item) for item in items if _pick(item, "itemSeq", "ITEM_SEQ")]

    async def search_permits(self, name: str, rows: int = 20) -> list[dict[str, Any]]:
        items = await self._get(
            PERMIT_URL,
            {"item_name": name.replace(" ", ""), "type": "json", "pageNo": "1", "numOfRows": str(rows)},
        )
        return [to_permit_item(item) for item in items if _pick(item, "ITEM_SEQ", "itemSeq")]


def to_otc_item(item: dict[str, Any]) -> dict[str, Any]:
    warning = " ".join(
        part for part in (clean_text(item.get("atpnWarnQesitm")), clean_text(item.get("atpnQesitm"))) if part
    )
    return {
        "item_seq": str(_pick(item, "itemSeq", "ITEM_SEQ")),
        "item_name": clean_text(_pick(item, "itemName", "ITEM_NAME")) or "",
        "entp_name": clean_text(_pick(item, "entpName", "ENTP_NAME")),
        "source": OTC_SOURCE,
        "etc_otc": "일반의약품",
        "overview": {
            "efficacy": clean_text(item.get("efcyQesitm")),
            "use_method": clean_text(item.get("useMethodQesitm")),
            "warning": warning or None,
            "interaction": clean_text(item.get("intrcQesitm")),
            "side_effect": clean_text(item.get("seQesitm")),
            "storage": clean_text(item.get("depositMethodQesitm")),
        },
        "overview_source": OTC_SOURCE,
    }


def to_permit_item(item: dict[str, Any]) -> dict[str, Any]:
    # 08 버전의 필드명은 샘플 호출로 최종 확인한다. 대소문자 표기가 달라도 읽도록 처리한다.
    return {
        "item_seq": str(_pick(item, "ITEM_SEQ", "itemSeq")),
        "item_name": clean_text(_pick(item, "ITEM_NAME", "itemName")) or "",
        "entp_name": clean_text(_pick(item, "ENTP_NAME", "entpName")),
        "source": PERMIT_SOURCE,
        "etc_otc": clean_text(_pick(item, "SPCLTY_PBLC", "ETC_OTC_CODE", "etcOtcCode", "spcltyPblc")),
        "overview": None,
        "overview_source": None,
    }
