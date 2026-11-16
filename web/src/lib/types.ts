// 사전 분석 결과(photoSamples.json)와 가상 샘플이 같은 구조를 사용한다.
// ocr: 원문에서 읽은 값(식별 불가 시 null), official: 공식 데이터에서 연결된 품목.
export type MealTiming = '식전' | '식후'

export interface OcrFields {
  name: string | null
  dosage_per_take: number | null
  dosage_unit: string | null
  daily_count: number | null
  days: number | null
  checked_times: string[]
  meal_timing: MealTiming | null
  guidance: string | null
}

export interface OfficialProduct {
  item_seq: string
  item_name: string
  entp_name: string | null
  source: string
}

export interface NameCandidate {
  item_seq: string | null
  item_name: string
  entp_name: string | null
  source: string
}

export interface ExtractedMedicine {
  ocr: OcrFields
  official: OfficialProduct | null
  candidates: NameCandidate[]
}

export interface ScanResult {
  source: 'sample' | 'ocr'
  sample: boolean
  medicines: ExtractedMedicine[]
  warnings: string[]
  /** 사전 실행한 실제 분석 결과의 모델 ID와 분석 시각 */
  model?: string
  analyzed_at?: string
}

export interface ScanSession {
  result: ScanResult
  title: string
  imageUrl: string | null
  imageAlt: string
}

export type Origin = 'sample' | 'scan' | 'manual'

export interface Medication {
  id: string
  name: string
  dosage: number
  unit: string
  dailyCount: number
  days: number
  times: string[]
  startDate: string
  mealTiming: MealTiming | null
  guidance: string
  origin: Origin
  itemSeq: string | null
  createdAt: string
}

export interface StoredSchedule {
  version: 1
  medications: Medication[]
  checks: Record<string, string>
}

export interface MedicineOverview {
  efficacy: string | null
  use_method: string | null
  warning: string | null
  interaction: string | null
  side_effect: string | null
  storage: string | null
}

export interface MedicineItem {
  item_seq: string
  item_name: string
  entp_name: string | null
  source: string
  overview: MedicineOverview | null
  etc_otc?: string | null
  overview_source?: string | null
}

export type GroupStatus = 'ok' | 'error' | 'disabled'

export interface MedicineGroup {
  status: GroupStatus
  items: MedicineItem[]
}

export interface MedicineSearchResult {
  query: string
  sample: boolean
  otc: MedicineGroup
  permits: MedicineGroup
}
