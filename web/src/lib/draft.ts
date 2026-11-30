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
  // 직접 입력·수정 흐름에서 후보 선택이 필요한 경우에만 true. 인식 결과는 가장 비슷한 후보를 미리 고른다.
  needsNameChoice: boolean
  /** 공식 품목이 없어 가장 비슷한 후보를 자동으로 골랐다. */
  autoName: boolean
  /** 원문에 체크된 시간대가 없어(또는 부족해) 기본 복용 시간으로 채웠다. */
  autoTimes: boolean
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

/** 하루 횟수별 기본 복용 시간. 원문에 시간대 체크가 없을 때 바로 등록할 수 있게 채운다. */
export const DEFAULT_TIMES: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '18:30'],
  3: ['08:00', '12:30', '18:30'],
  4: ['08:00', '12:30', '18:30', '22:00'],
  5: ['08:00', '11:00', '14:00', '18:30', '22:00'],
  6: ['08:00', '10:30', '13:00', '15:30', '18:30', '22:00'],
}

/** 체크된 시간을 먼저 쓰고, 모자라면 기본 시간 중 겹치지 않는 것으로 채운다. */
const fillTimes = (checked: string[], count: number) => {
  const times = checked.slice(0, count)
  for (const time of DEFAULT_TIMES[count] ?? []) {
    if (times.length >= count) break
    if (!times.includes(time)) times.push(time)
  }
  return times.sort()
}

// 비교용 이름: 괄호·공백·말줄임을 빼고 밀리그램 표기를 맞춘다.
const canonical = (value: string) =>
  value
    .replace(/\([^)]*\)/g, '')
    .replace(/밀리그램/g, 'mg')
    .replace(/[\s…]|\.{3}/g, '')
    .toLowerCase()

const commonSubsequence = (a: string, b: string) => {
  const row = new Array(b.length + 1).fill(0)
  for (const char of a) {
    let previous = 0
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j]
      row[j] = char === b[j - 1] ? previous + 1 : Math.max(row[j], row[j - 1])
      previous = current
    }
  }
  return row[b.length]
}

/**
 * 인식한 이름과 가장 비슷한 후보. 약봉투 이름은 뒤가 잘린 경우("…")가 많아
 * 후보도 인식한 길이만큼만 잘라 비교하고, 같으면 공공데이터 순위를 따른다.
 */
export const bestCandidate = (ocrName: string | null, candidates: NameCandidate[]) => {
  if (candidates.length === 0) return null
  if (!ocrName) return candidates[0]
  const target = canonical(ocrName)
  let best = candidates[0]
  let bestScore = -1
  for (const candidate of candidates) {
    const name = canonical(candidate.item_name).slice(0, target.length)
    const score = commonSubsequence(target, name) / Math.max(target.length, name.length, 1)
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return best
}

/** 한 약봉투 안에서 가장 많이 쓰인 복용 일수(없으면 3일). 일수가 가려진 약의 기본값으로 쓴다. */
export const commonDays = (medicines: ExtractedMedicine[]) => {
  const counts = new Map<number, number>()
  for (const { ocr } of medicines)
    if (ocr.days !== null) counts.set(ocr.days, (counts.get(ocr.days) ?? 0) + 1)
  let days = 3
  let most = 0
  for (const [value, count] of counts)
    if (count > most) {
      days = value
      most = count
    }
  return days
}

/**
 * 인식 결과를 편집 초안으로 바꾼다. 데모에서는 따로 입력하지 않아도 바로 등록할 수 있게
 * 확인되지 않은 값은 기본값으로 채우고, 무엇을 채웠는지는 missing·autoName·autoTimes로 남겨 화면에 표시한다.
 */
export const fromExtracted = (medicine: ExtractedMedicine, defaultDays = 3): DraftMedicine => {
  const { ocr, official, candidates } = medicine
  const checkedTimes = timesFromChecked(ocr.checked_times ?? [])
  const rawCount = ocr.daily_count ?? (checkedTimes.length || 1)
  const count = Math.min(Math.max(rawCount, 1), LIMITS.dailyCount)
  const missing: DraftMedicine['missing'] = []
  if (!ocr.name) missing.push('name')
  if (ocr.dosage_per_take === null) missing.push('dosage')
  if (ocr.daily_count === null) missing.push('dailyCount')
  if (ocr.days === null) missing.push('days')
  const picked = official ? null : bestCandidate(ocr.name, candidates)
  return {
    key: nextKey(),
    name: official
      ? displayName(official.item_name)
      : picked
        ? displayName(picked.item_name)
        : (ocr.name ?? ''),
    needsNameChoice: false,
    autoName: Boolean(picked),
    autoTimes: checkedTimes.length < count,
    candidates,
    itemSeq: official?.item_seq ?? picked?.item_seq ?? null,
    ocrName: ocr.name,
    dosage: toText(ocr.dosage_per_take ?? 1),
    unit: ocr.dosage_unit ?? '정',
    dailyCount: String(count),
    days: String(ocr.days ?? defaultDays),
    times: fillTimes(checkedTimes, count),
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
  autoName: false,
  autoTimes: false,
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
