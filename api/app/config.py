"""환경변수 기반 설정. 키는 서버의 환경 설정에서만 주입하고 로그에 남기지 않는다."""

from __future__ import annotations

import os
from dataclasses import dataclass, field


def _bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    # 예시 사진 사전 분석(analyze_samples.py)에서만 사용한다. 운영 서버에는 넣지 않는다.
    openai_api_key: str = field(default="", repr=False)
    openai_vision_model: str = ""

    # 공공데이터: e약은요(일반의약품 개요)와 의약품 제품 허가정보는 각각 활용 신청이 필요하다.
    public_data_service_key: str = field(default="", repr=False)
    otc_search_enabled: bool = True
    permit_search_enabled: bool = False

    # 이미지 검증(사전 분석)과 검색 호출 제한
    max_image_pixels: int = 40_000_000
    min_image_side: int = 600
    search_per_ip_per_minute: int = 30
    public_api_timeout_seconds: float = 5.0

    # 호스트 Nginx 뒤에서만 X-Real-IP를 신뢰한다(백엔드는 루프백·내부망에만 바인딩).
    trust_proxy_headers: bool = False
    # 다중 프로세스 운영 시 요청 제한을 공유하기 위한 Redis 주소(없으면 프로세스 메모리 사용).
    redis_url: str = field(default="", repr=False)

    @property
    def otc_available(self) -> bool:
        return self.otc_search_enabled and bool(self.public_data_service_key)

    @property
    def permits_available(self) -> bool:
        return self.permit_search_enabled and bool(self.public_data_service_key)

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            openai_api_key=os.getenv("OPENAI_API_KEY", "").strip(),
            openai_vision_model=os.getenv("OPENAI_VISION_MODEL", "").strip(),
            public_data_service_key=os.getenv("PUBLIC_DATA_SERVICE_KEY", "").strip(),
            otc_search_enabled=_bool("OTC_SEARCH_ENABLED", True),
            permit_search_enabled=_bool("PERMIT_SEARCH_ENABLED"),
            max_image_pixels=_int("MAX_IMAGE_PIXELS", 40_000_000),
            min_image_side=_int("MIN_IMAGE_SIDE", 600),
            search_per_ip_per_minute=_int("SEARCH_PER_IP_PER_MINUTE", 30),
            public_api_timeout_seconds=_float("PUBLIC_API_TIMEOUT_SECONDS", 5.0),
            trust_proxy_headers=_bool("TRUST_PROXY_HEADERS"),
            redis_url=os.getenv("REDIS_URL", "").strip(),
        )
