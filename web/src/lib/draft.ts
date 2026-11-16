import { isIsoDate, isTime } from './dates'
import type { ExtractedMedicine, MealTiming, Medication, NameCandidate, Origin } from './types'

export const TIME_PRESETS = [
  { label: '아침', time: '08:00', aliases: ['아침'] },
  { label: '점심', time: '12:30', aliases: ['점심'] },
  { label: '저녁', time: '18:30', aliases: ['저녁'] },
  { label: '자기 전', time: '22:00', aliases: ['취침전', '취침 전', '자기전', '자기 전'] },
] as const

export const UNITS = ['정', '캡슐', '포', 'mL'] as const

export const LIMITS = { dosage: 10, dailyCount: 6, days: 90 }

// 허가정보 품목명의 괄호(성분명·수출명)는 일정 화면에서 읽기 어려워 표시 이름에서 뺀다.
export const displayName = (itemName: string) =>
  itemName.replace(/\s*\([^)]*\)/g, '').trim() || itemName

export interface DraftMedicine {
  key: string
  name: string
  // 후보가 있으면 사용자가 후보를 고르거나 이름을 직접 고치기 전까지 등록할 수 없다.
  needsNameChoice: boolean
  candidates: NameCandidate[]
  itemSeq: string | null
  ocrName: string | null
  dosage: string
  unit: string
  dailyCount: string
  days: string
  times: string[]
  mealTiming: MealTiming | null
  guidance: string
  include: boolean
  missing: Array<'name' | 'dosage' | 'dailyCount' | 'days'>
}

let draftSeq = 0
const nextKey = () => `draft-${Date.now().toString(36)}-${(draftSeq += 1)}`

const toText = (value: number | null) =>
  value === null || value === undefined ? '' : String(value)

const timesFromChecked = (checked: string[]) =>
  TIME_PRESETS.filter((preset) =>
    checked.some((label) => (preset.aliases as readonly string[]).includes(label.trim())),
  ).map((preset) => preset.time)

const resizeTimes = (times: string[], count: number) =>
  Array.from({ length: count }, (_, index) => times[index] ?? '')

export const fromExtracted = (medicine: ExtractedMedicine): DraftMedicine => {
  const { ocr, official, candidates } = medicine
  const dailyCount = ocr.daily_count
  const checkedTimes = timesFromChecked(ocr.checked_times ?? [])
  const count = dailyCount ?? (checkedTimes.length || 0)
  const missing: DraftMedicine['missing'] = []
  if (!ocr.name) missing.push('name')
  if (ocr.dosage_per_take === null) missing.push('dosage')
  if (ocr.daily_count === null) missing.push('dailyCount')
  if (ocr.days === null) missing.push('days')
  return {
    key: nextKey(),
    name: official ? displayName(official.item_name) : (ocr.name ?? ''),
    needsNameChoice: !official && candidates.length > 0,
    candidates,
    itemSeq: official?.item_seq ?? null,
    ocrName: ocr.name,
    dosage: toText(ocr.dosage_per_take),
    unit: ocr.dosage_unit ?? '정',
    dailyCount: toText(dailyCount),
    days: toText(ocr.days),
    // 원문에서 체크된 시간대 수가 하루 횟수와 같을 때만 시간을 미리 채운다.
    times: resizeTimes(checkedTimes.length === count ? checkedTimes : [], count),
    mealTiming: ocr.meal_timing,
    guidance: ocr.guidance ?? '',
    include: true,
    missing,
  }
}

export const emptyDraft = (): DraftMedicine => ({
  key: nextKey(),
  name: '',
  needsNameChoice: false,
  candidates: [],
  itemSeq: null,
  ocrName: null,
  dosage: '1',
  unit: '정',
  dailyCount: '',
  days: '',
  times: [],
  mealTiming: null,
  guidance: '',
  include: true,
  missing: [],
})

export const withDailyCount = (draft: DraftMedicine, value: string): DraftMedicine => {
  const count = Number(value)
  const valid = Number.isInteger(count) && count >= 1 && count <= LIMITS.dailyCount
  return {
    ...draft,
    dailyCount: value,
    times: valid ? resizeTimes(draft.times, count) : draft.times,
  }
}

// 프리셋 버튼은 비어 있는 첫 칸에 시간을 넣는다. 이미 있으면 빼서 토글처럼 동작한다.
export const togglePreset = (draft: DraftMedicine, time: string): DraftMedicine => {
  const index = draft.times.indexOf(time)
  if (index >= 0) {
    const times = [...draft.times]
    times[index] = ''
    return { ...draft, times }
  }
  const empty = draft.times.indexOf('')
  if (empty < 0) return draft
  const times = [...draft.times]
  times[empty] = time
  return { ...draft, times }
}

export type DraftErrors = Partial<
  Record<'name' | 'dosage' | 'dailyCount' | 'days' | 'times', string>
>

const parseNumber = (value: string) => (value.trim() === '' ? NaN : Number(value))

export const validateDraft = (draft: DraftMedicine): DraftErrors => {
  const errors: DraftErrors = {}
  if (!draft.name.trim()) errors.name = '약 이름을 입력하세요.'
  else if (draft.name.trim().length > 60) errors.name = '약 이름은 60자 이하로 입력하세요.'
  else if (draft.needsNameChoice) errors.name = '후보 중 하나를 고르거나 이름을 직접 수정하세요.'

  const dosage = parseNumber(draft.dosage)
  if (!(dosage > 0 && dosage <= LIMITS.dosage) || Math.round(dosage * 4) !== dosage * 4)
    errors.dosage = `0.25 단위로 ${LIMITS.dosage} 이하를 입력하세요.`

  const count = parseNumber(draft.dailyCount)
  if (!(Number.isInteger(count) && count >= 1 && count <= LIMITS.dailyCount))
    errors.dailyCount = `1~${LIMITS.dailyCount} 사이 정수를 입력하세요.`

  const days = parseNumber(draft.days)
  if (!(Number.isInteger(days) && days >= 1 && days <= LIMITS.days))
    errors.days = `1~${LIMITS.days} 사이 정수를 입력하세요.`

  if (!errors.dailyCount) {
    if (draft.times.length !== count || draft.times.some((time) => !isTime(time)))
      errors.times = '하루 횟수만큼 복용 시간을 선택하세요.'
    else if (new Set(draft.times).size !== draft.times.length)
      errors.times = '같은 복용 시간이 중복되었습니다.'
  }
  return errors
}

export const isValidDraft = (draft: DraftMedicine) => Object.keys(validateDraft(draft)).length === 0

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `med-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export const toMedication = (
  draft: DraftMedicine,
  startDate: string,
  origin: Origin,
): Medication => {
  if (!isIsoDate(startDate)) throw new Error('invalid start date')
  return {
    id: newId(),
    name: draft.name.trim(),
    dosage: Number(draft.dosage),
    unit: draft.unit,
    dailyCount: Number(draft.dailyCount),
    days: Number(draft.days),
    times: [...draft.times].sort(),
    startDate,
    mealTiming: draft.mealTiming,
    guidance: draft.guidance.trim(),
    origin,
    itemSeq: draft.itemSeq,
    createdAt: new Date().toISOString(),
  }
}

export const fromMedication = (medication: Medication): DraftMedicine => ({
  ...emptyDraft(),
  name: medication.name,
  itemSeq: medication.itemSeq,
  dosage: String(medication.dosage),
  unit: medication.unit,
  dailyCount: String(medication.dailyCount),
  days: String(medication.days),
  times: [...medication.times],
  mealTiming: medication.mealTiming,
  guidance: medication.guidance,
})
