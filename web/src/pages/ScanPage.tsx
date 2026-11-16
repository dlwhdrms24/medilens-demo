import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, PencilLine, ScanLine, Sparkles } from 'lucide-react'
import SampleBadge from '../components/SampleBadge'
import { PHOTO_SAMPLES, SAMPLES, VIRTUAL_SAMPLES, type SampleEnvelope } from '../data/samples'
import { useDemo } from '../lib/DemoContext'

const SAMPLE_DELAY_MS = 700

export default function ScanPage() {
  const navigate = useNavigate()
  const { setScan } = useDemo()
  const [pendingSample, setPendingSample] = useState<string | null>(null)

  useEffect(() => {
    if (!pendingSample) return
    const sample = SAMPLES.find((item) => item.id === pendingSample)!
    const timer = window.setTimeout(() => {
      setScan({
        result: structuredClone(sample.result),
        title: sample.title,
        imageUrl: `${import.meta.env.BASE_URL}${sample.image}`,
        imageAlt: sample.imageAlt,
      })
      navigate('/review')
    }, SAMPLE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [pendingSample, navigate, setScan])

  const renderList = (samples: SampleEnvelope[]) => (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {samples.map((sample) => (
        <li key={sample.id}>
          <SampleCard
            sample={sample}
            loading={pendingSample === sample.id}
            disabled={pendingSample !== null}
            onSelect={() => setPendingSample(sample.id)}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">약봉투 스캔</h1>
        <p className="mt-1 text-slate-600">
          예시 약봉투를 고르면 인식 결과를 확인하고 일정으로 등록하는 과정을 체험할 수 있습니다.
          사진 업로드 없이 준비된 예시만 사용합니다.
        </p>
      </header>

      {PHOTO_SAMPLES.length > 0 && (
        <section aria-labelledby="photo-sample-title" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="photo-sample-title" className="text-lg font-bold">
              실제 약봉투 예시
            </h2>
            <span className="badge bg-sky-100 text-sky-800">
              <Sparkles size={12} aria-hidden="true" />
              AI 분석 결과 · 사전 실행
            </span>
          </div>
          <p className="text-sm text-slate-600">
            개인정보를 가린 실제 약봉투 사진을 데모 서버와 별도로 미리 분석해 둔 결과입니다. 인식이
            틀린 부분은 다음 화면에서 직접 고칠 수 있습니다.
          </p>
          {renderList(PHOTO_SAMPLES)}
        </section>
      )}

      <section aria-labelledby="sample-title" className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 id="sample-title" className="text-lg font-bold">
            {PHOTO_SAMPLES.length > 0 ? '가상 샘플 (예외 상황)' : '샘플 약봉투'}
          </h2>
          <SampleBadge label="가상 문서" />
        </div>
        {renderList(VIRTUAL_SAMPLES)}
      </section>

      <p role="status" aria-live="polite" className="text-sm text-slate-600">
        {pendingSample ? '약봉투 인식 결과를 불러오는 중입니다…' : ''}
      </p>

      <section className="card p-5 text-sm text-slate-600">
        <h2 className="font-bold text-slate-800">약봉투 없이 시작</h2>
        <p className="mt-1">약 이름과 복용법을 직접 입력해 일정을 만들 수도 있습니다.</p>
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={() => navigate('/manual')}
        >
          <PencilLine size={18} aria-hidden="true" />
          직접 입력
        </button>
      </section>
    </div>
  )
}

function SampleCard({
  sample,
  loading,
  disabled,
  onSelect,
}: {
  sample: SampleEnvelope
  loading: boolean
  disabled: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-busy={loading}
      className="card group flex w-full flex-col overflow-hidden text-left hover:border-brand-300 disabled:cursor-wait disabled:opacity-70"
    >
      <span className="relative block aspect-[4/3] overflow-hidden bg-slate-100">
        <img
          src={`${import.meta.env.BASE_URL}${sample.image}`}
          alt=""
          className="h-full w-full object-cover object-top transition group-hover:scale-[1.02]"
        />
        {loading && (
          <span className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="animate-spin text-brand-600" size={32} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="block p-4">
        <span className="block font-bold">{sample.title}</span>
        <span className="mt-1 block text-sm text-slate-600">{sample.description}</span>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
          <ScanLine size={16} aria-hidden="true" /> 이 예시로 시작
        </span>
      </span>
    </button>
  )
}
