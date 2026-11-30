import { useId } from 'react'
import { AlertTriangle, Check, Trash2 } from 'lucide-react'
import {
  displayName,
  LIMITS,
  TIME_PRESETS,
  togglePreset,
  UNITS,
  withDailyCount,
  type DraftErrors,
  type DraftMedicine,
} from '../lib/draft'

interface Props {
  draft: DraftMedicine
  errors: DraftErrors
  showErrors: boolean
  title: string
  onChange: (draft: DraftMedicine) => void
  onRemove?: () => void
  allowExclude?: boolean
}

const MISSING_LABEL = '원문에서 확인되지 않아 기본값을 넣었어요'

export default function MedicineEditor({
  draft,
  errors,
  showErrors,
  title,
  onChange,
  onRemove,
  allowExclude = false,
}: Props) {
  const id = useId()
  const visible = (key: keyof DraftErrors) => (showErrors || key === 'name') && errors[key]
  const nameError = draft.needsNameChoice || showErrors ? errors.name : undefined
  const disabled = !draft.include

  const describedBy = (key: keyof DraftErrors, hint?: boolean) =>
    [visible(key) ? `${id}-${key}-error` : null, hint ? `${id}-${key}-hint` : null]
      .filter(Boolean)
      .join(' ') || undefined

  const missingHint = (key: DraftMedicine['missing'][number]) =>
    draft.missing.includes(key) ? (
      <p id={`${id}-${key}-hint`} className="mt-1 flex items-center gap-1 text-xs text-amber-700">
        <AlertTriangle size={12} aria-hidden="true" /> {MISSING_LABEL}
      </p>
    ) : null

  return (
    <fieldset className={`card p-4 md:p-5 ${disabled ? 'opacity-60' : ''}`}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-bold" aria-hidden="true">
          {title}
        </h3>
        <div className="flex items-center gap-1">
          {allowExclude && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={draft.include}
                onChange={(event) => onChange({ ...draft, include: event.target.checked })}
              />
              일정에 포함
            </label>
          )}
          {onRemove && (
            <button type="button" className="btn btn-ghost min-h-10 px-2" onClick={onRemove}>
              <Trash2 size={18} aria-hidden="true" />
              <span className="sr-only">{title} 삭제</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor={`${id}-name`} className="field-label">
            약 이름
          </label>
          <input
            id={`${id}-name`}
            className="field-input"
            value={draft.name}
            disabled={disabled}
            maxLength={80}
            aria-invalid={Boolean(nameError) && !disabled}
            aria-describedby={describedBy('name', draft.missing.includes('name'))}
            onChange={(event) =>
              onChange({
                ...draft,
                name: event.target.value,
                needsNameChoice: false,
                autoName: false,
                itemSeq: null,
              })
            }
          />
          {missingHint('name')}
          {draft.ocrName && draft.ocrName !== draft.name && (
            <p className="mt-1 text-xs text-slate-500">
              원문 인식: {draft.ocrName}
              {draft.autoName && ' → 가장 비슷한 후보로 채웠어요. 아래에서 바꿀 수 있어요.'}
            </p>
          )}
          {draft.candidates.length > 0 && (
            <div className="mt-2 rounded-lg bg-slate-50 p-3">
              <p className="text-sm font-semibold text-slate-700" id={`${id}-candidates`}>
                비슷한 약 이름 후보
              </p>
              <div
                className="mt-2 flex flex-wrap gap-2"
                role="group"
                aria-labelledby={`${id}-candidates`}
              >
                {draft.candidates.map((candidate) => {
                  const selected =
                    !draft.needsNameChoice && draft.name === displayName(candidate.item_name)
                  return (
                    <button
                      key={`${candidate.item_seq}-${candidate.item_name}`}
                      type="button"
                      disabled={disabled}
                      aria-pressed={selected}
                      className={`btn min-h-10 border px-3 text-sm ${
                        selected
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                      onClick={() =>
                        onChange({
                          ...draft,
                          name: displayName(candidate.item_name),
                          itemSeq: candidate.item_seq,
                          needsNameChoice: false,
                          autoName: false,
                        })
                      }
                    >
                      {selected && <Check size={14} aria-hidden="true" />}
                      {candidate.item_name}
                      {candidate.entp_name && (
                        <span className="text-xs font-normal text-slate-500">
                          {candidate.entp_name}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                후보 출처:{' '}
                {[...new Set(draft.candidates.map((candidate) => candidate.source))].join(', ')}
              </p>
            </div>
          )}
          {nameError && !disabled && (
            <p id={`${id}-name-error`} className="mt-1 text-sm text-red-700">
              {nameError}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-2">
            <label htmlFor={`${id}-dosage`} className="field-label">
              1회 복용량
            </label>
            <div className="flex gap-2">
              <input
                id={`${id}-dosage`}
                className="field-input"
                type="number"
                inputMode="decimal"
                min={0.25}
                max={LIMITS.dosage}
                step={0.25}
                value={draft.dosage}
                disabled={disabled}
                aria-invalid={Boolean(visible('dosage')) && !disabled}
                aria-describedby={describedBy('dosage', draft.missing.includes('dosage'))}
                onChange={(event) => onChange({ ...draft, dosage: event.target.value })}
              />
              <select
                aria-label="복용 단위"
                className="field-input w-28"
                value={draft.unit}
                disabled={disabled}
                onChange={(event) => onChange({ ...draft, unit: event.target.value })}
              >
                {[...new Set([...UNITS, draft.unit])].map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </div>
            {missingHint('dosage')}
            {visible('dosage') && !disabled && (
              <p id={`${id}-dosage-error`} className="mt-1 text-sm text-red-700">
                {errors.dosage}
              </p>
            )}
          </div>
          <div>
            <label htmlFor={`${id}-count`} className="field-label">
              하루 횟수
            </label>
            <input
              id={`${id}-count`}
              className="field-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMITS.dailyCount}
              value={draft.dailyCount}
              disabled={disabled}
              aria-invalid={Boolean(visible('dailyCount')) && !disabled}
              aria-describedby={describedBy('dailyCount', draft.missing.includes('dailyCount'))}
              onChange={(event) => onChange(withDailyCount(draft, event.target.value))}
            />
            {missingHint('dailyCount')}
            {visible('dailyCount') && !disabled && (
              <p id={`${id}-dailyCount-error`} className="mt-1 text-sm text-red-700">
                {errors.dailyCount}
              </p>
            )}
          </div>
          <div>
            <label htmlFor={`${id}-days`} className="field-label">
              복용 일수
            </label>
            <input
              id={`${id}-days`}
              className="field-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMITS.days}
              value={draft.days}
              disabled={disabled}
              aria-invalid={Boolean(visible('days')) && !disabled}
              aria-describedby={describedBy('days', draft.missing.includes('days'))}
              onChange={(event) => onChange({ ...draft, days: event.target.value })}
            />
            {missingHint('days')}
            {visible('days') && !disabled && (
              <p id={`${id}-days-error`} className="mt-1 text-sm text-red-700">
                {errors.days}
              </p>
            )}
          </div>
        </div>

        <div>
          <p className="field-label" id={`${id}-times-label`}>
            복용 시간
          </p>
          {draft.times.length === 0 ? (
            <p className="text-sm text-slate-500">
              하루 횟수를 입력하면 시간을 선택할 수 있습니다.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="자주 쓰는 시간">
                {TIME_PRESETS.map((preset) => {
                  const active = draft.times.includes(preset.time)
                  return (
                    <button
                      key={preset.time}
                      type="button"
                      aria-pressed={active}
                      disabled={disabled || (!active && !draft.times.includes(''))}
                      className={`btn min-h-10 border px-3 text-sm ${
                        active
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                      onClick={() => onChange({ ...togglePreset(draft, preset.time), autoTimes: false })}
                    >
                      {preset.label} {preset.time}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {draft.times.map((time, index) => (
                  <div key={index}>
                    <label htmlFor={`${id}-time-${index}`} className="sr-only">
                      {index + 1}번째 복용 시간
                    </label>
                    <input
                      id={`${id}-time-${index}`}
                      type="time"
                      className="field-input"
                      value={time}
                      disabled={disabled}
                      aria-invalid={Boolean(visible('times')) && !time && !disabled}
                      aria-describedby={visible('times') ? `${id}-times-error` : undefined}
                      onChange={(event) => {
                        const times = [...draft.times]
                        times[index] = event.target.value
                        onChange({ ...draft, times, autoTimes: false })
                      }}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
          {draft.autoTimes && draft.times.length > 0 && (
            <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
              <AlertTriangle size={12} aria-hidden="true" /> 원문에 체크된 시간대가 없어 기본 시간으로
              채웠어요
            </p>
          )}
          {visible('times') && !disabled && (
            <p id={`${id}-times-error`} className="mt-1 text-sm text-red-700">
              {errors.times}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-meal`} className="field-label">
              식전·식후
            </label>
            <select
              id={`${id}-meal`}
              className="field-input"
              value={draft.mealTiming ?? ''}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  ...draft,
                  mealTiming: (event.target.value || null) as DraftMedicine['mealTiming'],
                })
              }
            >
              <option value="">선택 안 함</option>
              <option value="식전">식전</option>
              <option value="식후">식후</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-guidance`} className="field-label">
              메모
            </label>
            <input
              id={`${id}-guidance`}
              className="field-input"
              value={draft.guidance}
              maxLength={80}
              disabled={disabled}
              onChange={(event) => onChange({ ...draft, guidance: event.target.value })}
            />
          </div>
        </div>
      </div>
    </fieldset>
  )
}
