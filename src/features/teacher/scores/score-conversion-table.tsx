/**
 * 101 dòng × 2 cột điểm. Mỗi dòng là "đúng N câu → bao nhiêu điểm".
 *
 * Xếp Listening và Reading cạnh nhau theo cùng một số câu đúng, vì đó là cách GV đối
 * chiếu với sách: dò một con số ở cột trái rồi đọc ngang.
 */
import type { useScoreEditState } from './score-edit-state'

type Props = {
  edit: ReturnType<typeof useScoreEditState>
  disabled: boolean
}

const SECTIONS = [
  { key: 'listening', label: 'Listening' },
  { key: 'reading', label: 'Reading' },
] as const

export function ScoreConversionTable({ edit, disabled }: Props) {
  return (
    <div className="border-border overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 sticky top-0">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Số câu đúng</th>
            {SECTIONS.map((s) => (
              <th key={s.key} className="px-3 py-2 text-left font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 101 }, (_, raw) => (
            <tr key={raw} className="border-border/60 border-t">
              <td className="text-muted-foreground px-3 py-1 tabular-nums">{raw}</td>
              {SECTIONS.map((s) => {
                const value = edit.valueAt(s.key, raw)
                const dirty = edit.isDirty(s.key, raw)
                return (
                  <td key={s.key} className="px-3 py-1">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={495}
                      disabled={disabled}
                      value={value ?? ''}
                      onChange={(e) => {
                        const n = e.target.value === '' ? null : Number(e.target.value)
                        edit.setCell(s.key, raw, n === null || Number.isNaN(n) ? null : n)
                      }}
                      aria-label={`${s.label} đúng ${raw} câu`}
                      className={
                        'w-24 rounded-md border px-2 py-1 tabular-nums disabled:opacity-50 ' +
                        (dirty
                          ? 'border-primary bg-primary/10 font-semibold'
                          : 'border-border bg-transparent')
                      }
                    />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
