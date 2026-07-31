/**
 * Chọn học sinh để sinh link, kèm CẢNH BÁO em nào đã có lượt cho đề này.
 *
 * ─── VÌ SAO PHẢI CẢNH BÁO ───────────────────────────────────────────────────
 *
 * Mặc định mỗi (HS, đề) một lượt. DB KHÔNG có UNIQUE cho việc đó — cố ý, để GV sinh
 * lại được khi gặp sự cố (§4). Cái giá: bấm sinh hai lần là em đó có hai lượt, hai
 * điểm khác nhau, và không có gì nói cho GV biết cái nào là thật.
 *
 * Nên chỗ này phải nói rõ TRƯỚC khi bấm, và bỏ tick sẵn những em đã có lượt.
 */
import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { Student } from '../use-students'

type Props = {
  students: Student[]
  /** `student_id` của những em ĐÃ có lượt cho đề này. */
  alreadyHave: Set<string>
  selected: Set<string>
  onChange: (next: Set<string>) => void
}

export function StudentPicker({ students, alreadyHave, selected, onChange }: Props) {
  const [showAll, setShowAll] = useState(false)

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  /** "Chọn tất cả" CỐ Ý bỏ qua em đã có lượt — đó là mặc định an toàn. */
  const selectAllFresh = () => {
    onChange(new Set(students.filter((s) => !alreadyHave.has(s.id)).map((s) => s.id)))
  }

  const fresh = students.filter((s) => !alreadyHave.has(s.id))
  const dupSelected = [...selected].filter((id) => alreadyHave.has(id))

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Chọn học sinh ({selected.size})</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAllFresh}
            className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-xs font-medium"
          >
            Chọn {fresh.length} em chưa có lượt
          </button>
          <button
            type="button"
            onClick={() => onChange(new Set())}
            className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-xs font-medium"
          >
            Bỏ chọn
          </button>
        </div>
      </div>

      <div className="border-border max-h-64 overflow-y-auto rounded-lg border">
        {students.map((s) => {
          const dup = alreadyHave.has(s.id)
          if (dup && !showAll && !selected.has(s.id)) return null
          return (
            <label
              key={s.id}
              className={cn(
                'border-border flex cursor-pointer items-center gap-2 border-b p-2 text-sm last:border-b-0',
                'hover:bg-accent/50',
              )}
            >
              <input
                type="checkbox"
                checked={selected.has(s.id)}
                onChange={() => toggle(s.id)}
                className="size-4"
              />
              <span className="flex-1">{s.full_name}</span>
              {s.student_code && (
                <span className="text-muted-foreground text-xs">{s.student_code}</span>
              )}
              {dup && (
                <span className="bg-destructive/10 text-destructive rounded px-1.5 py-0.5 text-xs font-medium">
                  đã có lượt
                </span>
              )}
            </label>
          )
        })}
      </div>

      {alreadyHave.size > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="text-muted-foreground hover:text-foreground text-xs underline"
        >
          {showAll
            ? 'Ẩn em đã có lượt'
            : `Hiện ${alreadyHave.size} em đã có lượt (để sinh lại)`}
        </button>
      )}

      {dupSelected.length > 0 && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-xs">
          <strong>{dupSelected.length} em đã có lượt cho đề này.</strong> Sinh thêm sẽ tạo lượt
          thứ hai — em đó sẽ có hai điểm khác nhau và không biết cái nào tính. Chỉ làm khi cần
          cho em ấy thi lại; nếu vậy nên xoá lượt cũ ở bảng dưới trước.
        </p>
      )}
    </section>
  )
}
