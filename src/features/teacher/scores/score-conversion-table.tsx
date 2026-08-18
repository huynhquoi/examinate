/**
 * 101 dòng × 2 cột điểm. Mỗi dòng là "đúng N câu → bao nhiêu điểm".
 *
 * Xếp Listening và Reading cạnh nhau theo cùng một số câu đúng, vì đó là cách GV đối
 * chiếu với sách: dò một con số ở cột trái rồi đọc ngang.
 */
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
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
    <div className="border-border max-h-[70vh] overflow-y-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="bg-muted/50 sticky top-0 z-10">Số câu đúng</TableHead>
            {SECTIONS.map((s) => (
              <TableHead key={s.key} className="bg-muted/50 sticky top-0 z-10">
                {s.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 101 }, (_, raw) => (
            <TableRow key={raw}>
              <TableCell className="text-muted-foreground tabular-nums">{raw}</TableCell>
              {SECTIONS.map((s) => {
                const value = edit.valueAt(s.key, raw)
                const dirty = edit.isDirty(s.key, raw)
                return (
                  <TableCell key={s.key}>
                    <Input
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
                      className={cn(
                        'w-24 tabular-nums',
                        dirty && 'border-primary bg-primary/10 font-semibold',
                      )}
                    />
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
