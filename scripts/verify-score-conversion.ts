import { parseScoreConversionCsv } from '../src/lib/validate-score-conversion.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const scaledFor = (raw: number): number => {
  if (raw === 0) return 5
  if (raw === 100) return 495
  return Math.min(490, Math.max(6, Math.round(10 + raw * 4.7 + Math.sin(raw / 8) * 3)))
}

type Row = { section: 'listening' | 'reading'; raw: number; scaled: number }

const baseRows = (): Row[] =>
  (['listening', 'reading'] as const).flatMap((section) =>
    Array.from({ length: 101 }, (_, raw) => ({ section, raw, scaled: scaledFor(raw) })),
  )

const toCsv = (rows: Row[], header = 'section,raw_correct,scaled'): string =>
  [header, ...rows.map((r) => `${r.section},${r.raw},${r.scaled}`)].join('\n')

const run = (rows: Row[], header?: string) => parseScoreConversionCsv(toCsv(rows, header))

console.log('\n══ baseline ══')
{
  const r = run(baseRows())
  want(r.errors.length === 0, 'bảng hợp lệ → 0 lỗi', r.errors.slice(0, 2).join(' | '))
  want(r.rows.length === 202, 'đọc đủ 202 dòng', String(r.rows.length))
  want(
    baseRows().some((x) => x.raw > 0 && x.raw < 100 && x.scaled !== x.raw * 5),
    'ĐỐI CHỨNG: baseline phi tuyến',
  )
}

type Case = { name: string; expect: RegExp; make: () => ReturnType<typeof parseScoreConversionCsv> }

const CASES: Case[] = [
  {
    name: 'header sai',
    expect: /Header sai/,
    make: () => run(baseRows(), 'section,raw,scaled'),
  },
  {
    name: 'thiếu một dòng raw',
    expect: /thiếu raw_correct = 57/,
    make: () => run(baseRows().filter((r) => !(r.section === 'reading' && r.raw === 57))),
  },
  {
    name: 'raw trùng',
    expect: /bị trùng/,
    make: () => {
      const rows = baseRows()
      const i = rows.findIndex((r) => r.section === 'listening' && r.raw === 40)
      rows[i] = { ...rows[i], raw: 41 }
      return run(rows)
    },
  },
  {
    name: 'KHÔNG đơn điệu (một ô tụt xuống)',
    expect: /KHÔNG ĐƠN ĐIỆU/,
    make: () => {
      const rows = baseRows()
      const i = rows.findIndex((r) => r.section === 'reading' && r.raw === 60)
      rows[i] = { ...rows[i], scaled: 100 }
      return run(rows)
    },
  },
  {
    name: 'bước nhảy vô lý (nghi thiếu dòng)',
    expect: /BƯỚC NHẢY VÔ LÝ/,
    make: () => {
      const rows = baseRows()
      return run(
        rows.map((r) =>
          r.section === 'listening' && r.raw >= 50 && r.raw < 100
            ? { ...r, scaled: Math.min(490, r.scaled + 60) }
            : r,
        ),
      )
    },
  },
  {
    name: 'raw 0 không quy ra 5',
    expect: /raw 0 phải quy ra 5/,
    make: () => {
      const rows = baseRows()
      const i = rows.findIndex((r) => r.section === 'listening' && r.raw === 0)
      rows[i] = { ...rows[i], scaled: 6 }
      return run(rows)
    },
  },
  {
    name: 'raw 100 không quy ra 495',
    expect: /raw 100 phải quy ra 495/,
    make: () => {
      const rows = baseRows()
      const i = rows.findIndex((r) => r.section === 'reading' && r.raw === 100)
      rows[i] = { ...rows[i], scaled: 490 }
      return run(rows)
    },
  },
  {
    name: 'NEVER #9: bảng tuyến tính raw × 5 (hai đầu đã kẹp cho hợp lệ)',
    expect: /TUYẾN TÍNH/,
    make: () =>
      run(
        baseRows().map((r) => ({
          ...r,
          scaled: r.raw === 0 ? 5 : r.raw === 100 ? 495 : r.raw * 5,
        })),
      ),
  },
  {
    name: 'ĐỐI CHỨNG: bảng gần-tuyến-tính nhưng lệch 15 ô → KHÔNG bị chặn',
    expect: /^$/,
    make: () =>
      run(
        baseRows().map((r) => ({
          ...r,
          scaled:
            r.raw === 0 ? 5 : r.raw === 100 ? 495 : r.raw * 5 - (r.raw % 7 === 0 ? 3 : 0),
        })),
      ),
  },
  {
    name: 'scaled ngoài dải 5-495',
    expect: /scaled phải là số nguyên/,
    make: () => {
      const rows = baseRows()
      const i = rows.findIndex((r) => r.section === 'reading' && r.raw === 30)
      rows[i] = { ...rows[i], scaled: 900 }
      return run(rows)
    },
  },
  {
    name: 'section lạ',
    expect: /section phải là listening\|reading/,
    make: () => {
      const rows = baseRows() as Array<{ section: string; raw: number; scaled: number }>
      rows[5] = { ...rows[5], section: 'speaking' }
      return parseScoreConversionCsv(toCsv(rows as Row[]))
    },
  },
  {
    name: 'thiếu hẳn một section',
    expect: /cần đủ 101 dòng/,
    make: () => run(baseRows().filter((r) => r.section === 'reading')),
  },
]

console.log('\n══ từng lỗi một ══')
for (const c of CASES) {
  const { errors } = c.make()
  const joined = errors.join(' | ')
  want(c.expect.test(joined), c.name, c.expect.test(joined) ? '' : `nhận: ${joined.slice(0, 120) || '(0 lỗi)'}`)
}

console.log('\n══ thông báo lỗi dùng được ══')
{
  const rows = baseRows() as Array<{ section: string; raw: number; scaled: number }>
  rows[3] = { ...rows[3], section: 'x' }
  const { errors } = parseScoreConversionCsv(toCsv(rows as Row[]))
  want(errors.some((e) => /dòng 5:/.test(e)), 'lỗi cú pháp kèm số dòng CSV', errors[0] ?? '')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('validator bảng quy đổi điểm đúng'))
