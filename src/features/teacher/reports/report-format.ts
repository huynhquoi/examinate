// The report counts days in Vietnam, wherever the teacher opens it.
const TIME_ZONE = 'Asia/Ho_Chi_Minh'
const DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const DAY = new Intl.DateTimeFormat('vi-VN', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

const SESSION = new Intl.DateTimeFormat('vi-VN', {
  timeZone: TIME_ZONE, weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const NO_DATA = 'Chưa có dữ liệu'

// YYYY-MM-DD, comparable with the period bounds.
export const vnDayKey = (instant: string) => DAY_KEY.format(new Date(instant))
export const vnToday = () => DAY_KEY.format(new Date())
export const formatVnDay = (instant: string) => DAY.format(new Date(instant))
// "Thứ Năm 14/01, 19:00"
export function formatSessionTime(instant: string): string {
  const part = Object.fromEntries(SESSION.formatToParts(new Date(instant)).map((p) => [p.type, p.value]))
  return `${part.weekday} ${part.day}/${part.month}, ${part.hour}:${part.minute}`
}
export const formatShortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

export const orNoData = (value: number | string | null | undefined) => (value === null || value === undefined ? NO_DATA : String(value))

export function formatGain(gain: number | null): string {
  if (gain === null) return NO_DATA
  return gain > 0 ? `+${gain}` : gain < 0 ? `−${-gain}` : '0'
}

export function sectionScores(score: { listening: number | null; reading: number | null } | null): string | null {
  if (score === null || score.listening === null || score.reading === null) return null
  return `Nghe ${score.listening} · Đọc ${score.reading}`
}

// The browser suggests the page title as the PDF file name.
export function reportFileName(student: string, className: string, version: number | null): string {
  const clean = (text: string) => text.trim().replace(/[\\/:*?"<>|\s]+/g, '-')
  return `Bao-cao_${clean(student)}_${clean(className)}_${version === null ? 'nhap' : `v${version}`}`
}
