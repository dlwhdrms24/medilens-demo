from __future__ import annotations

import io

from PIL import Image

from app.images import validate_and_prepare
from app.matching import match, search_keyword
from app.public_data import _extract_items, clean_text, to_otc_item, to_permit_item


def test_exif_orientation_is_applied_and_metadata_removed():
    image = Image.new("RGB", (1200, 700), "white")
    exif = Image.Exif()
    exif[0x0112] = 6  # 90도 회전 필요
    exif[0x010F] = "secret-camera"
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    prepared = validate_and_prepare(buffer.getvalue(), max_bytes=5_000_000, max_pixels=40_000_000, min_side=600)
    result = Image.open(io.BytesIO(prepared))
    assert result.height > result.width
    assert b"secret-camera" not in prepared


def test_match_exact_and_candidates():
    products = [
        {"item_seq": "1", "item_name": "로사펜정10밀리그램", "source": "s"},
        {"item_seq": "2", "item_name": "로사민정", "source": "s"},
        {"item_seq": "3", "item_name": "전혀다른약", "source": "s"},
    ]
    official, candidates = match("로사민 정", products)
    assert official["item_seq"] == "2" and candidates == []
    official, candidates = match("로사펜정", products)
    assert official is None
    assert [c["item_seq"] for c in candidates] == ["1", "2"]
    assert match("", products) == (None, [])


def test_search_keyword_strips_strength():
    assert search_keyword("데모펜정 500mg") == "데모펜정"


def test_public_data_parsing_variants():
    assert _extract_items({"header": {"resultCode": "00"}, "body": {"items": ""}}) == []
    nested = {"response": {"header": {"resultCode": "00"}, "body": {"items": {"item": {"ITEM_SEQ": "1"}}}}}
    assert _extract_items(nested) == [{"ITEM_SEQ": "1"}]
    try:
        _extract_items({"header": {"resultCode": "30"}, "body": {}})
    except Exception as error:
        assert "30" in str(error)
    else:  # pragma: no cover
        raise AssertionError("expected failure")
    assert clean_text("<p>두통&amp;발열</p>") == "두통&발열"
    otc = to_otc_item({"itemSeq": 1, "itemName": "A", "efcyQesitm": "<p>효능</p>", "atpnWarnQesitm": None})
    assert otc["overview"]["efficacy"] == "효능" and otc["overview"]["warning"] is None
    permit = to_permit_item({"ITEM_SEQ": "9", "ITEM_NAME": "B", "SPCLTY_PBLC": "전문의약품"})
    assert permit["etc_otc"] == "전문의약품" and permit["overview"] is None


def test_sample_script_public_copy_strips_metadata_and_resizes():
    import analyze_samples

    image = Image.new("RGB", (3000, 2000), "white")
    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x010F] = "secret-camera"
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    copy = analyze_samples.public_copy(buffer.getvalue())
    result = Image.open(io.BytesIO(copy))
    assert max(result.size) == analyze_samples.PUBLIC_MAX_SIDE
    assert result.height > result.width
    assert b"secret-camera" not in copy
    assert analyze_samples.slugify("약봉투 Rx_01") == "rx-01"
    assert analyze_samples.slugify("약봉투") == "photo"


def test_matching_handles_units_brackets_truncation_and_misreads():
    from app.matching import canonical, fallback_keywords

    permits = [
        {"item_seq": "1", "item_name": "리피토정10밀리그램(아토르바스타틴칼슘삼수화물)", "source": "s"},
        {"item_seq": "2", "item_name": "리피토정20밀리그램(아토르바스타틴칼슘삼수화물)", "source": "s"},
        {"item_seq": "3", "item_name": "슈가메트서방정5/1000밀리그램", "source": "s"},
        {"item_seq": "4", "item_name": "슈가메트서방정2.5/500밀리그램", "source": "s"},
        {"item_seq": "5", "item_name": "다이크로짇정(히드로클로로티아지드)", "source": "s"},
        {"item_seq": "6", "item_name": "듀비메트서방정0.5/1000밀리그램", "source": "s"},
    ]
    assert canonical("리피토정10밀리그램(아토르바스타틴)") == "리피토정10mg"
    official, _ = match("리피토정10mg", permits)
    assert official["item_seq"] == "1"
    # 잘려 인쇄된 이름은 확정하지 않고 접두어가 맞는 품목을 첫 후보로 둔다.
    official, candidates = match("슈가메트서방정5/100...", permits)
    assert official is None and candidates[0]["item_seq"] == "3"
    assert search_keyword("슈가메트서방정5/100...") == "슈가메트서방정"
    # 한 글자 오인식은 앞 글자 재검색 결과에서 후보로 제시한다.
    assert fallback_keywords("다이크로징정") == ["다이크로", "이크로징"]
    assert fallback_keywords("두비메트서방정0.5/10…")[1] == "비메트서"
    official, candidates = match("다이크로징정", permits)
    assert official is None and candidates[0]["item_seq"] == "5"
    official, candidates = match("두비메트서방정0.5/10…", permits)
    assert official is None and candidates[0]["item_seq"] == "6"
