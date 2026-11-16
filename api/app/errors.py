from __future__ import annotations

from fastapi.responses import JSONResponse

MESSAGES = {
    "feature_disabled": "이 환경에서는 해당 기능이 꺼져 있습니다.",
    "invalid_request": "요청 형식이 올바르지 않습니다.",
    "rate_limited": "요청이 많습니다. 잠시 후 다시 시도하세요.",
    "timeout": "분석 시간이 초과되었습니다.",
    "upstream_error": "외부 서비스에 일시적인 문제가 있습니다.",
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, retry_after: int | None = None):
        super().__init__(code)
        self.status = status
        self.code = code
        self.retry_after = retry_after


def error_response(error: ApiError) -> JSONResponse:
    headers = {"Retry-After": str(error.retry_after)} if error.retry_after else None
    return JSONResponse(
        status_code=error.status,
        content={"error": {"code": error.code, "message": MESSAGES.get(error.code, error.code)}},
        headers=headers,
    )
