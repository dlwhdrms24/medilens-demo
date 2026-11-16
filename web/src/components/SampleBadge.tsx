import { FlaskConical } from 'lucide-react'

export default function SampleBadge({ label = '샘플 데이터' }: { label?: string }) {
  return (
    <span className="badge bg-amber-100 text-amber-800">
      <FlaskConical size={12} aria-hidden="true" />
      {label}
    </span>
  )
}
