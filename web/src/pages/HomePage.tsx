import { ArrowRight, CalendarCheck, Info, PencilLine, ScanLine, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDemo } from '../lib/DemoContext'
import { dosesForDate } from '../lib/storage'
import { today } from '../lib/dates'

const SHORTCUTS = [
  {
    to: '/manual',
    icon: PencilLine,
    title: '직접 입력',
    description: '약 이름과 복용법을 입력해 일정을 만듭니다.',
  },
  {
    to: '/search',
    icon: Search,
    title: '의약품 검색',
    description: '제품명으로 검색하고 제조사와 출처를 확인합니다.',
  },
  {
    to: '/schedule',
    icon: CalendarCheck,
    title: '복용 일정',
    description: '날짜별 일정을 보고 복용 여부를 체크합니다.',
  },
]

export default function HomePage() {
  const { schedule } = useDemo()
  const doses = dosesForDate(schedule.medications, today())
  const done = doses.filter((dose) => schedule.checks[dose.key]).length

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-brand-800 p-6 text-white md:p-10">
        <p className="text-sm font-semibold text-brand-100">개인 재구현 · 로그인 없이 체험</p>
        <h1 className="mt-2 text-2xl leading-snug font-bold md:text-4xl">
          약봉투를 인식하고
          <br />
          복용 일정으로 관리하기
        </h1>
        <p className="mt-3 max-w-xl text-brand-100">
          예시 약봉투를 고르고, 인식 결과를 확인·수정한 뒤 일정에 등록해 복용을 체크해 보세요.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/scan" className="btn bg-white px-6 text-brand-700 hover:bg-brand-50">
            <ScanLine size={20} aria-hidden="true" />
            샘플로 시작
          </Link>
        </div>
      </section>

      {doses.length > 0 && (
        <Link
          to="/schedule"
          className="card flex items-center justify-between gap-4 p-5 hover:border-brand-300"
        >
          <div>
            <p className="text-sm text-slate-500">오늘의 복용</p>
            <p className="text-lg font-bold">
              {doses.length}회 중 {done}회 완료
            </p>
          </div>
          <ArrowRight className="text-slate-400" aria-hidden="true" />
        </Link>
      )}

      <section aria-labelledby="shortcut-title">
        <h2 id="shortcut-title" className="sr-only">
          다른 기능
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {SHORTCUTS.map(({ to, icon: Icon, title, description }) => (
            <li key={to}>
              <Link to={to} className="card flex h-full gap-4 p-5 hover:border-brand-300">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="mt-1 block text-sm text-slate-600">{description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <aside className="card flex gap-3 p-5 text-sm text-slate-600">
        <Info size={20} className="shrink-0 text-brand-600" aria-hidden="true" />
        <div className="space-y-1">
          <p>
            6개월간 진행한 팀 프로젝트 MediLens의 흐름을 운영 서비스·DB와 분리해 다시 구현한
            데모입니다. 실제 약봉투 예시는 개인정보를 가린 사진을 미리 분석한 결과이고, 그 밖의 샘플
            약봉투와 약품은 가상 데이터입니다.
          </p>
          <p>등록한 일정은 이 브라우저에만 저장되며 서버로 전송되지 않습니다.</p>
          <p>
            <a href="/projects/medilens" className="font-semibold text-brand-700 underline">
              포트폴리오에서 팀 프로젝트 소개 보기
            </a>
          </p>
        </div>
      </aside>
    </div>
  )
}
