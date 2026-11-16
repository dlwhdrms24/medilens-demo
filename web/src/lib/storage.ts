import { addDays, isIsoDate, isTime } from './dates'
import type { Medication, StoredSchedule } from './types'

// 확인을 마친 일정과 체크 상태만 데모 전용 네임스페이스에 저장한다.
// 사진 원본과 미확인 추출 결과는 저장하지 않는다.
export const STORAGE_KEY = 'medilens-demo:v1:schedule'

export const emptySchedule = (): StoredSchedule => ({ version: 1, medications: [], checks: {} })

const isMedication = (value: unknown): value is Medication => {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.dosage === 'number' &&
    typeof item.dailyCount === 'number' &&
    typeof item.days === 'number' &&
    Array.isArray(item.times) &&
    item.times.every((time) => typeof time === 'string' && isTime(time)) &&
    typeof item.startDate === 'string' &&
    isIsoDate(item.startDate)
  )
}

export const loadSchedule = (): StoredSchedule => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptySchedule()
    const parsed = JSON.parse(raw) as Partial<StoredSchedule>
    if (parsed.version !== 1 || !Array.isArray(parsed.medications)) return emptySchedule()
    const checks =
      parsed.checks && typeof parsed.checks === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.checks).filter(([, value]) => typeof value === 'string'),
          )
        : {}
    return { version: 1, medications: parsed.medications.filter(isMedication), checks }
  } catch {
    return emptySchedule()
  }
}

export const saveSchedule = (schedule: StoredSchedule) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(schedule))
    return true
  } catch {
    return false
  }
}

export const clearSchedule = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 저장소를 사용할 수 없는 환경에서는 메모리 상태만 초기화한다.
  }
}

export const doseKey = (medicationId: string, date: string, time: string) =>
  `${medicationId}|${date}|${time}`

export interface Dose {
  key: string
  date: string
  time: string
  medication: Medication
}

export const endDate = (medication: Medication) =>
  addDays(medication.startDate, medication.days - 1)

export const dosesForDate = (medications: Medication[], date: string): Dose[] =>
  medications
    .filter((medication) => medication.startDate <= date && date <= endDate(medication))
    .flatMap((medication) =>
      [...medication.times].sort().map((time) => ({
        key: doseKey(medication.id, date, time),
        date,
        time,
        medication,
      })),
    )
    .sort(
      (left, right) =>
        left.time.localeCompare(right.time) ||
        left.medication.name.localeCompare(right.medication.name),
    )

// 일정을 수정하면 더 이상 존재하지 않는 날짜·시간의 체크 기록을 정리한다.
export const pruneChecks = (medications: Medication[], checks: Record<string, string>) => {
  const byId = new Map(medications.map((medication) => [medication.id, medication]))
  return Object.fromEntries(
    Object.entries(checks).filter(([key]) => {
      const [id, date, time] = key.split('|')
      const medication = byId.get(id)
      return Boolean(
        medication &&
        medication.times.includes(time) &&
        medication.startDate <= date &&
        date <= endDate(medication),
      )
    }),
  )
}
