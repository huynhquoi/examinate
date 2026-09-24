/**
 * Tab "Đáp án/transcript" của trang đề (phase 02, Architecture) — TẢI LƯỜI: cha
 * (`practice-exam-detail.tsx`) chỉ mount component này khi tab đang mở, nên effect
 * dưới đây chỉ gọi `practice-exam?action=answers` đúng một lần lúc mount, không phải
 * lúc trang đề mở (Requirements: "tab đáp án tải LƯỜI (chỉ khi mở tab)").
 *
 * `mode="answer-key"` (phase 02, Key Insight #7) — tái dùng nguyên `ReviewGroupCard`/
 * `QuestionCard`, KHÔNG viết bộ render thứ hai. Payload không gắn với một lượt làm cụ
 * thể nên KHÔNG dùng `ReviewNavigator` (tô màu đúng/sai — sai ngữ cảnh ở đây, mọi câu
 * sẽ hiện "Bỏ trống" nếu tái dùng nó): chỉ còn nút lọc part, giống `edit-exam.tsx`.
 */
import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import { PracticeRejectedError } from '../practice-api'
import { ExamUnavailableError, practiceExamAnswers, type PracticeExamAnswers } from '../practice-exam-api'

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: PracticeExamAnswers }
  | { status: 'error'; message: string }

type Props = {
  identityToken: string
  examId: string
}

export function ExamAnswersTab({ identityToken, examId }: Props) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [part, setPart] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    practiceExamAnswers(identityToken, examId)
      .then((data) => {
        if (cancelled) return
        const parts = [...new Set(data.questions.map((q) => q.part))].sort((a, b) => a - b)
        setPart(parts[0] ?? null)
        setState({ status: 'ready', data })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState({
          status: 'error',
          message:
            err instanceof ExamUnavailableError
              ? 'Đề không còn mở.'
              : err instanceof PracticeRejectedError
                ? err.message
                : 'Không tải được đáp án. Tải lại trang để thử lại.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [identityToken, examId])

  const parts = useMemo(
    () => (state.status === 'ready' ? [...new Set(state.data.questions.map((q) => q.part))].sort((a, b) => a - b) : []),
    [state],
  )

  const groupsToShow = useMemo(() => {
    if (state.status !== 'ready') return []
    return state.data.groups
      .filter((g) => part === null || g.part === part)
      .map((g) => ({ group: g, items: state.data.questions.filter((q) => q.group_id === g.id) }))
      .filter((x) => x.items.length > 0)
  }, [state, part])

  if (state.status === 'loading') {
    return (
      <div className="flex justify-center p-6">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {parts.map((p) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant={p === part ? 'default' : 'outline'}
            onClick={() => setPart(p)}
          >
            Part {p}
          </Button>
        ))}
      </div>

      <div className="space-y-3">
        {groupsToShow.map(({ group, items }) => (
          <ReviewGroupCard
            key={group.id}
            group={group}
            items={items}
            registerRef={() => {}}
            mode="answer-key"
          />
        ))}
      </div>
    </div>
  )
}
