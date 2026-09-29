/**
 * Parse + validate query của `setup`/`do` (`/practice/:examId/setup?parts=..` và
 * `/practice/:examId/do?parts=..&timer=..`) — NGUỒN DUY NHẤT cho luật này, dùng
 * chung bởi cả hai route con (phase 01, Requirements "Validate query").
 *
 * `TIMER_PRESET_SECONDS` cũng là nguồn DUY NHẤT cho các mốc giờ tự nộp — `PartPicker`
 * build nhãn hiển thị từ đây (DRY, phase-01 Related Code Files) thay vì tự khai một
 * mảng `{label, seconds}` độc lập như bản cũ.
 *
 * `parts=null` (không có trong query) nghĩa là full test. Có mặt thì PHẢI: mọi phần tử
 * là số nguyên 1-7, không trùng, là tập con của `examParts` (đề thật có part đó) — sau
 * đó chuẩn hoá sắp tăng. `timer` chỉ hợp lệ khi có mặt VÀ nằm trong `TIMER_PRESET_SECONDS`
 * VÀ lựa chọn `parts` có ít nhất một part Đọc (full test / chỉ-Nghe không có gì để tự
 * nộp sớm hơn — cùng lý do `PartPicker` bản cũ chỉ hiện ô giờ cho part Đọc).
 */
// Import TƯƠNG ĐỐI (không alias `@/`): `scripts/verify-practice-step-params.ts` chạy bằng `tsx`,
// không hiểu alias của Vite — cùng lý do `timer-math.ts`/`resolve-breadcrumbs.ts`.
import { READING_PARTS } from '../../lib/toeic-constants'

const READING = new Set<number>(READING_PARTS)

/** Giây — 15/30/45/60 phút. "Không giới hạn" là `timer` vắng mặt, không nằm trong mảng này. */
export const TIMER_PRESET_SECONDS = [900, 1800, 2700, 3600] as const

export type PracticeStepParams = {
  /** `null` = full test (không có `parts` trong query). */
  parts: number[] | null
  /** Giây, `null` = không đặt giờ tự nộp. */
  timer: number | null
}

export type ParsePracticeStepParamsResult = { ok: true; value: PracticeStepParams } | { ok: false }

function parseParts(raw: string | null, examParts: number[]): number[] | null | 'invalid' {
  if (raw === null) return null

  const seen = new Set<number>()
  for (const token of raw.split(',')) {
    const n = Number(token)
    if (!Number.isInteger(n) || n < 1 || n > 7) return 'invalid'
    if (seen.has(n)) return 'invalid'
    seen.add(n)
  }

  const parts = [...seen].sort((a, b) => a - b)
  if (!parts.every((p) => examParts.includes(p))) return 'invalid'
  return parts
}

function parseTimer(raw: string | null): number | null | 'invalid' {
  if (raw === null) return null
  const n = Number(raw)
  // Ép về `readonly number[]` — tuple literal `TIMER_PRESET_SECONDS` không nhận `number`
  // thường làm tham số `includes` (TS hẹp kiểu phần tử về đúng 4 giá trị literal).
  if (!(TIMER_PRESET_SECONDS as readonly number[]).includes(n)) return 'invalid'
  return n
}

export function parsePracticeStepParams(
  search: URLSearchParams,
  examParts: number[],
): ParsePracticeStepParamsResult {
  const parts = parseParts(search.get('parts'), examParts)
  if (parts === 'invalid') return { ok: false }

  const timer = parseTimer(search.get('timer'))
  if (timer === 'invalid') return { ok: false }

  // `do` không `parts` (full test) mà có `timer`, hoặc lựa chọn chỉ-Nghe mà có
  // `timer` → sai (Requirements) — full test/chỉ-Nghe không có gì để tự nộp sớm hơn.
  if (timer !== null && (parts === null || !parts.some((p) => READING.has(p)))) {
    return { ok: false }
  }

  return { ok: true, value: { parts, timer } }
}

/**
 * Query string cho `do`, dùng bởi `setup` ("Bắt đầu") và `result` ("Luyện lại", luôn
 * gọi với `timerSeconds: null` — đúng hành vi `startDirect` cũ, không nhớ lại giờ đã
 * chọn trước đó). `parts: null` (full test) → chuỗi rỗng, `do` không có query nào.
 */
export function buildPracticeDoSearch(parts: number[] | null, timerSeconds: number | null): string {
  if (parts === null) return ''
  const params = new URLSearchParams()
  params.set('parts', parts.join(','))
  if (timerSeconds !== null) params.set('timer', String(timerSeconds))
  return `?${params.toString()}`
}
