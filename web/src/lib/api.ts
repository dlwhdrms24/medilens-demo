import type { MedicineSearchResult } from './types'

// 실시간 의약품 검색은 공공데이터 키와 테스트를 마친 환경에서 빌드 변수로 켠다.
// 약봉투 분석은 미리 실행한 결과만 사용하므로 API를 호출하지 않는다.
export const features = {
  get liveSearch() {
    return import.meta.env.VITE_LIVE_SEARCH_ENABLED === 'true'
  },
  get apiBase() {
    return (import.meta.env.VITE_API_BASE as string | undefined) || '/medilens-demo/api'
  },
}

export type ApiErrorCode =
  | 'feature_disabled'
  | 'invalid_request'
  | 'rate_limited'
  | 'timeout'
  | 'upstream_error'
  | 'network'
  | 'aborted'
  | 'unknown'

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number

  constructor(code: ApiErrorCode, status = 0) {
    super(code)
    this.code = code
    this.status = status
  }
}

export const errorMessage = (code: ApiErrorCode) =>
  ({
    feature_disabled: '이 환경에서는 실시간 검색이 꺼져 있습니다.',
    invalid_request: '검색어를 확인하세요.',
    rate_limited: '요청이 많습니다. 잠시 후 다시 시도하세요.',
    timeout: '응답 시간이 초과되었습니다.',
    upstream_error: '공공데이터 서비스에 일시적인 문제가 있습니다.',
    network: '서버에 연결할 수 없습니다.',
    aborted: '요청을 취소했습니다.',
    unknown: '알 수 없는 오류가 발생했습니다.',
  })[code]

const KNOWN_CODES = new Set<ApiErrorCode>([
  'feature_disabled',
  'invalid_request',
  'rate_limited',
  'timeout',
  'upstream_error',
])

const request = async <T>(path: string, init: RequestInit): Promise<T> => {
  let response: Response
  try {
    response = await fetch(`${features.apiBase}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new ApiError('aborted')
    throw new ApiError('network')
  }
  if (!response.ok) {
    let code: ApiErrorCode = 'unknown'
    try {
      const body = (await response.json()) as { error?: { code?: string } }
      const received = body.error?.code as ApiErrorCode | undefined
      if (received && KNOWN_CODES.has(received)) code = received
    } catch {
      // 프록시 오류 페이지처럼 JSON이 아닌 응답은 상태 코드로만 판단한다.
    }
    if (code === 'unknown') {
      if (response.status === 429) code = 'rate_limited'
      else if (response.status === 504) code = 'timeout'
      else if (response.status >= 500) code = 'upstream_error'
    }
    throw new ApiError(code, response.status)
  }
  return (await response.json()) as T
}

export const searchMedicines = (query: string, signal?: AbortSignal) =>
  request<MedicineSearchResult>(`/medicines?q=${encodeURIComponent(query)}`, {
    method: 'GET',
    signal,
  })
