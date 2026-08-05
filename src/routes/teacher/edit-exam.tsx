/**
 * `/teacher/exams/:examId/edit` — xem lại toàn bộ đề và sửa tại chỗ.
 *
 * Bố cục hai cột giống trang xem lại của học sinh: lưới câu bên trái (dính khi cuộn),
 * nội dung bên phải. Lọc theo part để không phải cuộn qua 200 câu.
 *
 * Trang này HIỆN `correct_answer` trên màn hình. Hợp lệ vì NEVER #1 nói về học sinh
 * đang làm bài; đây là GV chủ đề. Nó nằm trong `RequireAuth` + subtree `/teacher`
 * lazy, nên chunk này không đi vào bundle của trang thi (`verify:student-bundle`).
 *
 * KHÔNG `console.log` payload ở đây — đó là in đáp án ra DevTools.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { EditNavigator, type EditStatus } from '@/features/teacher/edit/components/edit-navigator'
import { GroupEditCard } from '@/features/teacher/edit/components/group-edit-card'
import { PublishedLockBanner } from '@/features/teacher/edit/components/published-lock-banner'
import { RegradePrompt } from '@/features/teacher/edit/components/regrade-prompt'
import { useExamEditor } from '@/features/teacher/edit/use-exam-editor'

export function TeacherEditExam() {
  const { examId = '' } = useParams()
  const editor = useExamEditor(examId)
  const { payload, groupView, setGroupDraft, resetGroup, dirtyGroupIds, save, regrade } = editor

  const [part, setPart] = useState<number | null>(null)
  const [savedGroupIds, setSavedGroupIds] = useState<Set<string>>(new Set())
  const [askRegrade, setAskRegrade] = useState<{ submitted: number } | null>(null)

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
        onSuccess: (result) => {
          setSavedGroupIds((prev) => new Set(prev).add(groupId))
          // Chỉ hỏi khi CÓ bài để chấm lại. Đề chưa ai nộp thì đổi đáp án không kéo
          // theo gì cả — hỏi là làm phiền.
          if (result.answers_changed && result.submitted_count > 0) {
            setAskRegrade({ submitted: result.submitted_count })
          }
        },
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
        <p className="text-xs">
          {editor.error instanceof Error ? editor.error.message : 'Tải lại trang để thử lại.'}
        </p>
      </div>
    )
  }

  const groupsToShow = payload.groups.filter((g) => activePart === null || g.part === activePart)

  return (
    <div className="mx-auto max-w-[90vw] space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{payload.exam.title}</h1>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {payload.attempts.total} lượt · {payload.attempts.submitted} đã nộp
            {payload.attempts.in_progress > 0 && ` · ${payload.attempts.in_progress} đang thi`}
          </p>
        </div>
        <Link to="/teacher/exams" className="text-muted-foreground text-sm hover:underline">
          ← Danh sách đề
        </Link>
      </div>

      {editor.readOnly && <PublishedLockBanner />}

      {askRegrade && (
        <RegradePrompt
          submittedCount={askRegrade.submitted}
          reviewUnlockedCount={payload.attempts.review_unlocked}
          busy={regrade.isPending}
          onRegrade={() =>
            regrade.mutate(undefined, { onSuccess: () => setAskRegrade(null) })
          }
          onDismiss={() => setAskRegrade(null)}
        />
      )}
      {regrade.isSuccess && !askRegrade && (
        <div className="space-y-1">
          <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
            Đã chấm lại {regrade.data.regraded} bài — {regrade.data.changed} bài đổi điểm.
          </p>
          {regrade.data.skipped > 0 && (
            <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
              ⚠ {regrade.data.skipped} bài KHÔNG chấm lại được: bảng quy đổi thiếu dòng cho số câu
              đúng của những bài đó. Điểm cũ được giữ nguyên. Nạp lại bảng ở trang Bảng điểm rồi
              chấm lại.
            </p>
          )}
        </div>
      )}
      {save.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {save.error instanceof Error ? save.error.message : 'Lưu thất bại.'}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {parts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPart(p)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              p === activePart
                ? 'bg-primary text-primary-foreground'
                : 'border-border hover:bg-accent border',
            )}
          >
            Part {p}
          </button>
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
                disabled={editor.readOnly}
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
