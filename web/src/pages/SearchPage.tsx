import { useRef, useState, type FormEvent } from 'react'
import { AlertCircle, ChevronDown, Loader2, Search, SearchX } from 'lucide-react'
import SampleBadge from '../components/SampleBadge'
import { SAMPLE_QUERIES, searchSampleMedicines } from '../data/sampleMedicines'
import { ApiError, errorMessage, features, searchMedicines } from '../lib/api'
import type { MedicineGroup, MedicineItem, MedicineSearchResult } from '../lib/types'

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string; message: string }
  | { status: 'done'; result: MedicineSearchResult }

const OVERVIEW_FIELDS: Array<[keyof NonNullable<MedicineItem['overview']>, string]> = [
  ['efficacy', '효능'],
  ['use_method', '사용법'],
  ['warning', '주의사항'],
  ['interaction', '상호작용'],
  ['side_effect', '부작용'],
  ['storage', '보관법'],
]

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const [sampleMode, setSampleMode] = useState(!features.liveSearch)
  const controller = useRef<AbortController | null>(null)

  const run = async (raw: string, useSample = sampleMode) => {
    const text = raw.trim()
    if (!text) return
    controller.current?.abort()
    if (useSample) {
      setState({ status: 'done', result: searchSampleMedicines(text) })
      return
    }
    const abort = new AbortController()
    controller.current = abort
    setState({ status: 'loading', query: text })
    try {
      const result = await searchMedicines(text, abort.signal)
      if (!abort.signal.aborted) setState({ status: 'done', result })
    } catch (error) {
      if (abort.signal.aborted) return
      const code = error instanceof ApiError ? error.code : 'unknown'
      const message =
        code === 'feature_disabled'
          ? '이 환경에서는 실시간 검색이 꺼져 있습니다.'
          : errorMessage(code)
      setState({ status: 'error', query: text, message })
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    run(query)
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">의약품 검색</h1>
          {sampleMode && <SampleBadge label="샘플 목록 검색" />}
        </div>
        <p className="mt-1 text-slate-600">
          {sampleMode
            ? '실시간 조회 대신 데모용 가상 약품 목록에서 검색합니다.'
            : '식품의약품안전처 공공데이터에서 제품명으로 검색합니다.'}
        </p>
      </header>

      <form role="search" onSubmit={submit} className="flex gap-2">
        <label htmlFor="medicine-query" className="sr-only">
          약 이름
        </label>
        <input
          id="medicine-query"
          className="field-input"
          placeholder="약 이름을 입력하세요"
          value={query}
          maxLength={40}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={!query.trim()}>
          <Search size={18} aria-hidden="true" /> 검색
        </button>
      </form>

      {sampleMode && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">예시:</span>
          {SAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              className="btn btn-secondary min-h-9 px-3 text-sm"
              onClick={() => {
                setQuery(example)
                run(example)
              }}
            >
              {example}
            </button>
          ))}
        </div>
      )}

      <div role="status" aria-live="polite">
        {state.status === 'loading' && (
          <p className="flex items-center gap-2 text-slate-600">
            <Loader2 className="animate-spin" size={18} aria-hidden="true" /> ‘{state.query}’ 조회
            중…
          </p>
        )}
        {state.status === 'error' && (
          <div className="rounded-xl bg-red-50 p-4 text-red-800">
            <p className="flex items-center gap-2 font-semibold">
              <AlertCircle size={18} aria-hidden="true" /> 조회 실패: {state.message}
            </p>
            <p className="mt-1 text-sm">검색 결과가 없는 것이 아니라 조회 자체가 실패했습니다.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => run(state.query, false)}
              >
                다시 시도
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSampleMode(true)
                  run(state.query, true)
                }}
              >
                샘플 목록으로 검색
              </button>
            </div>
          </div>
        )}
      </div>

      {state.status === 'done' && <SearchResults result={state.result} />}
    </div>
  )
}

function SearchResults({ result }: { result: MedicineSearchResult }) {
  const empty = result.otc.items.length === 0 && result.permits.items.length === 0
  const anyError = result.otc.status === 'error' || result.permits.status === 'error'
  if (empty && !anyError) {
    return (
      <section className="card p-8 text-center">
        <SearchX className="mx-auto text-slate-300" size={40} aria-hidden="true" />
        <h2 className="mt-3 font-bold">‘{result.query}’ 검색 결과가 없습니다</h2>
        <p className="mt-1 text-sm text-slate-600">
          조회는 정상적으로 완료되었습니다. 띄어쓰기를 빼거나 제품명 일부로 검색해 보세요.
        </p>
      </section>
    )
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ResultGroup
        title="일반의약품 개요"
        subtitle="e약은요 · 공식 설명 제공"
        group={result.otc}
        sample={result.sample}
      />
      <ResultGroup
        title="허가 품목 (처방약 포함)"
        subtitle="의약품 제품 허가정보 · 품목기준코드로 구분"
        group={result.permits}
        sample={result.sample}
      />
    </div>
  )
}

function ResultGroup({
  title,
  subtitle,
  group,
  sample,
}: {
  title: string
  subtitle: string
  group: MedicineGroup
  sample: boolean
}) {
  if (group.status === 'disabled') return null
  return (
    <section className="space-y-3" aria-label={title}>
      <div>
        <h2 className="flex items-center gap-2 font-bold">
          {title} {sample && <SampleBadge label="샘플" />}
        </h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {group.status === 'error' ? (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          이 데이터 조회에 실패했습니다.
        </p>
      ) : group.items.length === 0 ? (
        <p className="card p-4 text-sm text-slate-600">검색 결과 없음</p>
      ) : (
        <ul className="space-y-2">
          {group.items.map((item) => (
            <li key={`${item.item_seq}-${item.item_name}`}>
              <MedicineRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function MedicineRow({ item }: { item: MedicineItem }) {
  const [open, setOpen] = useState(false)
  const panelId = `medicine-${item.item_seq}-${item.source}`.replace(/\W+/g, '-')
  return (
    <div className="card overflow-hidden">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-slate-50"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="min-w-0">
          <span className="block font-bold">{item.item_name}</span>
          <span className="mt-0.5 block text-sm text-slate-600">
            {item.entp_name ?? '제조사 정보 없음'}
            {item.etc_otc ? ` · ${item.etc_otc}` : ''}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            출처: {item.source} · 품목기준코드 {item.item_seq}
          </span>
        </span>
        <ChevronDown
          size={18}
          className={`mt-1 shrink-0 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={panelId} className="border-t border-slate-100 p-4 text-sm">
          {item.overview ? (
            <dl className="space-y-3">
              {OVERVIEW_FIELDS.filter(([key]) => item.overview?.[key]).map(([key, label]) => (
                <div key={key}>
                  <dt className="font-semibold text-slate-700">{label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-slate-600">
                    {item.overview?.[key]}
                  </dd>
                </div>
              ))}
              <p className="text-xs text-slate-500">
                설명 출처: {item.overview_source ?? item.source}
              </p>
            </dl>
          ) : (
            <p className="text-slate-600">
              공식 설명 정보 없음 — 연결된 e약은요 개요가 없는 품목입니다.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
