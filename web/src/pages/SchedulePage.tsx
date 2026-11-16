import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import MedicineEditor from '../components/MedicineEditor'
import SampleBadge from '../components/SampleBadge'
import { useDemo } from '../lib/DemoContext'
import {
  addDays,
  formatDateLabel,
  formatTimeLabel,
  isIsoDate,
  parseIsoDate,
  today,
  weekdayLabel,
} from '../lib/dates'
import { fromMedication, validateDraft, type DraftMedicine } from '../lib/draft'
import { dosesForDate, endDate } from '../lib/storage'
import type { Medication } from '../lib/types'

interface LocationState {
  registered?: number
  date?: string
}

export default function SchedulePage() {
  const location = useLocation()
  const state = (location.state ?? {}) as LocationState
  const { schedule, toggleDose, removeMedication, resetDemo, storageAvailable } = useDemo()
  const [selected, setSelected] = useState(() =>
    state.date && isIsoDate(state.date) ? state.date : today(),
  )
  const [notice, setNotice] = useState(
    state.registered ? `${state.registered}개 약을 일정에 등록했습니다.` : '',
  )
  const [editing, setEditing] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const doses = dosesForDate(schedule.medications, selected)
  const done = doses.filter((dose) => schedule.checks[dose.key]).length
  const week = Array.from({ length: 7 }, (_, index) => addDays(selected, index - 3))
  const hasDoses = (date: string) => dosesForDate(schedule.medications, date).length > 0

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">복용 일정</h1>
          <p className="mt-1 text-sm text-slate-600">
            일정과 체크 기록은 현재 브라우저에만 저장됩니다.
          </p>
        </div>
        {schedule.medications.length > 0 && (
          <div className="flex gap-2">
            {confirmReset ? (
              <>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    resetDemo()
                    setConfirmReset(false)
                    setNotice('데모 데이터를 초기화했습니다.')
                  }}
                >
                  모두 삭제
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirmReset(false)}
                >
                  취소
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={18} aria-hidden="true" /> 데모 데이터 초기화
              </button>
            )}
          </div>
        )}
      </header>

      <div role="status" aria-live="polite">
        {confirmReset && (
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            등록한 일정 {schedule.medications.length}개와 체크 기록이 모두 삭제됩니다.
          </p>
        )}
        {notice && !confirmReset && (
          <p className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            {notice}
            <button
              type="button"
              className="btn btn-ghost min-h-8 px-2 text-xs"
              onClick={() => setNotice('')}
            >
              닫기
            </button>
          </p>
        )}
        {!storageAvailable && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            브라우저 저장소를 사용할 수 없어 새로고침하면 일정이 사라집니다.
          </p>
        )}
      </div>

      {schedule.medications.length === 0 ? (
        <section className="card p-8 text-center">
          <CalendarDays className="mx-auto text-slate-300" size={40} aria-hidden="true" />
          <h2 className="mt-3 font-bold">등록된 일정이 없습니다</h2>
          <p className="mt-1 text-sm text-slate-600">샘플 약봉투로 시작하거나 직접 입력하세요.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link to="/scan" className="btn btn-primary">
              샘플로 시작
            </Link>
            <Link to="/manual" className="btn btn-secondary">
              직접 입력
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section aria-labelledby="day-title" className="space-y-4">
            <div className="card p-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost min-h-10 px-2"
                  onClick={() => setSelected(addDays(selected, -7))}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  <span className="sr-only">이전 주</span>
                </button>
                <ol className="grid flex-1 grid-cols-7 gap-1">
                  {week.map((date) => {
                    const active = date === selected
                    return (
                      <li key={date}>
                        <button
                          type="button"
                          aria-pressed={active}
                          aria-label={`${formatDateLabel(date)}${hasDoses(date) ? ', 일정 있음' : ''}`}
                          onClick={() => setSelected(date)}
                          className={`flex w-full flex-col items-center rounded-xl py-2 text-sm ${
                            active ? 'bg-brand-600 text-white' : 'hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className={`text-xs ${active ? 'text-brand-100' : 'text-slate-500'}`}
                          >
                            {weekdayLabel(date)}
                          </span>
                          <span className="font-bold">{parseIsoDate(date).getDate()}</span>
                          <span
                            className={`mt-1 h-1.5 w-1.5 rounded-full ${
                              hasDoses(date)
                                ? active
                                  ? 'bg-white'
                                  : 'bg-brand-500'
                                : 'bg-transparent'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    )
                  })}
                </ol>
                <button
                  type="button"
                  className="btn btn-ghost min-h-10 px-2"
                  onClick={() => setSelected(addDays(selected, 7))}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                  <span className="sr-only">다음 주</span>
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 px-1">
                <label htmlFor="schedule-date" className="sr-only">
                  날짜 선택
                </label>
                <input
                  id="schedule-date"
                  type="date"
                  className="field-input w-auto"
                  value={selected}
                  onChange={(event) =>
                    isIsoDate(event.target.value) && setSelected(event.target.value)
                  }
                />
                {selected !== today() && (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-10 text-sm"
                    onClick={() => setSelected(today())}
                  >
                    오늘
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <h2 id="day-title" className="text-lg font-bold">
                {formatDateLabel(selected)}
              </h2>
              {doses.length > 0 && (
                <p className="text-sm text-slate-600">
                  {doses.length}회 중 <strong className="text-brand-700">{done}회</strong> 복용
                </p>
              )}
            </div>

            {doses.length === 0 ? (
              <p className="card p-6 text-center text-sm text-slate-600">
                이 날짜에는 복용 일정이 없습니다.
              </p>
            ) : (
              <ul className="space-y-2">
                {doses.map((dose) => {
                  const checked = Boolean(schedule.checks[dose.key])
                  const { medication } = dose
                  return (
                    <li key={dose.key}>
                      <label
                        className={`card flex cursor-pointer items-center gap-4 p-4 ${
                          checked ? 'border-emerald-200 bg-emerald-50/60' : 'hover:border-brand-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="peer sr-only"
                          checked={checked}
                          onChange={() => toggleDose(dose.key)}
                        />
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-brand-600 ${
                            checked
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-slate-300'
                          }`}
                          aria-hidden="true"
                        >
                          {checked && <Check size={18} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-500">
                            {formatTimeLabel(dose.time)}
                            {medication.mealTiming ? ` · ${medication.mealTiming}` : ''}
                          </span>
                          <span
                            className={`block font-bold ${checked ? 'text-slate-500 line-through' : ''}`}
                          >
                            {medication.name}
                          </span>
                          <span className="block text-sm text-slate-600">
                            1회 {medication.dosage}
                            {medication.unit}
                            {medication.guidance ? ` · ${medication.guidance}` : ''}
                          </span>
                        </span>
                        <span className="sr-only">{checked ? '복용 완료' : '복용 전'}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="medications-title" className="space-y-3">
            <h2 id="medications-title" className="text-lg font-bold">
              등록한 약 {schedule.medications.length}개
            </h2>
            <ul className="space-y-3">
              {schedule.medications.map((medication) => (
                <li key={medication.id}>
                  {editing === medication.id ? (
                    <EditMedication medication={medication} onDone={() => setEditing(null)} />
                  ) : (
                    <div className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 font-bold">
                            {medication.name}
                            {medication.origin === 'sample' && <SampleBadge label="샘플" />}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            1회 {medication.dosage}
                            {medication.unit} · 하루 {medication.dailyCount}회 · {medication.days}일
                          </p>
                          <p className="text-sm text-slate-600">
                            {medication.times.map(formatTimeLabel).join(', ')}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateLabel(medication.startDate)} ~{' '}
                            {formatDateLabel(endDate(medication))}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            className="btn btn-ghost min-h-10 px-2"
                            onClick={() => {
                              setEditing(medication.id)
                              setConfirmDelete(null)
                            }}
                          >
                            <Pencil size={18} aria-hidden="true" />
                            <span className="sr-only">{medication.name} 수정</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost min-h-10 px-2 text-red-700"
                            onClick={() => setConfirmDelete(medication.id)}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                            <span className="sr-only">{medication.name} 삭제</span>
                          </button>
                        </div>
                      </div>
                      {confirmDelete === medication.id && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                          <span>이 약의 일정과 체크 기록을 삭제할까요?</span>
                          <button
                            type="button"
                            className="btn btn-danger min-h-9"
                            onClick={() => {
                              removeMedication(medication.id)
                              setConfirmDelete(null)
                              setNotice(`${medication.name} 일정을 삭제했습니다.`)
                            }}
                          >
                            삭제
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost min-h-9"
                            onClick={() => setConfirmDelete(null)}
                          >
                            취소
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}

function EditMedication({ medication, onDone }: { medication: Medication; onDone: () => void }) {
  const { updateMedication } = useDemo()
  const [draft, setDraft] = useState<DraftMedicine>(() => fromMedication(medication))
  const [startDate, setStartDate] = useState(medication.startDate)
  const [showErrors, setShowErrors] = useState(false)
  const errors = validateDraft(draft)
  const valid = Object.keys(errors).length === 0 && isIsoDate(startDate)

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) {
          setShowErrors(true)
          return
        }
        updateMedication({
          ...medication,
          name: draft.name.trim(),
          dosage: Number(draft.dosage),
          unit: draft.unit,
          dailyCount: Number(draft.dailyCount),
          days: Number(draft.days),
          times: [...draft.times].sort(),
          mealTiming: draft.mealTiming,
          guidance: draft.guidance.trim(),
          itemSeq: draft.itemSeq,
          startDate,
        })
        onDone()
      }}
    >
      <MedicineEditor
        title={`${medication.name} 수정`}
        draft={draft}
        errors={errors}
        showErrors={showErrors}
        onChange={setDraft}
      />
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor={`start-${medication.id}`} className="field-label">
            복용 시작일
          </label>
          <input
            id={`start-${medication.id}`}
            type="date"
            className="field-input"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={onDone}>
            취소
          </button>
          <button type="submit" className="btn btn-primary">
            저장
          </button>
        </div>
      </div>
    </form>
  )
}
