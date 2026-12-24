import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import type { PracticeExamAnswers } from '../practice-exam-api'

type Props = {
  examId: string
  title: string
  data: PracticeExamAnswers
  onPracticeAgain: () => void
}

export function WrongQuestionsView({ examId, title, data, onPracticeAgain }: Props) {
  const total = data.questions.length

  const byPart = useMemo(() => {
    const groups = data.groups
      .map((group) => ({ group, items: data.questions.filter((q) => q.group_id === group.id) }))
      .filter((x) => x.items.length > 0)
      .sort((a, b) => a.group.part - b.group.part || a.group.order_index - b.group.order_index)
    const parts = [...new Set(groups.map((x) => x.group.part))]
    return parts.map((part) => ({ part, groups: groups.filter((x) => x.group.part === part) }))
  }, [data])

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-bold wrap-break-word">Câu sai của bạn · {title}</h1>
          <p className="text-muted-foreground text-sm tabular-nums">{total} câu</p>
        </div>
        <Link to={`/practice/${examId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Về trang đề
        </Link>
      </div>

      {total === 0 ? (
        <p className="border-border bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">
          Chưa có câu sai nào — làm Thi thử hoặc Luyện tập để bắt đầu.
        </p>
      ) : (
        <>
          {byPart.map(({ part, groups }) => (
            <section key={part} aria-label={`Part ${part}`} className="space-y-3">
              <h2 className="text-sm font-semibold">
                Part {part} · {groups.reduce((n, g) => n + g.items.length, 0)} câu sai
              </h2>
              {groups.map(({ group, items }) => (
                <ReviewGroupCard key={group.id} group={group} items={items} registerRef={() => {}} examId={examId} />
              ))}
            </section>
          ))}
          <div className="flex justify-end">
            <Button type="button" onClick={onPracticeAgain}>
              Luyện lại các Part này
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
