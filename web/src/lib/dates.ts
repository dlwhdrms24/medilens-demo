const pad = (value: number) => String(value).padStart(2, '0')

export const toIsoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const today = () => toIsoDate(new Date())

export const parseIsoDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const addDays = (value: string, amount: number) => {
  const date = parseIsoDate(value)
  date.setDate(date.getDate() + amount)
  return toIsoDate(date)
}

export const isIsoDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && toIsoDate(parseIsoDate(value)) === value

export const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const weekdayLabel = (value: string) => WEEKDAYS[parseIsoDate(value).getDay()]

export const formatDateLabel = (value: string) => {
  const date = parseIsoDate(value)
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`
}

export const formatTimeLabel = (value: string) => {
  const [hour, minute] = value.split(':').map(Number)
  const period = hour < 12 ? '오전' : '오후'
  const displayHour = hour % 12 === 0 ? 12 : hour % 12
  return `${period} ${displayHour}:${pad(minute)}`
}
