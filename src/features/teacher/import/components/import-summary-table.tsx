/**
 * Số liệu đọc được từ file, ĐỐI CHIẾU với hằng số TOEIC (§3).
 *
 * Đây là thứ GV cần thấy trước khi bấm nhập: không phải "đã đọc 200 dòng" mà là "Part 3
 * có 13 group, cần 13 — khớp". Validator cũng kiểm, nhưng một bảng khớp/lệch nói cho GV
 * biết SAI Ở ĐÂU nhanh hơn một danh sách lỗi.
 */
import { PART_NUMBERS, PART_SPEC } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { ImportSummary } from '../import-types'

/** Số group kỳ vọng. Part 7 thay đổi theo đề nên không đối chiếu được. */
const expectedGroups = (part: number): number | null =>
  PART_SPEC[part as keyof typeof PART_SPEC].groups ?? null

/** Số file audio kỳ vọng = số group, vì một file mỗi group Listening (§6). */
const expectedAudio = (part: number): number | null =>
  PART_SPEC[part as keyof typeof PART_SPEC].needsAudio ? expectedGroups(part) : 0

function Cell({ actual, expected }: { actual: number; expected: number | null }) {
  const ok = expected === null || actual === expected
  return (
    <td className={cn('p-2 text-right tabular-nums', !ok && 'text-destructive font-semibold')}>
      {actual}
      {expected !== null && expected !== actual && (
        <span className="text-muted-foreground ml-1 text-xs font-normal">/{expected}</span>
      )}
    </td>
  )
}

export function ImportSummaryTable({ summary }: { summary: ImportSummary }) {
  const byPart = new Map(summary.parts.map((p) => [p.part, p]))

  return (
    <div className="border-border overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="p-2 text-left font-medium">Part</th>
            <th className="p-2 text-right font-medium">Câu</th>
            <th className="p-2 text-right font-medium">Group</th>
            <th className="p-2 text-right font-medium">File audio</th>
          </tr>
        </thead>
        <tbody>
          {PART_NUMBERS.map((part) => {
            const row = byPart.get(part) ?? { groups: 0, questions: 0, audioFiles: 0 }
            const spec = PART_SPEC[part]
            return (
              <tr key={part} className="border-border border-t">
                <td className="p-2">
                  Part {part}
                  <span className="text-muted-foreground ml-1.5 text-xs">
                    câu {spec.from}–{spec.to}
                  </span>
                </td>
                <Cell actual={row.questions} expected={spec.count} />
                <Cell actual={row.groups} expected={expectedGroups(part)} />
                <Cell actual={row.audioFiles} expected={expectedAudio(part)} />
              </tr>
            )
          })}
          <tr className="border-border bg-muted/30 border-t font-semibold">
            <td className="p-2">Tổng</td>
            <Cell actual={summary.totalQuestions} expected={200} />
            <Cell actual={summary.totalGroups} expected={null} />
            <Cell
              actual={summary.parts.reduce((s, p) => s + p.audioFiles, 0)}
              expected={54}
            />
          </tr>
        </tbody>
      </table>
    </div>
  )
}
