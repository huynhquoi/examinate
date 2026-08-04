/**
 * File mốc cắt (cue sheet) — dạng TSV người sửa được bằng tay. HÀM THUẦN.
 *
 * ─── VÌ SAO VẪN CÓ BƯỚC NGƯỜI XEM LẠI ─────────────────────────────────────
 *
 * Mốc do `propose-cues.ts` suy ra từ cấu trúc đề, không phải đoán — nhưng nó dựa vào
 * một điều kiện: dò được đúng 100 khoảng nghỉ. Điều kiện đó phụ thuộc băng cụ thể.
 *
 * Cắt lệch một chỗ ở Part 3 làm mọi câu sau đó lệch theo (§6: "đoán sai thì lệch dồn
 * tới cuối bài"), âm thầm, cho tới khi học sinh thi thật. Cái giá của một lần nghe thử
 * là vài phút; cái giá của một mốc sai là cả buổi thi.
 *
 * ─── KHOẢNG NGHỈ NẰM TRONG FILE ────────────────────────────────────────────
 *
 * §6: cắt kèm cả đoạn im lặng, đúng như băng gốc. Nên mốc cắt là chỗ NGAY TRƯỚC khi
 * đoạn kế tiếp bắt đầu nói — tức CUỐI khoảng lặng, không phải đầu. Khoảng nghỉ trả
 * lời của câu N ở lại trong file của câu N.
 */
import { PART_SPEC, type PartNumber } from '../toeic-constants.ts'

export class CueSheetError extends Error {}

/**
 * Một khoảng lặng trong băng. Khai Ở ĐÂY vì có HAI bên dò ra nó: CLI dùng
 * `ffmpeg silencedetect`, browser dò trực tiếp trên mẫu PCM đã giải mã. Cùng kiểu
 * dữ liệu thì cùng một `proposeCues` xử lý được cả hai.
 */
export type Silence = { start: number; end: number; duration: number }

/**
 * Group Listening — chỉ những trường thuật toán mốc cần.
 *
 * Khai theo CẤU TRÚC thay vì import `GroupRow` từ `scripts/`: `tsconfig.app.json`
 * chỉ `include: ["src"]` nên browser không import được từ đó. `GroupRow` tương thích
 * cấu trúc nên CLI truyền thẳng vào được. Cùng cách `WorkbookLike` đã làm (bài học 57).
 */
export type ListeningGroup = {
  excelRow: number
  part: number | null
  order: number | null
  audioFile: string | null
}

export type CueRow = {
  /** Tên file đích — lấy ĐÚNG từ cột `audio_file` trong Excel. */
  file: string
  part: number
  order: number
  startSeconds: number
  endSeconds: number
}

export const CUE_HEADER = ['file', 'part', 'order', 'bat_dau', 'ket_thuc'] as const

/** Part nào cần audio, theo thứ tự phát. */
export const LISTENING_PARTS: PartNumber[] = [1, 2, 3, 4]

/**
 * Số group Listening kỳ vọng: 6 + 25 + 13 + 10 = 54 (§6). Lấy từ `PART_SPEC` chứ
 * không viết số 54 — bảng hằng số là nguồn duy nhất.
 */
export const EXPECTED_SEGMENTS = LISTENING_PARTS.reduce(
  (n, p) => n + (PART_SPEC[p].groups ?? 0),
  0,
)

/** `95.4` → `1:35.4`. Người đọc mốc thời gian bằng phút:giây, không bằng giây thô. */
export function formatTimecode(seconds: number): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

/** Nhận `1:35.4`, `95.4`, hoặc `1:02:03.5`. */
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
