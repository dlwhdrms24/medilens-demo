"""약봉투 사진 → 구조화 결과(OCR 값과 공식 데이터 구분).

방문자 업로드는 받지 않는다. tools/analyze_samples.py가 예시 사진을 미리 분석할 때 사용한다.
"""

from __future__ import annotations

import asyncio
from typing import Any, Awaitable, Callable

from .config import Settings
from .extraction import normalize
from .matching import fallback_keywords, match, search_keyword
from .public_data import PublicDataClient

Extractor = Callable[[bytes], Awaitable[dict[str, Any]]]

LOOKUP_FAILED = "공식 데이터 대조에 실패해 후보를 표시하지 못했습니다."


async def _lookup(keyword: str, settings: Settings, public: PublicDataClient) -> tuple[list[dict[str, Any]], bool]:
    """(품목 목록, 조회 실패 여부)."""
    tasks = []
    if settings.permits_available:
        tasks.append(public.search_permits(keyword, rows=10))
    if settings.otc_available:
        tasks.append(public.search_otc(keyword, rows=10))
    if not tasks:
        return [], False
    results = await asyncio.gather(*tasks, return_exceptions=True)
    products: list[dict[str, Any]] = []
    failed = False
    for result in results:
        if isinstance(result, BaseException):
            failed = True
        else:
            products.extend(result)
    return products, failed


async def _resolve(
    name: str | None, settings: Settings, public: PublicDataClient
) -> tuple[dict[str, Any] | None, list[dict[str, Any]], bool]:
    """(공식 품목, 후보, 조회 실패 여부)."""
    if not name:
        return None, [], False
    products, failed = await _lookup(search_keyword(name), settings, public)
    official, candidates = match(name, products)
    if not official and not candidates and not failed:
        # 한두 글자를 잘못 읽으면 전체 이름 검색이 비므로 부분 문자열로 다시 찾는다.
        for keyword in fallback_keywords(name):
            products, failed = await _lookup(keyword, settings, public)
            candidates = match(name, products)[1]
            if candidates or failed:
                break
    return official, candidates, failed


async def analyze_image(
    image_jpeg: bytes, *, extractor: Extractor, settings: Settings, public: PublicDataClient
) -> dict[str, Any]:
    medicines = normalize(await extractor(image_jpeg))
    lookups = await asyncio.gather(*(_resolve(m["name"], settings, public) for m in medicines))
    warnings: list[str] = []
    output = []
    for medicine, (official, candidates, failed) in zip(medicines, lookups):
        if failed and LOOKUP_FAILED not in warnings:
            warnings.append(LOOKUP_FAILED)
        output.append(
            {
                "ocr": medicine,
                "official": (
                    {
                        "item_seq": official["item_seq"],
                        "item_name": official["item_name"],
                        "entp_name": official.get("entp_name"),
                        "source": official["source"],
                    }
                    if official
                    else None
                ),
                "candidates": candidates,
            }
        )
    if not output:
        warnings.append("약 정보를 찾지 못했습니다. 직접 입력해 주세요.")
    return {"source": "ocr", "medicines": output, "warnings": warnings}
