import type { ScanResult } from '../lib/types'
import photoSamples from './photoSamples.json'

export interface SampleEnvelope {
  id: string
  title: string
  description: string
  image: string
  imageAlt: string
  /**
   * 데모에서 쓸 하루 복용 횟수. 원문 값이 체험하기에 어색할 때만 지정한다.
   * AI가 읽은 값(result)은 그대로 두고 화면에 넘길 때만 바꾸며, 바꿨다는 안내를 함께 보여 준다.
   */
  demoDailyCount?: number
  result: ScanResult
}

const withDemoDailyCount = (sample: SampleEnvelope): ScanResult => {
  const count = sample.demoDailyCount
  if (!count) return sample.result
  const printed = [...new Set(sample.result.medicines.map(({ ocr }) => ocr.daily_count))]
    .filter((value) => value !== null && value !== count)
    .join(', ')
  if (!printed) return sample.result
  return {
    ...sample.result,
    medicines: sample.result.medicines.map((medicine) => ({
      ...medicine,
      ocr: { ...medicine.ocr, daily_count: count },
    })),
    warnings: [
      ...sample.result.warnings,
      `원문에 인쇄된 횟수(${printed}회)와 달리, 체험하기 쉽도록 하루 ${count}회로 바꿔 채웠습니다.`,
    ],
  }
}

// 실제 약봉투 예시: api/analyze_samples.py가 OpenAI로 미리 분석해 photoSamples.json에 기록한다.
// 방문자 요청마다 AI를 호출하지 않으므로 운영 서버에는 키가 필요 없다.
export const PHOTO_SAMPLES = (photoSamples.samples as SampleEnvelope[]).map((sample) => ({
  ...sample,
  result: { ...withDemoDailyCount(sample), sample: true },
}))
