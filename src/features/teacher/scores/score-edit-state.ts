import { useCallback, useMemo, useState } from 'react'
import { type ScoreRow, validateScoreRows } from '@/lib/validate-score-conversion'

export type Draft = Map<string, number>

const keyOf = (section: string, raw: number) => `${section}:${raw}`

export function useScoreEditState(saved: ScoreRow[] | undefined) {
  const [draft, setDraft] = useState<Draft>(new Map())

  const savedMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of saved ?? []) m.set(keyOf(r.section, r.raw_correct), r.scaled)
    return m
  }, [saved])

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
        // Typing the saved value back is not a change; drop it so Save does not stay enabled.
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
