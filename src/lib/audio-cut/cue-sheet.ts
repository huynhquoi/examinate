import { PART_SPEC, type PartNumber } from '../toeic-constants.ts'

export class CueSheetError extends Error {}

export type Silence = { start: number; end: number; duration: number }

export type ListeningGroup = {
  excelRow: number
  part: number | null
  order: number | null
  audioFile: string | null
}

export type CueRow = {
  file: string
  part: number
  order: number
  startSeconds: number
  endSeconds: number
}

export const CUE_HEADER = ['file', 'part', 'order', 'bat_dau', 'ket_thuc'] as const

export const LISTENING_PARTS: PartNumber[] = [1, 2, 3, 4]

export const EXPECTED_SEGMENTS = LISTENING_PARTS.reduce(
  (n, p) => n + (PART_SPEC[p].groups ?? 0),
  0,
)

export function formatTimecode(seconds: number): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

export function parseTimecode(text: string): number {
  const parts = text.trim().split(':')
  if (parts.length > 3 || parts.some((p) => p === '' || !/^[\d.]+$/.test(p))) {
    throw new CueSheetError(`Mốc thời gian không đọc được: "${text}" (dùng 1:35.4 hoặc 95.4)`)
  }
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0)
}

export function serializeCueSheet(rows: CueRow[]): string {
  const lines = [
    '# Mốc cắt audio Listening. Sửa cột bat_dau / ket_thuc rồi chạy lệnh cắt.',
    '# Mốc = chỗ NGAY TRƯỚC khi đoạn kế tiếp bắt đầu nói — khoảng nghỉ trả lời',
    '# phải NẰM TRONG file của câu trước đó (CLAUDE.md §6).',
    '# Dòng bắt đầu bằng # bị bỏ qua. Định dạng thời gian: 1:35.4 hoặc 95.4',
    CUE_HEADER.join('\t'),
  ]
  for (const r of rows) {
    lines.push(
      [r.file, r.part, r.order, formatTimecode(r.startSeconds), formatTimecode(r.endSeconds)].join('\t'),
    )
  }
  return `${lines.join('\n')}\n`
}

export function parseCueSheet(text: string): CueRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))

  const header = lines.shift()
  if (header?.split('\t').map((h) => h.trim()).join(',') !== CUE_HEADER.join(',')) {
    throw new CueSheetError(`Header sai. Cần: ${CUE_HEADER.join(' / ')} — nhận: ${header ?? '(rỗng)'}`)
  }

  return lines.map((line, i) => {
    const cells = line.split('\t').map((c) => c.trim())
    if (cells.length < 5) {
      throw new CueSheetError(`Dòng ${i + 2}: cần 5 cột, nhận ${cells.length}`)
    }
    return {
      file: cells[0],
      part: Number(cells[1]),
      order: Number(cells[2]),
      startSeconds: parseTimecode(cells[3]),
      endSeconds: parseTimecode(cells[4]),
    }
  })
}
