import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarPlus, ChevronDown, Plus } from 'lucide-react'
import MedicineEditor from '../components/MedicineEditor'
import SampleBadge from '../components/SampleBadge'
import { useDemo } from '../lib/DemoContext'
import { isIsoDate, today } from '../lib/dates'
import {
  emptyDraft,
  fromExtracted,
  toMedication,
  validateDraft,
  type DraftMedicine,
} from '../lib/draft'
import type { ScanSession } from '../lib/types'

export default function ReviewPage({ mode }: { mode: 'scan' | 'manual' }) {
  const { scan } = useDemo()
  if (mode === 'scan' && !scan) {
    return (
      <section className="card mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">확인할 인식 결과가 없습니다</h1>
        <p className="mt-2 text-slate-600">
          확인 전 결과는 저장하지 않으므로 새로고침하면 사라집니다. 약봉투를 다시 선택하세요.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link to="/scan" className="btn btn-primary">
            약봉투 선택
          </Link>
          <Link to="/manual" className="btn btn-secondary">
            직접 입력
          </Link>
        </div>
      </section>
    )
  }
  // key로 세션이 바뀔 때 편집 상태를 새로 만든다.
  return (
    <ReviewForm
      key={mode === 'scan' ? scan!.title + scan!.imageUrl : 'manual'}
      mode={mode}
      scan={mode === 'scan' ? scan : null}
    />
  )
}

function ReviewForm({ mode, scan }: { mode: 'scan' | 'manual'; scan: ScanSession | null }) {
  const navigate = useNavigate()
  const { addMedications, setScan } = useDemo()
  const [drafts, setDrafts] = useState<DraftMedicine[]>(() =>
    scan ? scan.result.medicines.map(fromExtracted) : [emptyDraft()],
  )
  const [startDate, setStartDate] = useState(today)
  const [confirmed, setConfirmed] = useState(mode === 'manual')
  const [showErrors, setShowErrors] = useState(false)

  const included = drafts.filter((draft) => draft.include)
  const errors = drafts.map(validateDraft)
  const invalidCount = drafts.filter(
    (draft, index) => draft.include && Object.keys(errors[index]).length > 0,
  ).length
  const pendingChoices = included.filter((draft) => draft.needsNameChoice).length
  const startValid = isIsoDate(startDate)
  const ready = included.length > 0 && invalidCount === 0 && confirmed && startValid

  const update = (index: number, draft: DraftMedicine) =>
    setDrafts((current) => current.map((item, position) => (position === index ? draft : item)))

  const register = () => {
    if (!ready) {
      setShowErrors(true)
      return
    }
    const origin = mode === 'manual' ? 'manual' : scan?.result.sample ? 'sample' : 'scan'
    addMedications(included.map((draft) => toMedication(draft, startDate, origin)))
    setScan(null)
    navigate('/schedule', { state: { registered: included.length, date: startDate } })
  }

  const isSample = scan?.result.sample ?? false

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold">{mode === 'manual' ? '직접 입력' : '인식 결과 확인'}</h1>
        {scan?.result.source === 'ocr' ? (
          <span className="badge bg-sky-100 text-sky-800">
            실제 AI 분석 결과 · 사전 실행{scan.result.model ? ` (${scan.result.model})` : ''}
          </span>
        ) : (
          isSample && <SampleBadge />
        )}
      </header>

      <div className={scan ? 'grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}>
        {scan && <PreviewPanel scan={scan} />}

        <div className="space-y-4">
          {scan && (
            <p className="text-slate-600">
              원문과 비교해 값을 확인하고 필요하면 수정하세요. 확인되지 않은 값은 비워 두었습니다.
            </p>
          )}
          {scan?.result.warnings.map((warning) => (
            <p
              key={warning}
              className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
            >
              <AlertTriangle size={16} aria-hidden="true" /> {warning}
            </p>
          ))}
          {scan && scan.result.medicines.length === 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              인식된 약이 없습니다. 아래에서 약을 직접 추가하세요.
            </p>
          )}

          {drafts.map((draft, index) => (
            <MedicineEditor
              key={draft.key}
              title={`약 ${index + 1}${draft.name ? ` · ${draft.name}` : ''}`}
              draft={draft}
              errors={errors[index]}
              showErrors={showErrors}
              allowExclude={Boolean(scan)}
              onChange={(next) => update(index, next)}
              onRemove={
                drafts.length > 1 || !scan
                  ? () =>
                      setDrafts((current) => current.filter((_, position) => position !== index))
                  : undefined
              }
            />
          ))}

          <button
            type="button"
            className="btn btn-secondary w-full"
            onClick={() => setDrafts((current) => [...current, emptyDraft()])}
          >
            <Plus size={18} aria-hidden="true" /> 약 추가
          </button>

          <section className="card space-y-3 p-4 md:p-5" aria-labelledby="register-title">
            <h2 id="register-title" className="font-bold">
              일정 등록
            </h2>
            <div className="max-w-xs">
              <label htmlFor="start-date" className="field-label">
                복용 시작일
              </label>
              <input
                id="start-date"
                type="date"
                className="field-input"
                value={startDate}
                aria-invalid={!startValid}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            {scan && (
              <label className="flex items-start gap-2 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                인식 결과를 원문과 비교해 확인했습니다
              </label>
            )}
            <p className="text-xs text-slate-500">일정은 이 브라우저에만 저장됩니다.</p>
          </section>
        </div>
      </div>

      {/* 모바일에서도 등록 버튼을 항상 찾을 수 있게 하단에 고정한다. */}
      <div className="sticky bottom-16 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-2xl md:border">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">
            {registerHint({
              included: included.length,
              invalidCount,
              pendingChoices,
              confirmed,
              startValid,
              scan: Boolean(scan),
            })}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            aria-disabled={!ready}
            onClick={register}
          >
            <CalendarPlus size={18} aria-hidden="true" />
            {included.length > 0 ? `${included.length}개 약 일정 등록` : '일정 등록'}
          </button>
        </div>
      </div>
    </div>
  )
}

function registerHint({
  included,
  invalidCount,
  pendingChoices,
  confirmed,
  startValid,
  scan,
}: {
  included: number
  invalidCount: number
  pendingChoices: number
  confirmed: boolean
  startValid: boolean
  scan: boolean
}) {
  if (included === 0) return '일정에 포함할 약을 하나 이상 선택하세요.'
  if (pendingChoices > 0) return `약 이름 후보 ${pendingChoices}건을 선택하거나 직접 수정하세요.`
  if (invalidCount > 0) return `입력을 확인해야 하는 약이 ${invalidCount}개 있습니다.`
  if (!startValid) return '복용 시작일을 선택하세요.'
  if (scan && !confirmed) return '인식 결과 확인에 체크하면 등록할 수 있습니다.'
  return '모든 항목을 확인했습니다.'
}

function PreviewPanel({ scan }: { scan: ScanSession }) {
  const [open, setOpen] = useState(false)
  if (!scan.imageUrl) return null
  return (
    <aside className="lg:sticky lg:top-20 lg:self-start">
      <div className="card overflow-hidden">
        <button
          type="button"
          className="flex w-full items-center justify-between p-4 text-left font-semibold lg:hidden"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          원문 보기 · {scan.title}
          <ChevronDown size={18} className={open ? 'rotate-180' : ''} aria-hidden="true" />
        </button>
        <p className="hidden p-4 pb-0 font-semibold lg:block">원문 · {scan.title}</p>
        <div className={`${open ? 'block' : 'hidden'} p-4 lg:block`}>
          <img src={scan.imageUrl} alt={scan.imageAlt} className="w-full rounded-lg bg-slate-100" />
        </div>
      </div>
    </aside>
  )
}
