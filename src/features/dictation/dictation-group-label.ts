export const PART_TITLE: Record<number, string> = {
  1: 'Mô tả tranh',
  2: 'Hỏi – đáp',
  3: 'Đoạn hội thoại',
  4: 'Bài nói',
}

export function formatAudioDuration(seconds: number | null): string {
  if (seconds === null) return '—'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function dictationItemLabel(part: number, seq: number): string {
  if (part === 3) return `Hội thoại ${seq}`
  if (part === 4) return `Bài nói ${seq}`
  return `Câu ${seq}`
}
