/**
 * Xem lại từng câu: đáp án đã chọn, đáp án đúng, giải thích, transcript.
 *
 * Component này CHỈ render khi payload có dữ liệu review — và payload chỉ có nó khi
 * server thấy `review_unlocked_at` khác NULL (§8). Không có nhánh "ẩn đi ở client":
 * dữ liệu không tới thì không có gì để ẩn.
 *
 * Lọc theo part để học sinh xem lại đúng phần mình yếu, thay vì cuộn qua 200 câu.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { ReviewGroup, ReviewQuestion } from '../result-types'
import { ReviewGroupCard } from './review-group-card'
import { ReviewNavigator } from './review-navigator'

export function AnswerReview({
  groups,
  questions,
}: {
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}) {
  const parts = useMemo(
    () => [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b),
    [questions],
  )
  const [part, setPart] = useState<number | null>(parts[0] ?? null)

  // ── Nhảy tới một câu ──────────────────────────────────────────────────────
  const refs = useRef(new Map<number, HTMLElement>())
  const registerRef = useCallback((questionNo: number, el: HTMLElement | null) => {
    if (el) refs.current.set(questionNo, el)
    else refs.current.delete(questionNo)
  }, [])
  /**
   * Câu đích đang chờ được cuộn tới.
   *
   * Cần một bước chờ vì lọc theo part: câu ở part khác KHÔNG có trong DOM, nên phải
   * đổi part trước rồi cuộn Ở LẦN RENDER SAU. Cuộn ngay trong handler thì `refs` chưa
   * có phần tử đó và không có gì xảy ra — im lặng, khó hiểu.
   */
  const [pending, setPending] = useState<number | null>(null)

  const jumpTo = useCallback(
    (questionNo: number) => {
      const target = questions.find((q) => q.question_no === questionNo)
      if (!target) return
      if (target.part !== part) setPart(target.part)
      setPending(questionNo)
    },
    [part, questions],
  )

  useEffect(() => {
    if (pending === null) return
    const el = refs.current.get(pending)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setPending(null)
  }, [pending, part])

  const groupsToShow = useMemo(
    () =>
      groups
        .filter((g) => part === null || g.part === part)
        .map((g) => ({ group: g, items: questions.filter((q) => q.group_id === g.id) }))
        .filter((x) => x.items.length > 0),
    [groups, questions, part],
  )

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold">Xem lại bài</h2>
        {parts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPart(p)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              p === part ? 'bg-primary text-primary-foreground' : 'border-border hover:bg-accent border',
            )}
          >
            Part {p}
          </button>
        ))}
      </div>

      {/*
        Danh sách câu ở BÊN TRÁI, dính khi cuộn. Trên mobile nó nằm TRÊN nội dung —
        đặt dưới thì phải cuộn qua hết 200 câu mới thấy.
      */}
      <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto">
          <ReviewNavigator questions={questions} currentPart={part} onJump={jumpTo} />
        </aside>

        <div className="space-y-3">
          {groupsToShow.map(({ group, items }) => (
            <ReviewGroupCard
              key={group.id}
              group={group}
              items={items}
              registerRef={registerRef}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
