import type { ScanResult } from '../lib/types'
import photoSamples from './photoSamples.json'

export interface SampleEnvelope {
  id: string
  title: string
  description: string
  image: string
  imageAlt: string
  result: ScanResult
}

// 실제 약봉투 예시: api/analyze_samples.py가 OpenAI로 미리 분석해 photoSamples.json에 기록한다.
// 방문자 요청마다 AI를 호출하지 않으므로 운영 서버에는 키가 필요 없다.
export const PHOTO_SAMPLES = (photoSamples.samples as SampleEnvelope[]).map((sample) => ({
  ...sample,
  result: { ...sample.result, sample: true },
}))
