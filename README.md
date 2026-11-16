# MediLens 체험 데모

> 약봉투 사진에서 복약 정보를 읽고, 사용자가 확인한 내용으로 복용 일정을 만들어 체크하는 웹 데모입니다.
> 공개 주소: `https://jong.3geun.com/medilens-demo/` · 로그인 없이 바로 체험할 수 있습니다.

6개월간 진행한 팀 프로젝트 **MediLens**(서버·DB 담당)의 핵심 흐름을, 채용 담당자가 계정 없이 체험할 수 있도록 **개인적으로 다시 구현**했습니다. 팀 서비스(`mymedilens.com`)와 운영 DB와는 완전히 분리되어 있으며 팀 코드·데이터·자격증명을 포함하지 않습니다.

관련 저장소: [portfolio](https://github.com/dlwhdrms24/portfolio) (같은 도메인의 포트폴리오 사이트) · [bing-wallpaper-studio](https://github.com/dlwhdrms24/bing-wallpaper-studio)

## 무엇을 하는가

```text
예시 약봉투 선택  →  인식 결과 확인·수정  →  복용 일정 등록  →  날짜별 복용 체크
```

| 화면           | 하는 일                                                                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 약봉투 스캔    | 개인정보를 가린 **실제 복약안내문**(AI로 미리 분석) 또는 예외 상황용 **가상 약봉투**를 고릅니다. 사진 업로드는 받지 않습니다.                                     |
| 인식 결과 확인 | 원문 이미지와 인식 결과를 나란히 보며 약 이름·1회 복용량·하루 횟수·복용 일수를 고칩니다. 읽지 못한 값은 비워 두고, 비슷한 약 이름은 공식 품목 후보로 보여 줍니다. |
| 복용 일정      | 복용 시간을 직접 고르고 등록합니다. 날짜별 일정, 복용 체크, 수정·삭제, 데모 데이터 초기화를 제공합니다.                                                           |
| 의약품 검색    | 약 이름으로 제품명·제조사·출처를 찾습니다. 공식 설명은 품목이 연결된 경우에만 보여 주고, ‘조회 실패’와 ‘결과 없음’을 구분합니다.                                  |
| 직접 입력      | 약봉투 없이 약 정보를 입력해 일정을 만듭니다.                                                                                                                     |

**설계 원칙: AI 결과를 그대로 믿지 않는다.** 인식이 확실하지 않은 값은 `null`로 남기고, 이름이 애매하면 바꾸지 않고 후보로만 제시합니다. 사용자가 후보를 고르거나 직접 고치고 “원문과 비교해 확인했습니다”에 체크하기 전에는 일정에 저장되지 않습니다. 실제 예시에서도 GPT가 `듀비메트`를 `두비메트`로, `애니코프`를 `에니코프`로 읽었는데, 식약처 허가정보 대조로 올바른 품목이 후보로 제시되고 사용자가 이를 선택하는 흐름이 그대로 드러납니다.

## 아키텍처

AI 분석은 **빌드 전에 개발 PC에서 한 번만** 실행하고, 운영 서버는 정적 파일만 제공합니다. 방문자 요청마다 AI를 호출하지 않으므로 운영 서버에 OpenAI 키가 없고, 호출 비용과 업로드 개인정보 문제도 생기지 않습니다.

### 1. 예시 사진 사전 분석 (개발 PC)

```mermaid
flowchart LR
    P["sample-photos/*.jpg<br/>개인정보 가린 원본<br/>(커밋 안 함)"] --> S["api/analyze_samples.py"]
    S --> IMG["images.py<br/>형식·디코딩 검증<br/>EXIF 방향 보정·축소·보정"]
    IMG --> AI["OpenAI 비전 모델<br/>JSON Schema 구조화 출력"]
    AI --> N["extraction.normalize<br/>범위 밖 값 → null"]
    N --> M["matching.py<br/>식약처 공공데이터 대조"]
    M --> MF[("e약은요<br/>의약품 제품 허가정보 08")]
    M --> J["web/src/data/photoSamples.json<br/>ocr · official · candidates"]
    S --> PUB["web/public/samples/photos/*.jpg<br/>EXIF 제거한 공개용 사본"]
```

### 2. 운영 (서버)

```mermaid
flowchart LR
    B["브라우저<br/>React SPA"] -->|HTTPS| H["호스트 Nginx<br/>jong.3geun.com<br/>기존 인증서"]
    H -->|"/medilens-demo/"| W["web 컨테이너<br/>Nginx 정적 파일<br/>127.0.0.1:18090"]
    H -.->|"/medilens-demo/api/ (선택)"| A["api 컨테이너<br/>FastAPI 검색 전용<br/>127.0.0.1:18091"]
    A -.-> MF[("식약처 공공데이터")]
    B --- LS[("localStorage<br/>확인한 일정·체크만")]
    H -->|"/"| PF["포트폴리오 컨테이너"]
    H -->|"/bing-wallpaper/"| BW["월페이퍼 컨테이너"]
```

- **web**: Vite로 빌드한 React 앱을 비루트 Nginx 컨테이너가 `/medilens-demo/` 아래에서 제공합니다. 직접 접속·새로고침은 `index.html`로 응답하고, 해시가 붙은 자산은 1년 캐시합니다. CSP·`nosniff`·`noindex` 헤더를 붙입니다.
- **api (선택)**: 실시간 의약품 검색을 켤 때만 `api` 프로필로 실행합니다. 꺼져 있으면 검색은 샘플 약품 목록으로 동작하고, web 컨테이너가 `/medilens-demo/api/`에 `503 feature_disabled`를 돌려줘 화면이 엉뚱한 HTML을 받지 않습니다.
- **저장**: 서버 DB가 없습니다. 사용자가 확인한 일정과 체크 상태만 브라우저 `localStorage`(`medilens-demo:v1:schedule`)에 저장하고, 사진과 미확인 인식 결과는 저장하지 않습니다. 시크릿 창이나 다른 브라우저와는 공유되지 않습니다.
- **격리**: 포트폴리오·월페이퍼와 별도 Compose 프로젝트로 실행하고, 포트는 호스트 루프백에만 바인딩합니다. 컨테이너는 읽기 전용 파일 시스템, `cap_drop: ALL`, `no-new-privileges`, 메모리·PID 제한을 적용합니다.

### 데이터 구조

인식 결과는 원문에서 읽은 값과 공식 데이터를 섞지 않습니다.

```jsonc
{
  "source": "ocr",               // ocr: 실제 AI 분석, sample: 가상 샘플
  "model": "gpt-5.4",
  "medicines": [
    {
      "ocr": { "name": "두비메트서방정0.5/10…", "dosage_per_take": 1, "daily_count": 6, "days": 3, "checked_times": [], "meal_timing": null, ... },
      "official": null,          // 정확히 일치하는 공식 품목이 있을 때만
      "candidates": [{ "item_seq": "…", "item_name": "듀비메트서방정0.5/1000밀리그램", "source": "식품의약품안전처 의약품 제품 허가정보" }]
    }
  ]
}
```

## 기술 스택

| 영역        | 사용 기술                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------- |
| 프런트엔드  | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Vitest + Testing Library           |
| 분석·API    | Python 3.13, FastAPI, Pillow, httpx, OpenAI SDK (Chat Completions + JSON Schema 구조화 출력) |
| 외부 데이터 | 식약처 의약품개요정보(e약은요), 의약품 제품 허가정보(`DrugPrdtPrmsnInfoService08`)           |
| 운영        | Docker Compose, 비루트 Nginx, 호스트 Nginx 리버스 프록시(HTTPS)                              |

## 폴더 구조

```text
web/                        React 프런트엔드 (독립 npm 패키지)
  src/pages/                Home, Scan, Review(결과 확인·직접 입력), Search, Schedule
  src/components/           Layout, MedicineEditor(약 정보 편집), SampleBadge
  src/lib/                  draft(입력 검증·변환), storage(localStorage·날짜별 복용), api, dates
  src/data/                 photoSamples.json(사전 분석 결과), samples.ts(가상 샘플), sampleMedicines.ts
  public/samples/           가상 약봉투 SVG, photos/(공개용 예시 사진)
  nginx.conf, Dockerfile    컨테이너 Nginx와 이미지
api/                        Python
  analyze_samples.py        예시 사진 사전 분석 스크립트 (개발 PC 전용)
  app/images.py             이미지 검증·전처리
  app/extraction.py         OpenAI 호출, 응답 스키마, 값 정규화
  app/matching.py           약 이름 정규화·공식 품목 대조·후보 생성
  app/public_data.py        식약처 API 클라이언트 (캐시, 실패와 결과 없음 구분)
  app/pipeline.py           사진 → 인식 → 대조 파이프라인
  app/main.py, limits.py    실시간 검색 API, IP별 요청 제한
  tests/                    pytest
sample-photos/              예시 원본 사진 (커밋하지 않음)
docker-compose.yml          web(기본), api(api 프로필)
nginx-host-locations.conf   호스트 Nginx에 추가할 location 예시
docs/SPEC.md                작업지시서·설계서
```

## 팀 프로젝트 원본과의 차이

| 항목      | 팀 원본                                                         | 이 데모                                                                              |
| --------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 사용자    | 회원가입·소셜 로그인·관리자                                     | 로그인 없음                                                                          |
| 사진 분석 | 사용자 업로드 → 서버에서 실시간 분석                            | 예시 사진을 개발 PC에서 미리 분석해 결과만 배포                                      |
| AI 호출   | 회전(`gpt-5.4-mini`)·추출(`gpt-5.4`)·텍스트(`gpt-4o`) 경로 분리 | 추출 경로 하나 + JSON Schema 구조화 출력, 모델은 `OPENAI_VISION_MODEL`로 지정        |
| 빈 값     | 프롬프트가 추정값으로 채우게 함                                 | 확인되지 않은 값은 `null`, 사용자가 채움                                             |
| 이름 보정 | DB에 적재한 품목으로 자동 보정                                  | 정확히 일치할 때만 연결, 나머지는 후보로 제시 (잘린 이름·첫 글자 오인식 재검색 포함) |
| 허가정보  | `Service07`                                                     | 현재 공식 문서 기준 `Service08`                                                      |
| 저장      | PostgreSQL (일정·복용 기록·알림·가족 공유)                      | 브라우저 `localStorage`                                                              |
| 제외      | —                                                               | 가족 QR 공유, 푸시 알림, 메일, 공지·문의, 심평원 약가·분류                           |

## 실행

### 프런트엔드

Node.js 22.12 이상이 필요합니다. Windows PowerShell에서 `npm`이 막히면 `npm.cmd`를 사용하세요.

```bash
cd web && npm ci
```

```bash
cd web && npm run dev
```

http://127.0.0.1:5180/medilens-demo/ 를 엽니다. `npm run check`는 ESLint → 테스트 → 타입 검사·빌드를 실행합니다.

### 예시 약봉투 추가

1. 이름·주민번호·병원·약국명·바코드·QR 등을 가린 사진(JPG·PNG·WebP)을 `sample-photos/`에 넣습니다. 파일 이름(영문·숫자)이 예시 id가 됩니다.
2. `api/.env`를 만들고 키를 넣습니다. 이 파일은 커밋되지 않습니다.

   ```ini
   OPENAI_API_KEY=발급받은_키
   OPENAI_VISION_MODEL=gpt-5.4
   # (선택) 공공데이터 키가 있으면 약 이름 후보도 함께 만든다
   PUBLIC_DATA_SERVICE_KEY=
   PERMIT_SEARCH_ENABLED=true
   ```

3. 분석합니다. 새 사진만 분석하며 `--all`은 전체, `--only <id>`는 해당 사진, `--rematch`는 OpenAI 호출 없이 공공데이터 대조만 다시 실행합니다.

   ```bash
   cd api && python -m venv .venv && .venv/Scripts/pip install -r requirements.txt pytest
   ```

   ```bash
   cd api && .venv/Scripts/python analyze_samples.py
   ```

4. `web/public/samples/photos/`(공개용 사본)와 `web/src/data/photoSamples.json`(결과)이 갱신됩니다. 카드 제목·설명·대체 텍스트는 JSON에서 고치면 다시 분석해도 유지됩니다. 인식 결과는 고치지 않고 두는 것이 데모의 의도입니다.
5. 공개용 사본에 개인정보가 보이지 않는지 확인한 뒤 빌드·배포합니다.

Linux·macOS에서는 `.venv/Scripts/` 대신 `.venv/bin/`을 사용합니다. 백엔드 테스트는 `.venv/Scripts/python -m pytest`입니다.

### 실시간 검색 API (선택)

```bash
cd api && .venv/Scripts/uvicorn app.main:app --port 8000
```

`VITE_LIVE_SEARCH_ENABLED=true`로 프런트 개발 서버를 띄우면 `/medilens-demo/api`가 `127.0.0.1:8000`으로 프록시됩니다.

| 경로                                     | 설명                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GET /medilens-demo/api/medicines?q=...` | `{query, otc: {status, items}, permits: {status, items}}`. 그룹별 `ok`/`error`/`disabled`로 실패와 결과 없음 구분 |
| `GET /healthz`                           | 내부 상태 확인 (호스트 Nginx에서 공개하지 않음)                                                                   |

오류는 `{"error": {"code", "message"}}` 형식입니다(`feature_disabled` 503, `invalid_request` 400, `rate_limited` 429, `upstream_error` 502). 검색은 IP별 분당 30회로 제한합니다. 카운터는 프로세스 메모리에 있어 워커 1개로 운영하고, 여러 프로세스로 늘릴 때는 `REDIS_URL`로 공유합니다. 로그에는 메서드·경로·상태·처리 시간만 남기고 검색어와 키는 기록하지 않습니다.

## 서버 배포

기존 포트폴리오·월페이퍼와 별도 Compose 프로젝트(`medilens-demo`)로 실행합니다.

```sh
cp .env.example .env   # 공공데이터 키만 서버에서 채운다 (OpenAI 키는 넣지 않음)
docker compose build web
docker compose up -d --no-deps web
curl -fsS http://127.0.0.1:18090/healthz
```

실시간 검색을 켤 때는 `docker compose --profile api up -d --build api`를 실행하고 `VITE_LIVE_SEARCH_ENABLED=true`로 web을 다시 빌드합니다. `nginx-host-locations.conf`의 location을 기존 HTTPS server block에 추가하고 `sudo nginx -t` 후 reload 합니다.

배포 후 확인 항목:

- `/medilens-demo/`와 `/medilens-demo/schedule` 직접 접속·새로고침
- 기존 포트폴리오 `/`, `/projects/medilens`, `/bing-wallpaper/` 응답 유지
- 새 브라우저에서 예시 선택 → 결과 수정 → 일정 등록 → 체크, 새로고침 후 복원, 시크릿 창에서 일정이 보이지 않음, 초기화 후 삭제
- 공개된 예시 사진에 개인정보가 보이지 않음

## 검증 상태

- 프런트엔드: ESLint, 타입 검사, 컴포넌트·흐름 테스트 14개, 프로덕션 빌드 통과. 모바일 한 열·데스크톱 2열 레이아웃은 브라우저에서 확인했습니다.
- 백엔드: pytest 17개 (검색 API, 요청 제한, 이미지 검증·EXIF 제거, 이름 대조, 공공데이터 응답 파싱).
- 실제 예시 1건을 `gpt-5.4`로 분석했고, 식약처 e약은요·허가정보 08 API 응답을 실제 키로 확인했습니다.
- Docker 이미지 빌드와 Nginx 런타임, 공개 HTTPS 경로는 서버 배포 시 확인이 필요합니다.
