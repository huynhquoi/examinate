import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { DataTable, type DataColumn } from '../table/data-table'
import { ACCURACY_LEVELS, accuracyLevel, MIN_LEVEL_ANSWERS } from './accuracy-level'
import { PartCellSheet, type OpenedCell } from './part-cell-sheet'
import { PART_OPTIONS, toPercent } from './stats-schema'
import { usePartMatrix, type ClassScope, type PartMatrixCell } from './use-class-analytics'

type StudentRow = { studentId: string; fullName: string; parts: Map<number, PartMatrixCell> }

const CELL_CLASS =
  'focus-visible:ring-ring/50 min-h-8 w-14 rounded-md border text-sm font-medium tabular-nums outline-none focus-visible:ring-2 enabled:hover:brightness-95 pointer-coarse:min-h-11'
const FEW_CLASS = 'border-border text-muted-foreground border-dashed'

function toRows(cells: PartMatrixCell[]): StudentRow[] {
  const rows = new Map<string, StudentRow>()
  for (const cell of cells) {
    const row = rows.get(cell.student_id) ?? { studentId: cell.student_id, fullName: cell.full_name, parts: new Map() }
    if (cell.part !== null) row.parts.set(cell.part, cell)
    rows.set(cell.student_id, row)
  }
  return [...rows.values()]
}

export function PartMatrix({ scope }: { scope: ClassScope }) {
  const matrix = usePartMatrix(scope)
  const rows = useMemo(() => matrix.data && toRows(matrix.data), [matrix.data])
  const [opened, setOpened] = useState<OpenedCell | null>(null)
  const stale = matrix.isPlaceholderData

  const columns: DataColumn<StudentRow>[] = [
    {
      key: 'student',
      header: 'Học viên',
      className: 'bg-card sticky left-0 z-10 max-w-36 min-w-32 whitespace-normal font-medium sm:max-w-none',
      render: (r) => r.fullName,
    },
    ...PART_OPTIONS.map(Number).map((part) => ({
      key: `part-${part}`,
      header: `Part ${part}`,
      className: 'text-center',
      render: (r: StudentRow) => (
        <MatrixCell
          cell={r.parts.get(part)}
          disabled={stale}
          onOpen={() => setOpened({ studentId: r.studentId, fullName: r.fullName, part })}
        />
      ),
    })),
  ]

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Học viên theo Part</h2>
      <p className="text-muted-foreground text-sm">
        Phần trăm đúng, chỉ tính câu đã trả lời. Trang chi tiết học viên tính cả câu bỏ trống nên số có thể khác. Bấm một
        ô để xem các câu sai.
      </p>
      <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {Object.values(ACCURACY_LEVELS).map((level) => (
          <li key={level.label} className="flex items-center gap-1.5">
            <span aria-hidden className={cn('size-3.5 rounded-sm border', level.className)} />
            {level.label} ({level.range})
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-3.5 rounded-sm border', FEW_CLASS)} />
          Dưới {MIN_LEVEL_ANSWERS} câu, chưa xếp mức
        </li>
      </ul>
      <DataTable
        caption="Phần trăm đúng của từng học viên theo Part"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.studentId}
        loading={matrix.isPending}
        stale={stale}
        error={matrix.error}
        emptyText="Lớp chưa có học viên nào."
      />
      {opened !== null && <PartCellSheet scope={scope} cell={opened} onClose={() => setOpened(null)} />}
    </section>
  )
}

function MatrixCell(props: { cell: PartMatrixCell | undefined; disabled: boolean; onOpen: () => void }) {
  const { cell, disabled, onOpen } = props
  if (cell === undefined || cell.answered === 0) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden>—</span>
        <span className="sr-only">Chưa có câu trả lời</span>
      </span>
    )
  }
  const percent = toPercent(cell.correct, cell.answered)
  const level = ACCURACY_LEVELS[accuracyLevel(percent)]
  const few = cell.answered < MIN_LEVEL_ANSWERS
  const count = `đúng ${cell.correct} trong ${cell.answered} câu đã trả lời`
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      title={few ? `Mới trả lời ít câu: ${count}` : `${level.label}: ${count}`}
      aria-label={`${cell.full_name}, Part ${cell.part}: ${percent}%, ${count}`}
      className={cn(CELL_CLASS, few ? FEW_CLASS : level.className)}
    >
      {percent}%
    </button>
  )
}
