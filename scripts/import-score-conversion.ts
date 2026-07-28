/**
 * Nạp bảng quy đổi raw → scaled từ CSV.
 *
 * CLAUDE.md NEVER #9: TOEIC phi tuyến, KHÔNG tính bằng số_câu_đúng × 5.
 * Mỗi form đề có bảng riêng, không suy ra bằng công thức — phải lấy từ sách nguồn.
 *
 * Chạy: npx tsx scripts/import-score-conversion.ts <duong-dan.csv>
 * Định dạng: xem templates/score-conversion-template.csv
 *
 * VÌ SAO CÓ KIỂM ĐƠN ĐIỆU: sai một ô trong bảng quy đổi làm sai điểm của MỌI
 * học sinh có đúng số câu đó — và lỗi này im lặng, không ai phát hiện. Bảng
 * TOEIC luôn không-giảm theo raw. Một ô bị đánh máy lệch gần như chắc chắn phá
 * tính đơn điệu, nên đây là phép kiểm bắt được nó.
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'

type Row = { section: 'listening' | 'reading'; raw_correct: number; scaled: number }

const csvPath = process.argv[2]
if (!csvPath) {
  console.error('Thiếu đường dẫn CSV.\n  npx tsx scripts/import-score-conversion.ts <file.csv>')
  process.exit(1)
}

// ── Parse ───────────────────────────────────────────────────────────────────
const lines = readFileSync(csvPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))

const header = lines.shift()?.toLowerCase().replace(/\s/g, '')
if (header !== 'section,raw_correct,scaled') {
  console.error(`Header sai. Cần: section,raw_correct,scaled\nNhận được: ${header}`)
  process.exit(1)
}

const errors: string[] = []
const rows: Row[] = []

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
  if (!Number.isInteger(scaled) || scaled < 5 || scaled > 495) {
    errors.push(`dòng ${lineNo}: scaled phải là số nguyên 5-495, nhận "${rawScaled}"`)
    return
  }
  rows.push({ section, raw_correct: raw, scaled })
})

// ── Kiểm tính đầy đủ và đơn điệu ────────────────────────────────────────────
for (const section of ['listening', 'reading'] as const) {
  const sub = rows.filter((r) => r.section === section).sort((a, b) => a.raw_correct - b.raw_correct)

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

  // Đơn điệu không-giảm — phép kiểm bắt lỗi đánh máy.
  for (let i = 1; i < sub.length; i++) {
    if (sub[i].scaled < sub[i - 1].scaled) {
      errors.push(
        `${section}: KHÔNG ĐƠN ĐIỆU — raw ${sub[i - 1].raw_correct}→${sub[i - 1].scaled} ` +
          `nhưng raw ${sub[i].raw_correct}→${sub[i].scaled} (giảm). Nghi đánh máy sai.`,
      )
    }
  }
}

if (errors.length) {
  console.error(`\n✗ ${errors.length} lỗi — KHÔNG ghi gì vào DB:\n`)
  errors.slice(0, 30).forEach((e) => console.error(`  ${e}`))
  if (errors.length > 30) console.error(`  ... và ${errors.length - 30} lỗi nữa`)
  process.exit(1)
}

// ── Ghi ─────────────────────────────────────────────────────────────────────
const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { error } = await admin.from('score_conversion').upsert(rows, {
  onConflict: 'section,raw_correct',
})
if (error) {
  console.error(`✗ Ghi DB thất bại: ${error.message}`)
  process.exit(1)
}

for (const section of ['listening', 'reading'] as const) {
  const sub = rows.filter((r) => r.section === section)
  const min = sub.find((r) => r.raw_correct === 0)?.scaled
  const max = sub.find((r) => r.raw_correct === 100)?.scaled
  console.log(`  ${section.padEnd(10)} 101 dòng · raw 0→${min} · raw 100→${max}`)
}
console.log(`\n✓ Nạp ${rows.length} dòng vào score_conversion`)
