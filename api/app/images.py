"""업로드 이미지 검증과 전처리.

원본 MediLens의 image_preprocessing.py(EXIF 보정, 크기 조정, 대비·선명도 보정)를 참고했다.
이미지는 메모리에서만 처리하고 디스크나 로그에 남기지 않는다.
"""

from __future__ import annotations

import io
import warnings

from PIL import Image, ImageEnhance, ImageOps

from .errors import ApiError

MAX_SIDE = 2048  # 비전 모델의 고해상도 입력 상한에 맞춘다.
MIN_SIDE = 1000

_SIGNATURES = {
    "jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
    "png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
    "webp": lambda data: data[:4] == b"RIFF" and data[8:12] == b"WEBP",
}
_PIL_FORMATS = {"jpeg": "JPEG", "png": "PNG", "webp": "WEBP"}


def detect_format(data: bytes) -> str | None:
    for name, check in _SIGNATURES.items():
        if check(data):
            return name
    return None


def validate_and_prepare(data: bytes, *, max_bytes: int, max_pixels: int, min_side: int) -> bytes:
    if len(data) > max_bytes:
        raise ApiError(413, "too_large")
    if not data:
        raise ApiError(400, "invalid_image")
    kind = detect_format(data)
    if kind is None:
        raise ApiError(415, "unsupported_type")

    try:
        with warnings.catch_warnings():
            # 압축 폭탄 경고를 오류로 바꿔 디코딩 전에 차단한다.
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as probe:
                if probe.format != _PIL_FORMATS[kind]:
                    raise ApiError(415, "unsupported_type")
                width, height = probe.size
                if width * height > max_pixels:
                    raise ApiError(413, "too_large")
                probe.verify()
            # verify() 이후에는 다시 열어 실제 디코딩까지 확인한다.
            image = Image.open(io.BytesIO(data))
            image.load()
    except ApiError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise ApiError(413, "too_large") from None
    except Exception:
        raise ApiError(400, "invalid_image") from None

    image = ImageOps.exif_transpose(image)
    if max(image.size) < min_side:
        raise ApiError(400, "too_small")
    if image.mode != "RGB":
        image = image.convert("RGB")

    longest = max(image.size)
    if longest > MAX_SIDE:
        scale = MAX_SIDE / longest
    elif longest < MIN_SIDE:
        scale = MIN_SIDE / longest
    else:
        scale = 1.0
    if scale != 1.0:
        image = image.resize(
            (round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS
        )

    image = ImageOps.autocontrast(image, cutoff=1)
    image = ImageEnhance.Sharpness(image).enhance(1.5)

    buffer = io.BytesIO()
    # 다시 인코딩하면서 EXIF(위치 정보 등) 메타데이터를 제거한다.
    image.save(buffer, format="JPEG", quality=90)
    return buffer.getvalue()
