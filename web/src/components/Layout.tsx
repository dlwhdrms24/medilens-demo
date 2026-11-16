import { CalendarCheck, House, ScanLine, Search } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

const NAV = [
  { to: '/', label: '홈', icon: House, end: true },
  { to: '/scan', label: '스캔', icon: ScanLine, end: false },
  { to: '/search', label: '검색', icon: Search, end: false },
  { to: '/schedule', label: '일정', icon: CalendarCheck, end: false },
]

export default function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2"
      >
        본문 바로가기
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <NavLink to="/" className="flex items-center gap-2 font-bold text-slate-900">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-7 w-7" />
            MediLens <span className="badge bg-amber-100 text-amber-800">체험 데모</span>
          </NavLink>
          <nav aria-label="주요 메뉴" className="hidden md:block">
            <ul className="flex gap-1">
              {NAV.map(({ to, label, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `btn btn-ghost min-h-10 px-3 ${isActive ? 'bg-brand-50 text-brand-700' : ''}`
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:pb-12">
        <Outlet />
      </main>

      <footer className="hidden border-t border-slate-200 bg-white py-5 text-center text-sm text-slate-500 md:block">
        팀 프로젝트 MediLens의 핵심 흐름을 개인적으로 재구현한 데모입니다. 의료적 판단에 사용하지
        마세요.
      </footer>

      <nav
        aria-label="하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${
                    isActive ? 'text-brand-600' : 'text-slate-500'
                  }`
                }
              >
                <Icon size={22} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
