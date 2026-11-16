"""MediLens 체험 데모 API (실시간 의약품 검색 전용).

약봉투 분석은 방문자 업로드 없이 analyze_samples.py로 미리 실행한 결과만 사용하므로
이 서버에는 사진 분석 경로와 OpenAI 키가 없다.

공개 경로
- GET /medilens-demo/api/medicines?q=   약 이름 → 일반의약품 개요 / 허가 품목 후보
내부 경로
- GET /healthz                          서비스 상태(호스트 Nginx에서 공개하지 않음)
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Awaitable, Callable

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError

from .config import Settings
from .errors import ApiError, error_response
from .limits import Limiter, build_store
from .public_data import PublicDataClient, PublicDataError

logger = logging.getLogger("medilens_demo")

PREFIX = "/medilens-demo/api"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    app = FastAPI(title="MediLens Demo API", docs_url=None, redoc_url=None, openapi_url=None)
    limiter = Limiter(build_store(settings.redis_url))
    public = PublicDataClient(settings.public_data_service_key, settings.public_api_timeout_seconds)
    app.state.settings = settings
    app.state.public = public

    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, error: ApiError):
        return error_response(error)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, __: RequestValidationError):
        return error_response(ApiError(400, "invalid_request"))

    @app.middleware("http")
    async def access_log(request: Request, call_next):
        # 쿼리 문자열·헤더는 기록하지 않는다.
        started = time.monotonic()
        response = await call_next(request)
        logger.info(
            "%s %s %s %.0fms",
            request.method,
            request.url.path,
            response.status_code,
            (time.monotonic() - started) * 1000,
        )
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    def client_ip(request: Request) -> str:
        if settings.trust_proxy_headers:
            real_ip = request.headers.get("x-real-ip", "").strip()
            if real_ip:
                return real_ip
        return request.client.host if request.client else "unknown"

    @app.get("/healthz")
    async def healthz():
        return {
            "status": "ok",
            "features": {
                "otc_search": settings.otc_available,
                "permit_search": settings.permits_available,
            },
        }

    @app.get(f"{PREFIX}/medicines")
    async def search_medicines(request: Request, q: str = Query(min_length=1, max_length=40)):
        query = q.strip()
        if not query:
            raise ApiError(400, "invalid_request")
        if not (settings.otc_available or settings.permits_available):
            raise ApiError(503, "feature_disabled")
        await limiter.check_rate("search", client_ip(request), settings.search_per_ip_per_minute, 60)

        async def group(enabled: bool, call: Callable[[], Awaitable[list[dict[str, Any]]]]):
            if not enabled:
                return {"status": "disabled", "items": []}
            try:
                return {"status": "ok", "items": await call()}
            except PublicDataError as error:
                logger.warning("public data failed: %s", error)
                return {"status": "error", "items": []}

        otc, permits = await asyncio.gather(
            group(settings.otc_available, lambda: public.search_otc(query)),
            group(settings.permits_available, lambda: public.search_permits(query)),
        )
        enabled = [g for g in (otc, permits) if g["status"] != "disabled"]
        if enabled and all(g["status"] == "error" for g in enabled):
            raise ApiError(502, "upstream_error")

        # 허가 품목은 품목기준코드로 e약은요 개요가 연결된 경우에만 공식 설명을 붙인다.
        overviews = {item["item_seq"]: item for item in otc["items"]}
        for item in permits["items"]:
            linked = overviews.get(item["item_seq"])
            if linked:
                item["overview"] = linked["overview"]
                item["overview_source"] = linked["overview_source"]
        return {"query": query, "sample": False, "otc": otc, "permits": permits}

    return app


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
for noisy in ("httpx", "httpcore"):
    logging.getLogger(noisy).setLevel(logging.WARNING)

app = create_app()
