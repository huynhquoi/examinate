const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

// "Thứ Ba 05/01, 19:00–21:00"; date and time are already Vietnam time.
export function sessionWhen({ date, time, duration_minutes }: { date: string; time: string; duration_minutes: number }): string {
  const start = new Date(`${date}T${time}:00Z`)
  const end = new Date(start.getTime() + duration_minutes * 60_000).toISOString().slice(11, 16)
  const [, month, day] = date.split('-')
  return `${WEEKDAYS[start.getUTCDay()]} ${day}/${month}, ${time}–${end}`
}
