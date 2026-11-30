"""예시 약봉투 사진을 미리 분석해 데모에 넣는 스크립트.

방문자는 사진을 업로드하지 않고, 이 스크립트가 만든 결과만 사용한다.
운영 서버에는 OpenAI 키가 필요 없다. 개발 PC에서만 실행한다.

사용법 (medilens-demo/api 폴더에서):
    python analyze_samples.py                 # 새 사진만 분석
    python analyze_samples.py --all           # 전체 다시 분석
    python analyze_samples.py --only rx-01    # 특정 사진만 다시 분석
    python analyze_samples.py --rematch       # OpenAI 호출 없이 공공데이터 대조만 다시 실행

입력:  medilens-demo/sample-photos/*.jpg|jpeg|png|webp   (원본, 커밋하지 않음)
출력:  medilens-demo/web/public/samples/photos/<id>.jpg   (EXIF 제거·축소한 공개용 사본)
       medilens-demo/web/src/data/photoSamples.json      (분석 결과)

키는 환경변수 또는 medilens-demo/api/.env에서 읽는다:
    OPENAI_API_KEY, OPENAI_VISION_MODEL, (선택) PUBLIC_DATA_SERVICE_KEY, PERMIT_SEARCH_ENABLED
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageOps

from app.config import Settings
from app.extraction import ExtractionError, extract_with_openai
from app.images import validate_and_prepare
from app.pipeline import LOOKUP_FAILED, _resolve, analyze_image
from app.public_data import PublicDataClient

API_DIR = Path(__file__).resolve().parent
DEMO_DIR = API_DIR.parent
INPUT_DIR = DEMO_DIR / "sample-photos"
PHOTO_DIR = DEMO_DIR / "web" / "public" / "samples" / "photos"
OUTPUT_JSON = DEMO_DIR / "web" / "src" / "data" / "photoSamples.json"
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
PUBLIC_MAX_SIDE = 1600
KST = timezone(timedelta(hours=9))


def load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def slugify(stem: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")
    return slug or "photo"


def public_copy(data: bytes) -> bytes:
    """화면에 보여 줄 사본. 방향을 확정하고 축소하며 EXIF(촬영 위치 등)를 제거한다."""
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if image.mode != "RGB":
        image = image.convert("RGB")
    image.thumbnail((PUBLIC_MAX_SIDE, PUBLIC_MAX_SIDE), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85, optimize=True)
    return buffer.getvalue()


def load_existing() -> dict[str, dict]:
    if not OUTPUT_JSON.exists():
        return {}
    data = json.loads(OUTPUT_JSON.read_text(encoding="utf-8"))
    return {sample["id"]: sample for sample in data.get("samples", [])}


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--all", action="store_true", help="이미 분석한 사진도 다시 분석")
    parser.add_argument("--only", action="append", default=[], help="이 id만 다시 분석 (여러 번 지정 가능)")
    parser.add_argument("--rematch", action="store_true", help="저장된 인식 값으로 공공데이터 대조만 다시 실행")
    args = parser.parse_args()

    load_env_file(API_DIR / ".env")
    settings = Settings.from_env()
    if args.rematch:
        return await rematch(settings)
    if not settings.openai_api_key or not settings.openai_vision_model:
        print("OPENAI_API_KEY와 OPENAI_VISION_MODEL을 medilens-demo/api/.env에 설정하세요.", file=sys.stderr)
        return 2

    photos = sorted(p for p in INPUT_DIR.glob("*") if p.suffix.lower() in EXTENSIONS)
    if not photos:
        print(f"{INPUT_DIR} 폴더에 예시 사진(jpg/png/webp)을 넣으세요.", file=sys.stderr)
        return 2

    ids = [slugify(photo.stem) for photo in photos]
    if len(set(ids)) != len(ids):
        print("파일 이름이 겹치는 사진이 있습니다. 영문·숫자로 서로 다른 이름을 지정하세요.", file=sys.stderr)
        return 2

    existing = load_existing()
    public = PublicDataClient(settings.public_data_service_key, settings.public_api_timeout_seconds)
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)

    async def extractor(image: bytes):
        return await extract_with_openai(
            image,
            api_key=settings.openai_api_key,
            model=settings.openai_vision_model,
            timeout=90,
        )

    samples = []
    failures = 0
    for index, (photo, sample_id) in enumerate(zip(photos, ids), start=1):
        previous = existing.get(sample_id)
        rerun = args.all or sample_id in args.only or previous is None
        data = photo.read_bytes()
        (PHOTO_DIR / f"{sample_id}.jpg").write_bytes(public_copy(data))

        entry = {
            "id": sample_id,
            # 제목·설명·대체 텍스트는 JSON에서 직접 고치면 다시 분석해도 유지된다.
            "title": previous["title"] if previous else f"약봉투 예시 {index}",
            "description": previous["description"] if previous else "개인정보를 가린 실제 약봉투 사진",
            "image": f"samples/photos/{sample_id}.jpg",
            "imageAlt": previous["imageAlt"] if previous else "개인정보를 가린 실제 약봉투 사진",
        }
        # 데모용 하루 횟수 조정(demoDailyCount)도 JSON에서 직접 지정하면 다시 분석해도 유지된다.
        if previous and "demoDailyCount" in previous:
            entry["demoDailyCount"] = previous["demoDailyCount"]
        if not rerun:
            samples.append({**entry, "result": previous["result"]})
            print(f"[유지] {photo.name}")
            continue

        print(f"[분석] {photo.name} …", flush=True)
        try:
            prepared = validate_and_prepare(
                data,
                max_bytes=20 * 1024 * 1024,
                max_pixels=settings.max_image_pixels,
                min_side=settings.min_image_side,
            )
            result = await analyze_image(prepared, extractor=extractor, settings=settings, public=public)
        except ExtractionError as error:
            failures += 1
            print(f"  실패: OpenAI 호출 오류 ({error})", file=sys.stderr)
            if previous:
                samples.append(previous)
            continue
        except Exception as error:  # 이미지 오류 등
            failures += 1
            print(f"  실패: {getattr(error, 'code', type(error).__name__)}", file=sys.stderr)
            if previous:
                samples.append(previous)
            continue

        result.update(
            {
                "sample": True,
                "model": settings.openai_vision_model,
                "analyzed_at": datetime.now(KST).isoformat(timespec="seconds"),
            }
        )
        samples.append({**entry, "result": result})
        names = ", ".join(m["ocr"]["name"] or "(이름 없음)" for m in result["medicines"])
        print(f"  약 {len(result['medicines'])}개: {names}")

    # 입력 폴더에서 지운 사진은 결과와 공개 사본에서도 정리한다.
    keep = {sample["id"] for sample in samples}
    for stale in PHOTO_DIR.glob("*.jpg"):
        if stale.stem not in keep:
            stale.unlink()

    OUTPUT_JSON.write_text(
        json.dumps({"samples": samples}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"\n{len(samples)}개 예시를 {OUTPUT_JSON.relative_to(DEMO_DIR)}에 저장했습니다.")
    print("결과를 원본과 대조해 확인하고, 제목·설명은 JSON에서 직접 수정하세요.")
    return 1 if failures else 0


async def rematch(settings: Settings) -> int:
    existing = load_existing()
    if not existing:
        print("다시 대조할 분석 결과가 없습니다.", file=sys.stderr)
        return 2
    public = PublicDataClient(settings.public_data_service_key, settings.public_api_timeout_seconds)
    for sample in existing.values():
        result = sample["result"]
        resolved = await asyncio.gather(
            *(_resolve(m["ocr"]["name"], settings, public) for m in result["medicines"])
        )
        result["warnings"] = [w for w in result["warnings"] if w != LOOKUP_FAILED]
        for medicine, (official, candidates, failed) in zip(result["medicines"], resolved):
            medicine["official"] = (
                {key: official.get(key) for key in ("item_seq", "item_name", "entp_name", "source")}
                if official
                else None
            )
            medicine["candidates"] = candidates
            if failed and LOOKUP_FAILED not in result["warnings"]:
                result["warnings"].append(LOOKUP_FAILED)
        print(f"[대조] {sample['id']}")
    OUTPUT_JSON.write_text(
        json.dumps({"samples": list(existing.values())}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
