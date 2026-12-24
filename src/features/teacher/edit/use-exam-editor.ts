import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchExamForEdit, saveGroup } from './edit-api'
import { isGroupDirty } from './group-dirty-state'
import type { EditableGroup, ExamEditPayload, SaveGroupResult } from './edit-types'

const keyOf = (examId: string) => ['exam-edit', examId] as const

export function useExamEditor(examId: string) {
  const qc = useQueryClient()
  const [drafts, setDrafts] = useState<Map<string, EditableGroup>>(new Map())

  const query = useQuery({
    queryKey: keyOf(examId),
    queryFn: () => fetchExamForEdit(examId),
    // Never refetch: a refetch on focus would discard the teacher's unsaved drafts.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })

  const payload = query.data

  const groupView = useCallback(
    (groupId: string): EditableGroup | undefined =>
      drafts.get(groupId) ?? payload?.groups.find((g) => g.id === groupId),
    [drafts, payload],
  )

  const setGroupDraft = useCallback(
    (groupId: string, update: (current: EditableGroup) => EditableGroup) => {
      setDrafts((prev) => {
        const current = prev.get(groupId) ?? payload?.groups.find((g) => g.id === groupId)
        if (!current) return prev
        const next = new Map(prev)
        next.set(groupId, update(current))
        return next
      })
    },
    [payload],
  )

  const resetGroup = useCallback((groupId: string) => {
    setDrafts((prev) => {
      if (!prev.has(groupId)) return prev
      const next = new Map(prev)
      next.delete(groupId)
      return next
    })
  }, [])

  const discardAllDrafts = useCallback(() => setDrafts(new Map()), [])

  const dirtyGroupIds = useMemo(() => {
    if (!payload) return []
    const originals = new Map(payload.groups.map((g) => [g.id, g]))
    return [...drafts.entries()]
      .filter(([id, draft]) => {
        const original = originals.get(id)
        return original !== undefined && isGroupDirty(original, draft)
      })
      .map(([id]) => id)
  }, [drafts, payload])

  const save = useMutation({
    mutationFn: async (
      groupId: string,
    ): Promise<SaveGroupResult & { groupId: string; sent: EditableGroup }> => {
      const sent = drafts.get(groupId)
      if (!sent) throw new Error('Nhóm này không có thay đổi nào để lưu.')
      const result = await saveGroup(examId, sent)
      return { ...result, groupId, sent }
    },
    onSuccess: ({ groupId, sent }) => {
      // Write the sent copy into the cache instead of refetching, which would drop other groups' drafts.
      qc.setQueryData<ExamEditPayload>(keyOf(examId), (old) =>
        old ? { ...old, groups: old.groups.map((g) => (g.id === groupId ? sent : g)) } : old,
      )
      setDrafts((prev) => {
        // Keep the draft if the teacher kept typing while saving; clearing it would lose those edits.
        if (prev.get(groupId) !== sent) return prev
        const next = new Map(prev)
        next.delete(groupId)
        return next
      })
    },
  })

  useEffect(() => {
    if (dirtyGroupIds.length === 0) return
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirtyGroupIds.length])

  return {
    payload,
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    groupView,
    setGroupDraft,
    resetGroup,
    discardAllDrafts,
    dirtyGroupIds,
    save,
  }
}
