/**
 * Parse + validate CSV bảng quy đổi raw → scaled. HÀM THUẦN.
 *
 * ─── VÌ SAO ĐÂY LÀ CHỖ ĐÁNG SIẾT NHẤT TRONG CẢ DỰ ÁN ────────────────────────
 *
 * Sai một ô trong bảng này làm SAI ĐIỂM của mọi học sinh có đúng số câu đó, và
 * lỗi im lặng hoàn toàn: không exception, không dòng log, điểm vẫn trong dải hợp
 * lệ. Đề nhập sai thì học sinh phát hiện lúc làm bài; bảng quy đổi sai thì không
 * ai phát hiện.
 *
 * `answer_check` (nhập đáp án hai lần) là biện pháp tương ứng ở phía đề. Bảng quy
 * đổi thì không nhập tay hai lần được — 202 dòng số — nên phải bắt bằng CẤU TRÚC
 * của bảng thật:
 *
 *   1. Đủ 101 dòng mỗi section, raw 0→100, không trùng
 *   2. Không giảm theo raw (bảng TOEIC luôn không-giảm)
 *   3. Neo hai đầu: raw 0 → 5, raw 100 → 495
 *   4. Bước nhảy không vô lý (> 25 điểm cho 1 câu là nghi thiếu dòng / lệch cột)
 *   5. KHÔNG được là bảng tuyến tính raw × 5 — đó chính là NEVER #9 dưới dạng dữ liệu
 *
 * Tách khỏi script để test được: bảng sai là loại lỗi phải bắt bằng test, không
 * bắt bằng đọc mắt.
 */

export type ScoreRow = { section: 'listening' | 'reading'; raw_correct: number; scaled: number }

export type ScoreCsvResult = {
  rows: ScoreRow[]
  /** Rỗng = ghi được. Có phần tử = KHÔNG ghi gì. */
  errors: string[]
}

const SECTIONS = ['listening', 'reading'] as const

/** Điểm sàn/trần của một section TOEIC. Bất biến của thang điểm, không phải cấu hình. */
const SCALED_MIN = 5
const SCALED_MAX = 495
/** Bước nhảy lớn hơn mức này gần như chắc chắn là thiếu dòng hoặc lệch cột. */
const MAX_PLAUSIBLE_STEP = 25

/**
 * Kiểm CẤU TRÚC của một bảng đã có sẵn dạng row. Không đụng tới CSV.
 *
 * Tách ra để trang sửa bảng trên web (`score-conversion` Edge Function) dùng ĐÚNG
 * bộ luật mà importer CSV dùng. Hai bộ luật song song thì bộ ít người chạy sẽ trôi,
 * và bảng sai là loại lỗi im lặng — không có ai để phát hiện giùm.
 */
export function validateScoreRows(rows: ScoreRow[]): string[] {
  const errors: string[] = []

  for (const section of SECTIONS) {
    const sub = rows
      .filter((r) => r.section === section)
      .sort((a, b) => a.raw_correct - b.raw_correct)

    if (sub.length !== 101) {
      errors.push(`${section}: cần đủ 101 dòng (raw 0→100), có ${sub.length}`)
    }

    const seen = new Set<number>()
    for (const r of sub) {
      if (seen.has(r.raw_correct)) errors.push(`${section}: raw_correct ${r.raw_correct} bị trùng`)
      seen.add(r.raw_correct)
    }
    for (let raw = 0; raw <= 100; raw++) {
      if (!seen.has(raw)) errors.push(`${section}: thiếu raw_correct = ${raw}`)
    }

    for (const r of sub) {
      if (!Number.isInteger(r.scaled) || r.scaled < SCALED_MIN || r.scaled > SCALED_MAX) {
        errors.push(
          `${section} raw ${r.raw_correct}: scaled phải là số nguyên ` +
            `${SCALED_MIN}-${SCALED_MAX}, nhận "${r.scaled}"`,
        )
      }
    }

    // Đơn điệu không-giảm + bước nhảy hợp lý.
    for (let i = 1; i < sub.length; i++) {
      const step = sub[i].scaled - sub[i - 1].scaled
      if (step < 0) {
        errors.push(
          `${section}: KHÔNG ĐƠN ĐIỆU — raw ${sub[i - 1].raw_correct}→${sub[i - 1].scaled} ` +
            `nhưng raw ${sub[i].raw_correct}→${sub[i].scaled} (giảm). Nghi đánh máy sai.`,
        )
      } else if (step > MAX_PLAUSIBLE_STEP) {
        errors.push(
          `${section}: BƯỚC NHẢY VÔ LÝ — raw ${sub[i - 1].raw_correct}→${sub[i - 1].scaled} ` +
            `rồi raw ${sub[i].raw_correct}→${sub[i].scaled} (+${step} điểm cho 1 câu). ` +
            'Nghi thiếu dòng hoặc lệch cột.',
        )
      }
    }

    // Neo hai đầu. Bảng lệch đều (mọi ô +5) vẫn đơn điệu và vẫn trong dải — chỉ
    // hai đầu mút bắt được nó.
    const at = (raw: number) => sub.find((r) => r.raw_correct === raw)?.scaled
    if (sub.length > 0) {
      if (at(0) !== undefined && at(0) !== SCALED_MIN) {
        errors.push(`${section}: raw 0 phải quy ra ${SCALED_MIN}, bảng ghi ${at(0)}`)
      }
      if (at(100) !== undefined && at(100) !== SCALED_MAX) {
        errors.push(`${section}: raw 100 phải quy ra ${SCALED_MAX}, bảng ghi ${at(100)}`)
      }
    }

    // NEVER #9 dưới dạng DỮ LIỆU: bảng tuyến tính `raw × 5` không phải bảng TOEIC.
    // Bắt ở đây vì đó đúng là thứ người ta điền khi không tìm được bảng thật, và một
    // bảng như vậy đi qua MỌI phép kiểm còn lại (đơn điệu, đủ dòng, bước nhảy 5).
    //
    // Chỉ xét khoảng GIỮA (raw 1–99): hai đầu bị neo về 5/495 nên `raw × 5` ở đó
    // không phân biệt được. Ngưỡng 90/99 thay vì 99/99 để bảng "tuyến tính có sửa
    // vài ô cho giống thật" cũng không lọt.
    const interior = sub.filter((r) => r.raw_correct >= 1 && r.raw_correct <= 99)
    const linearCount = interior.filter((r) => r.scaled === r.raw_correct * 5).length
    if (interior.length === 99 && linearCount >= 90) {
      errors.push(
        `${section}: ${linearCount}/99 dòng ở giữa đúng bằng raw × 5 — đây là bảng ` +
          'TUYẾN TÍNH, không phải bảng TOEIC (CLAUDE.md NEVER #9). Lấy bảng thật từ sách nguồn.',
      )
    }
  }

  return errors
}

export function parseScoreConversionCsv(text: string): ScoreCsvResult {
  const errors: string[] = []
  const rows: ScoreRow[] = []

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))

  const header = lines.shift()?.toLowerCase().replace(/\s/g, '')
  if (header !== 'section,raw_correct,scaled') {
    return {
      rows: [],
      errors: [`Header sai. Cần: section,raw_correct,scaled — nhận: ${header ?? '(file rỗng)'}`],
    }
  }

  lines.forEach((line, i) => {
    const lineNo = i + 2 // +1 cho header, +1 vì người đếm từ 1
    const [rawSection, rawCorrect, rawScaled] = line.split(',').map((s) => s.trim())

    const section = rawSection?.toLowerCase()
    if (section !== 'listening' && section !== 'reading') {
      errors.push(`dòng ${lineNo}: section phải là listening|reading, nhận "${rawSection}"`)
      return
    }
    const raw = Number(rawCorrect)
    const scaled = Number(rawScaled)
    if (!Number.isInteger(raw) || raw < 0 || raw > 100) {
      errors.push(`dòng ${lineNo}: raw_correct phải là số nguyên 0-100, nhận "${rawCorrect}"`)
      return
    }
    if (!Number.isInteger(scaled) || scaled < SCALED_MIN || scaled > SCALED_MAX) {
      errors.push(
        `dòng ${lineNo}: scaled phải là số nguyên ${SCALED_MIN}-${SCALED_MAX}, nhận "${rawScaled}"`,
      )
      return
    }
    rows.push({ section, raw_correct: raw, scaled })
  })

  errors.push(...validateScoreRows(rows))

  return { rows, errors }
}
