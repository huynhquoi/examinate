export type ScoreRow = { section: 'listening' | 'reading'; raw_correct: number; scaled: number }

export type ScoreCsvResult = {
  rows: ScoreRow[]
  errors: string[]
}

const SECTIONS = ['listening', 'reading'] as const

const SCALED_MIN = 5
const SCALED_MAX = 495
const MAX_PLAUSIBLE_STEP = 25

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

    const at = (raw: number) => sub.find((r) => r.raw_correct === raw)?.scaled
    if (sub.length > 0) {
      if (at(0) !== undefined && at(0) !== SCALED_MIN) {
        errors.push(`${section}: raw 0 phải quy ra ${SCALED_MIN}, bảng ghi ${at(0)}`)
      }
      if (at(100) !== undefined && at(100) !== SCALED_MAX) {
        errors.push(`${section}: raw 100 phải quy ra ${SCALED_MAX}, bảng ghi ${at(100)}`)
      }
    }

    const interior = sub.filter((r) => r.raw_correct >= 1 && r.raw_correct <= 99)
    // Reject a near-linear table: TOEIC scaling is non-linear, never raw x 5.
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
    const lineNo = i + 2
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
