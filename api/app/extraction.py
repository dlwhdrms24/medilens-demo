"""OpenAI 비전 모델로 약봉투에서 구조화된 값을 추출한다.

원본은 회전 판단·구조화 추출·텍스트 추출에 서로 다른 모델을 하드코딩했다.
데모는 추출 경로를 하나로 통일하고 모델 ID를 OPENAI_VISION_MODEL 환경변수로 받는다.
회전은 EXIF 보정과 화면의 회전 버튼으로 처리하며, 별도 AI 회전 호출은 하지 않는다.
결과 원문은 로그에 남기지 않는다.
"""

from __future__ import annotations

import base64
import json
from typing import Any

TIME_LABELS = ["아침", "점심", "저녁", "취침전"]

SYSTEM_PROMPT = """너는 약봉투·복약안내문을 그대로 옮겨 적는 문자 인식 도구다.
- 이미지에 실제로 인쇄된 글자만 옮겨 적는다. 아는 약 이름으로 바꾸거나 추측해서 채우지 않는다.
- 읽을 수 없거나 이미지에 없는 값은 null로 둔다. 빈칸을 추정값으로 채우지 않는다.
- name: 약 제품명 그대로(함량·제형 포함, 예: '○○정 500mg').
- dosage_per_take: 1회 복용량 숫자(반 알은 0.5). dosage_unit: 정/캡슐/포/mL 등 인쇄된 단위.
- daily_count: 하루 복용 횟수. days: 총 복용 일수('3일분'이면 3).
- checked_times: 아침/점심/저녁/취침전 중 체크·동그라미 등으로 표시된 항목만.
- meal_timing: 식전/식후 중 하나가 표시되었을 때만, 구분할 수 없으면 null.
- guidance: 인쇄된 주의사항 짧은 문구, 없으면 null.
- 약이 여러 개면 모두 medicines 배열에 넣는다. 다단 배열이어도 칸마다 하나씩 넣는다."""

_NULLABLE_STRING = {"type": ["string", "null"]}

RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["medicines"],
    "properties": {
        "medicines": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": [
                    "name",
                    "dosage_per_take",
                    "dosage_unit",
                    "daily_count",
                    "days",
                    "checked_times",
                    "meal_timing",
                    "guidance",
                ],
                "properties": {
                    "name": _NULLABLE_STRING,
                    "dosage_per_take": {"type": ["number", "null"]},
                    "dosage_unit": _NULLABLE_STRING,
                    "daily_count": {"type": ["integer", "null"]},
                    "days": {"type": ["integer", "null"]},
                    "checked_times": {
                        "type": "array",
                        "items": {"type": "string", "enum": TIME_LABELS},
                    },
                    "meal_timing": {"type": ["string", "null"], "enum": ["식전", "식후", None]},
                    "guidance": _NULLABLE_STRING,
                },
            },
        }
    },
}


class ExtractionError(Exception):
    pass


async def extract_with_openai(image_jpeg: bytes, *, api_key: str, model: str, timeout: float) -> dict[str, Any]:
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=api_key, timeout=timeout, max_retries=0)
    data_url = "data:image/jpeg;base64," + base64.b64encode(image_jpeg).decode("ascii")
    try:
        response = await client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "이 약봉투에서 약별 복용 정보를 추출해 주세요."},
                        {"type": "image_url", "image_url": {"url": data_url, "detail": "high"}},
                    ],
                },
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "medicine_envelope", "strict": True, "schema": RESPONSE_SCHEMA},
            },
            max_completion_tokens=2048,
        )
        content = response.choices[0].message.content or ""
        return json.loads(content)
    except Exception as error:  # 예외 메시지에 요청 내용이 섞일 수 있어 종류만 전달한다.
        raise ExtractionError(type(error).__name__) from None
    finally:
        await client.close()


def _number(value: Any, low: float, high: float, *, integer: bool = False) -> float | int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if not (low <= value <= high):
        return None
    if integer:
        return int(value) if float(value).is_integer() else None
    return round(float(value) * 4) / 4


def _text(value: Any, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())
    return text[:limit] or None


def normalize(raw: dict[str, Any]) -> list[dict[str, Any]]:
    """모델 출력이 스키마를 벗어나거나 비정상 범위면 해당 필드를 null로 만든다."""
    medicines = raw.get("medicines") if isinstance(raw, dict) else None
    if not isinstance(medicines, list):
        raise ExtractionError("invalid_output")
    result = []
    for item in medicines[:20]:
        if not isinstance(item, dict):
            continue
        checked = item.get("checked_times")
        result.append(
            {
                "name": _text(item.get("name"), 60),
                "dosage_per_take": _number(item.get("dosage_per_take"), 0.25, 10),
                "dosage_unit": _text(item.get("dosage_unit"), 10),
                "daily_count": _number(item.get("daily_count"), 1, 6, integer=True),
                "days": _number(item.get("days"), 1, 90, integer=True),
                "checked_times": [t for t in TIME_LABELS if isinstance(checked, list) and t in checked],
                "meal_timing": item.get("meal_timing") if item.get("meal_timing") in ("식전", "식후") else None,
                "guidance": _text(item.get("guidance"), 80),
            }
        )
    return result
