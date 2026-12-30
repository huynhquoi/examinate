export type EntryScore = { total: number | null; listening: number | null; reading: number | null }

export type EntryScoreForm = { total: string; listening: string; reading: string }

const asText = (value: number | null) => (value === null ? '' : String(value))

// With both skills stored, the total starts empty: it is their sum, not something typed.
export function entryScoreForm({ total, listening, reading }: EntryScore): EntryScoreForm {
  return { total: listening === null ? asText(total) : '', listening: asText(listening), reading: asText(reading) }
}

const inRange = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max && value % 5 === 0

// The total follows Listening + Reading as soon as both are filled in.
export function shownTotal({ total, listening, reading }: EntryScoreForm): string {
  if (listening === '' || reading === '') return total
  return String(Number(listening) + Number(reading))
}

export function parseEntryScore(form: EntryScoreForm): { score: EntryScore } | { error: string } {
  const { listening, reading } = form
  if ((listening === '') !== (reading === '')) return { error: 'Nhập cả Nghe và Đọc, hoặc để trống cả hai.' }
  const total = shownTotal(form)
  if (total === '') return { error: 'Nhập tổng điểm, hoặc nhập Nghe và Đọc.' }
  const hasParts = listening !== ''
  if (hasParts && !(inRange(Number(listening), 5, 495) && inRange(Number(reading), 5, 495)))
    return { error: 'Nghe và Đọc phải từ 5 đến 495 và chia hết cho 5.' }
  if (!inRange(Number(total), 10, 990)) return { error: 'Tổng điểm phải từ 10 đến 990 và chia hết cho 5.' }
  return {
    score: {
      total: Number(total),
      listening: hasParts ? Number(listening) : null,
      reading: hasParts ? Number(reading) : null,
    },
  }
}
