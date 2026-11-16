import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import HomePage from './pages/HomePage'
import ScanPage from './pages/ScanPage'
import ReviewPage from './pages/ReviewPage'
import SearchPage from './pages/SearchPage'
import SchedulePage from './pages/SchedulePage'
import NotFoundPage from './pages/NotFoundPage'

const TITLES: Record<string, string> = {
  '/': '홈',
  '/scan': '약봉투 스캔',
  '/review': '인식 결과 확인',
  '/manual': '직접 입력',
  '/search': '의약품 검색',
  '/schedule': '복용 일정',
}

export default function App() {
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = `${TITLES[pathname] ?? '페이지 없음'} | MediLens 체험 데모`
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="scan" element={<ScanPage />} />
        <Route path="review" element={<ReviewPage mode="scan" />} />
        <Route path="manual" element={<ReviewPage mode="manual" />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
