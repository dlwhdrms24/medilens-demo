"""OCR로 읽은 약 이름과 공식 품목 대조.

원본 medicine_matcher.py의 원칙을 따른다: 확신이 낮으면 이름을 바꾸지 않고,
사용자가 고를 수 있는 후보로만 제시한다.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Any

from .public_data import normalize_name

CANDIDATE_RATIO = 0.6
MAX_CANDIDATES = 3
FALLBACK_PREFIX = 4
_STRENGTH = re.compile(r"\d+(\.\d+)?(/\d+(\.\d+)?)?(mg|g|ml|mcg|㎎|밀리그램|밀리리터|마이크로그램)", re.IGNORECASE)
_PAREN = re.compile(r"\([^)]*\)")
_ELLIPSIS = re.compile(r"(\.{2,}|…)$")
_UNITS = (("밀리그램", "mg"), ("㎎", "mg"), ("밀리리터", "ml"), ("마이크로그램", "mcg"))


def canonical(value: str) -> str:
    """비교용 이름: 공백·괄호(성분명·수출명)·말줄임표를 빼고 단위 표기를 통일한다."""
    text = normalize_name(_PAREN.sub("", value or ""))
    for source, target in _UNITS:
        text = text.replace(source, target)
    return _ELLIPSIS.sub("", text)


def is_truncated(value: str) -> bool:
    return bool(_ELLIPSIS.search((value or "").strip()))


def _base(value: str) -> str:
    return _STRENGTH.sub("", canonical(value))


def search_keyword(name: str) -> str:
    """검색어는 함량·말줄임표를 빼고 앞쪽 제품명 부분만 사용한다."""
    text = re.sub(r"\s+", "", _PAREN.sub("", name or ""))
    text = _ELLIPSIS.sub("", text)
    head = re.match(r"[^\d]+", text)
    keyword = head.group(0) if head else text
    return keyword[:20] or text[:20]


def fallback_keywords(name: str) -> list[str]:
    """정확한 이름으로 못 찾을 때(글자 오인식 등) 다시 찾을 검색어.

    앞 글자가 맞는 경우(다이크로징정 → 다이크로)와 첫 글자를 잘못 읽은 경우
    (두비메트 → 비메트서)를 위해 두 가지 부분 문자열을 순서대로 시도한다.
    """
    keyword = search_keyword(name)
    if len(keyword) <= FALLBACK_PREFIX:
        return []
    return [keyword[:FALLBACK_PREFIX], keyword[1 : FALLBACK_PREFIX + 1]]


def match(ocr_name: str, products: list[dict[str, Any]]) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
    """(정확히 일치하는 공식 품목, 후보 목록)을 반환한다."""
    target = canonical(ocr_name)
    if not target:
        return None, []
    truncated = is_truncated(ocr_name)
    seen: set[str] = set()
    unique = []
    for product in products:
        key = product["item_seq"]
        if key not in seen:
            seen.add(key)
            unique.append(product)

    # 이름이 잘려 인쇄된 경우(…)에는 확정하지 않고 후보로만 보여 준다.
    if not truncated:
        exact = [product for product in unique if canonical(product["item_name"]) == target]
        if len(exact) == 1:
            return exact[0], []

    scored = []
    for product in unique:
        name = canonical(product["item_name"])
        ratio = SequenceMatcher(None, _base(ocr_name), _base(product["item_name"])).ratio()
        if truncated and name.startswith(target):
            ratio = max(ratio, 0.95)
        elif target in name or name in target:
            ratio = max(ratio, 0.75)
        if ratio >= CANDIDATE_RATIO:
            scored.append((ratio, product))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    candidates = [
        {
            "item_seq": product["item_seq"],
            "item_name": product["item_name"],
            "entp_name": product.get("entp_name"),
            "source": product["source"],
        }
        for _, product in scored[:MAX_CANDIDATES]
    ]
    return None, candidates
