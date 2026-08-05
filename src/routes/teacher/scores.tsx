/**
 * Bảng quy đổi điểm — xem và sửa.
 *
 * ─── SỬA BẢNG LÀ CHẤM LẠI ──────────────────────────────────────────────────
 *
 * Lưu xong, server chạy `remap_scaled_scores()` ngay: mọi attempt đã chấm được ánh
 * xạ lại raw → scaled theo bảng mới. Không đếm lại câu đúng, không clamp lại — bài
 * làm không đổi, chỉ phép quy đổi đổi.
 *
 * Nếu không chấm lại thì bảng và bảng điểm nói hai điều khác nhau, và vài tuần sau
 * không ai biết bên nào đúng.
 */
import { useState } from 'react'
import { ScoreConversionTable } from '@/features/teacher/scores/score-conversion-table'
import { useScoreEditState } from '@/features/teacher/scores/score-edit-state'
import {
  useSaveScoreConversion,
  useScoreConversion,
} from '@/features/teacher/scores/use-score-conversion'

export function TeacherScores() {
  const query = useScoreConversion()
  const save = useSaveScoreConversion()
  const edit = useScoreEditState(query.data?.rows)
  const [done, setDone] = useState<{ regraded: number } | null>(null)

  const empty = query.data && query.data.rows.length === 0
  const blocked = edit.issues.length > 0
  const canSave = edit.dirtyCount > 0 && !blocked && !save.isPending

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Bảng quy đổi điểm</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">
          Đúng bao nhiêu câu thì được bấy nhiêu điểm — tra thẳng bảng này, không có công thức
          nào. Sửa xong bấm Lưu, những bài đã chấm sẽ được quy đổi lại theo bảng mới.
        </p>
      </div>

      {query.isPending && <p className="text-muted-foreground text-sm">Đang tải bảng…</p>}

      {query.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          Không đọc được bảng: {(query.error as Error).message}
        </p>
      )}

      {empty && (
        <p className="bg-muted rounded-lg p-3 text-sm">
          Bảng đang rỗng. Nạp lần đầu bằng <code>npm run seed:scores</code> rồi tải lại trang —
          trang này để SỬA bảng, không để dựng bảng từ số không.
        </p>
      )}

      {query.data && query.data.rows.length > 0 && (
        <>
          <div className="border-border bg-card sticky top-14 z-10 flex flex-wrap items-center gap-3 rounded-xl border p-3">
            <button
              type="button"
              disabled={!canSave}
              onClick={() => {
                setDone(null)
                save.mutate(edit.rows, {
                  onSuccess: (r) => {
                    setDone({ regraded: r.regraded })
                    edit.reset()
                  },
                })
              }}
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {save.isPending ? 'Đang lưu và chấm lại…' : 'Lưu'}
            </button>

            {edit.dirtyCount > 0 && (
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  setDone(null)
                  edit.reset()
                }}
                className="border-border hover:bg-accent rounded-lg border px-3 py-2 text-sm"
              >
                Hoàn tác
              </button>
            )}

            <span className="text-muted-foreground text-xs">
              {edit.dirtyCount > 0 ? `${edit.dirtyCount} ô đã sửa` : 'Chưa sửa ô nào'}
            </span>

            {done && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Đã lưu · chấm lại {done.regraded} bài đã nộp
              </span>
            )}

            {save.isError && (
              <span className="text-destructive text-xs">
                {(save.error as Error).message}
              </span>
            )}
          </div>

          {blocked && (
            <div className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-sm">
              <p className="font-medium">Chưa lưu được — {edit.issues.length} lỗi:</p>
              <ul className="list-inside list-disc space-y-0.5 text-xs">
                {edit.issues.slice(0, 10).map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          )}

          <ScoreConversionTable edit={edit} disabled={save.isPending} />
        </>
      )}
    </div>
  )
}
