/**
 * `/teacher/exams/:examId/edit` — xem lại toàn bộ đề và sửa tại chỗ.
 *
 * Bố cục hai cột giống trang xem lại của học sinh: lưới câu bên trái (dính khi cuộn),
 * nội dung bên phải. Lọc theo part để không phải cuộn qua 200 câu.
 *
 * Trang này HIỆN `correct_answer` trên màn hình. Hợp lệ vì NEVER #1 nói về học sinh
 * đang luyện tập; đây là GV chủ đề. Nó nằm trong `RequireAuth` + subtree `/teacher`
 * lazy, nên chunk này không đi vào bundle của trang luyện tập (`verify:student-bundle`).
 *
 * Sửa được MỌI LÚC — không còn khoá theo trạng thái đề (đã gỡ cùng đường thi).
 *
 * KHÔNG `console.log` payload ở đây — đó là in đáp án ra DevTools.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { EditNavigator, type EditStatus } from '@/features/teacher/edit/components/edit-navigator'
import { GroupEditCard } from '@/features/teacher/edit/components/group-edit-card'
import { ExamTagEditor } from '@/features/teacher/components/exam-tag-editor'
import { ExamVisibilityToggle } from '@/features/teacher/components/exam-visibility-toggle'
import { useExamEditor } from '@/features/teacher/edit/use-exam-editor'
import { PageHeader } from '@/components/page-header'

export function TeacherEditExam() {
  const { examId = '' } = useParams()
  const editor = useExamEditor(examId)
  const { payload, groupView, setGroupDraft, resetGroup, dirtyGroupIds, save } = editor
  useBreadcrumbLabel(payload?.exam.title)

  const [part, setPart] = useState<number | null>(null)
  const [savedGroupIds, setSavedGroupIds] = useState<Set<string>>(new Set())

  const parts = useMemo(
    () => [...new Set(payload?.groups.map((g) => g.part) ?? [])].sort((a, b) => a - b),
    [payload],
  )
  const activePart = part ?? parts[0] ?? null

  // ── Nhảy tới một câu ──────────────────────────────────────────────────────
  //
  // Cần một bước chờ vì lọc theo part: câu ở part khác KHÔNG có trong DOM, nên phải
  // đổi part trước rồi cuộn Ở LẦN RENDER SAU. Cùng cách trang xem lại làm.
  const refs = useRef(new Map<number, HTMLElement>())
  const registerRef = useCallback((questionNo: number, el: HTMLElement | null) => {
    if (el) refs.current.set(questionNo, el)
    else refs.current.delete(questionNo)
  }, [])
  const [pending, setPending] = useState<number | null>(null)

  const jumpTo = useCallback(
    (questionNo: number) => {
      const target = payload?.groups
        .flatMap((g) => g.questions.map((q) => ({ ...q, groupPart: g.part })))
        .find((q) => q.question_no === questionNo)
      if (!target) return
      if (target.groupPart !== activePart) setPart(target.groupPart)
      setPending(questionNo)
    },
    [activePart, payload],
  )

  useEffect(() => {
    if (pending === null) return
    const el = refs.current.get(pending)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setPending(null)
  }, [pending, activePart])

  const statusByGroup = useMemo(() => {
    const map = new Map<string, EditStatus>()
    for (const id of savedGroupIds) map.set(id, 'saved')
    for (const id of dirtyGroupIds) map.set(id, 'dirty')
    return map
  }, [dirtyGroupIds, savedGroupIds])

  const onSave = useCallback(
    (groupId: string) => {
      save.mutate(groupId, {
        onSuccess: () => setSavedGroupIds((prev) => new Set(prev).add(groupId)),
      })
    },
    [save],
  )

  if (editor.isPending) {
    return <p className="text-muted-foreground text-sm">Đang tải đề…</p>
  }
  if (editor.isError || !payload) {
    return (
      <div className="bg-destructive/10 text-destructive space-y-1 rounded-lg p-3 text-sm">
        <p>Không tải được đề.</p>
        <p className="text-sm">
          {editor.error instanceof Error ? editor.error.message : 'Tải lại trang để thử lại.'}
        </p>
      </div>
    )
  }

  const groupsToShow = payload.groups.filter((g) => activePart === null || g.part === activePart)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={payload.exam.title}
        back={{ label: 'Danh sách đề', to: '/teacher/exams' }}
      />

      <ExamVisibilityToggle examId={examId} disabled={payload.exam.is_disabled} />

      <ExamTagEditor examId={examId} />

      {save.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {save.error instanceof Error ? save.error.message : 'Lưu thất bại.'}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {parts.map((p) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant={p === activePart ? 'default' : 'outline'}
            onClick={() => setPart(p)}
          >
            Part {p}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto">
          <EditNavigator
            groups={payload.groups}
            statusByGroup={statusByGroup}
            currentPart={activePart}
            onJump={jumpTo}
          />
        </aside>

        <div className="space-y-3">
          {groupsToShow.map((original) => {
            const view = groupView(original.id) ?? original
            return (
              <GroupEditCard
                key={original.id}
                examId={examId}
                group={view}
                dirty={dirtyGroupIds.includes(original.id)}
                saving={save.isPending && save.variables === original.id}
                disabled={false}
                onChange={(next) => setGroupDraft(original.id, () => next)}
                onSave={() => onSave(original.id)}
                onReset={() => resetGroup(original.id)}
                registerRef={registerRef}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
