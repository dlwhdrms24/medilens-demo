import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="card mx-auto max-w-md p-8 text-center">
      <h1 className="text-xl font-bold">페이지를 찾을 수 없습니다</h1>
      <p className="mt-2 text-slate-600">주소를 확인하거나 데모 홈으로 이동하세요.</p>
      <Link to="/" className="btn btn-primary mt-6">
        데모 홈으로
      </Link>
    </section>
  )
}
