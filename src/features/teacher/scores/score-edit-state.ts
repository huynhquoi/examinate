/**
 * Trạng thái đang sửa của bảng quy đổi: 202 ô, biết ô nào đã đổi, kiểm tại chỗ.
 *
 * Kiểm bằng ĐÚNG `validateScoreRows` mà Edge Function và importer CSV dùng — không
 * viết lại luật ở client. Server vẫn kiểm lại (client là thứ sửa được), nhưng GV thấy
 * lỗi ngay lúc gõ chứ không phải sau khi bấm Lưu.
 */
import { useCallback, useMemo, useState } from 'react'
import { type ScoreRow, validateScoreRows } from '@/lib/validate-score-conversion'

export type Draft = Map<string, number>

const keyOf = (section: string, raw: number) => `${section}:${raw}`

export function useScoreEditState(saved: ScoreRow[] | undefined) {
  const [draft, setDraft] = useState<Draft>(new Map())

  /** Bảng gốc dạng tra nhanh. */
  const savedMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of saved ?? []) m.set(keyOf(r.section, r.raw_correct), r.scaled)
    return m
  }, [saved])

  /** Bảng SAU khi áp các ô đang sửa — thứ sẽ được gửi đi. */
  const rows = useMemo<ScoreRow[]>(() => {
    return (saved ?? []).map((r) => ({
      ...r,
      scaled: draft.get(keyOf(r.section, r.raw_correct)) ?? r.scaled,
    }))
  }, [saved, draft])

  const issues = useMemo(() => (rows.length === 0 ? [] : validateScoreRows(rows)), [rows])

  const setCell = useCallback(
    (section: string, raw: number, value: number | null) => {
      setDraft((prev) => {
        const next = new Map(prev)
        const k = keyOf(section, raw)
        // Gõ về đúng giá trị cũ thì KHÔNG còn là thay đổi — bỏ khỏi draft, bằng không
        // nút Lưu cứ sáng mãi dù bảng không khác gì.
        if (value === null || value === savedMap.get(k)) next.delete(k)
        else next.set(k, value)
        return next
      })
    },
    [savedMap],
  )

  const valueAt = useCallback(
    (section: string, raw: number): number | undefined =>
      draft.get(keyOf(section, raw)) ?? savedMap.get(keyOf(section, raw)),
    [draft, savedMap],
  )

  const isDirty = useCallback(
    (section: string, raw: number) => draft.has(keyOf(section, raw)),
    [draft],
  )

  return {
    rows,
    issues,
    setCell,
    valueAt,
    isDirty,
    dirtyCount: draft.size,
    reset: useCallback(() => setDraft(new Map()), []),
  }
}
