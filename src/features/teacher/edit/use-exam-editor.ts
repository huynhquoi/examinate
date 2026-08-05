/**
 * Trạng thái trang sửa đề: tải đề, giữ bản nháp theo NHÓM, lưu từng nhóm.
 *
 * ─── NHÁP THEO NHÓM, KHÔNG THEO CẢ ĐỀ ──────────────────────────────────────
 *
 * `drafts` chỉ có entry cho nhóm ĐÃ CHẠM. Giữ cả 54 nhóm trong state thì mỗi lần gõ
 * một ký tự là dựng lại một object 200 câu, và "nhóm nào bẩn" phải so từng cái một.
 *
 * Lưu xong một nhóm thì entry của nó biến mất khỏi `drafts` và bản mới ghi đè vào
 * cache — nhóm đó trở lại sạch mà không phải tải lại cả đề.
 *
 * ─── TanStack Query ĐƯỢC PHÉP Ở ĐÂY ────────────────────────────────────────
 *
 * Trang này nằm trong subtree `/teacher` (CLAUDE.md §7). Rào cấu trúc chỉ cấm trang
 * THI dùng Query, vì ở đó nguồn sự thật là localStorage. Ở đây nguồn sự thật là
 * server — đúng thứ Query sinh ra để quản lý.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchExamForEdit, regradeExam, saveGroup } from './edit-api'
import { isGroupDirty } from './group-dirty-state'
import type { EditableGroup, ExamEditPayload, SaveGroupResult } from './edit-types'

const keyOf = (examId: string) => ['exam-edit', examId] as const

export function useExamEditor(examId: string) {
  const qc = useQueryClient()
  const [drafts, setDrafts] = useState<Map<string, EditableGroup>>(new Map())

  const query = useQuery({
    queryKey: keyOf(examId),
    queryFn: () => fetchExamForEdit(examId),
    // Đề không đổi sau lưng GV — chỉ chính GV này sửa được nó. Refetch mỗi lần focus
    // tab là ném mất bản nháp chưa lưu.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })

  const payload = query.data

  /** Bản đang hiển thị của một nhóm: nháp nếu đã chạm, bản gốc nếu chưa. */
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

  /** Bỏ mọi thay đổi chưa lưu của một nhóm. */
  const resetGroup = useCallback((groupId: string) => {
    setDrafts((prev) => {
      if (!prev.has(groupId)) return prev
      const next = new Map(prev)
      next.delete(groupId)
      return next
    })
  }, [])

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

  /**
   * ─── `sent` PHẢI ĐI THEO KẾT QUẢ, KHÔNG ĐƯỢC ĐỌC LẠI `drafts` ─────────────
   *
   * Bản đầu để `onSuccess` gọi `drafts.get(groupId)`. GV gõ tiếp trong lúc request
   * đang bay thì `drafts` đã là bản MỚI, và `onSuccess` ghi bản mới đó vào cache như
   * là "bản gốc đã lưu" rồi xoá nháp → nhóm hiện SẠCH, nút Lưu tắt, lưới báo "không
   * có thay đổi chưa lưu" — trong khi phần gõ thêm CHƯA TỪNG lên server. F5 là mất,
   * không một dấu hiệu nào.
   *
   * Đã dựng lại được bằng browser thật (hoãn request lưu 3s rồi gõ tiếp).
   *
   * Nên: `mutationFn` trả về ĐÚNG object nó đã gửi, và `onSuccess` chỉ xoá nháp khi
   * nháp VẪN LÀ object đó. So bằng tham chiếu là đủ và đúng — mọi lần sửa đều dựng
   * object mới (`{...group}`), nên tham chiếu khác ⟺ GV đã chạm vào sau khi bấm Lưu.
   */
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
      // Bản GỐC mới = đúng bản đã gửi. Không invalidate cả query: refetch sẽ ném mất
      // bản nháp của những nhóm khác GV đang sửa dở.
      qc.setQueryData<ExamEditPayload>(keyOf(examId), (old) =>
        old ? { ...old, groups: old.groups.map((g) => (g.id === groupId ? sent : g)) } : old,
      )
      setDrafts((prev) => {
        // Nháp đã đổi trong lúc chờ → GIỮ LẠI. Nhóm vẫn "chưa lưu", GV bấm Lưu lần nữa.
        if (prev.get(groupId) !== sent) return prev
        const next = new Map(prev)
        next.delete(groupId)
        return next
      })
    },
  })

  const regrade = useMutation({ mutationFn: () => regradeExam(examId) })

  /**
   * Cảnh báo khi rời trang còn nhóm chưa lưu.
   *
   * CHỈ `preventDefault` — không `sendBeacon`. Đây là trang GV có mạng, mất một nhóm
   * chưa lưu là phiền chứ không phải mất bài thi 2 tiếng.
   */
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
    dirtyGroupIds,
    save,
    regrade,
    /** Đề đang mở thì toàn trang chỉ đọc — server cũng từ chối ghi (409). */
    readOnly: payload?.exam.is_published === true,
  }
}
