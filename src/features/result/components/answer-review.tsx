/**
 * Xem lại từng câu: đáp án đã chọn, đáp án đúng, giải thích, transcript.
 *
 * Component này CHỈ render khi payload có dữ liệu review — và payload chỉ có nó khi
 * server thấy `review_unlocked_at` khác NULL (§8). Không có nhánh "ẩn đi ở client":
 * dữ liệu không tới thì không có gì để ẩn.
 *
 * Lọc theo part để học sinh xem lại đúng phần mình yếu, thay vì cuộn qua 200 câu.
 */
import { useMemo, useState } from 'react'
import { mediaUrl } from '@/features/exam/exam-api'
import { cn } from '@/lib/utils'
import type { ReviewGroup, ReviewQuestion } from '../result-types'

const OPTIONS = [
  { key: 'A', field: 'option_a' },
  { key: 'B', field: 'option_b' },
  { key: 'C', field: 'option_c' },
  { key: 'D', field: 'option_d' },
] as const

/** Nhãn cho trạng thái của một câu. `null` khác `false` — xem `result-types.ts`. */
function verdict(q: ReviewQuestion): { label: string; className: string } {
  if (q.isCorrect === true) {
    return { label: 'Đúng', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' }
  }
  if (q.selected === null) {
    return { label: 'Không trả lời', className: 'bg-muted text-muted-foreground' }
  }
  if (q.isCorrect === null) {
    // Đã chọn nhưng chưa chấm: đáp án gửi lên SAU deadline nên bị clamp (§7). Nói
    // thẳng, vì học sinh nhớ là mình đã chọn và sẽ tưởng hệ thống mất bài.
    return { label: 'Gửi muộn — không tính', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' }
  }
  return { label: 'Sai', className: 'bg-destructive/10 text-destructive' }
}

function QuestionCard({ q }: { q: ReviewQuestion }) {
  const v = verdict(q)
  const available = OPTIONS.filter(({ key, field }) => q[field] !== null || key !== 'D' || q.part === 1)

  return (
    <div className="border-border space-y-2 border-t p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">Câu {q.question_no}</span>
        <span className={cn('rounded px-2 py-0.5 text-xs font-medium', v.className)}>{v.label}</span>
      </div>

      {q.question_text && <p className="text-sm leading-relaxed">{q.question_text}</p>}

      <div className="space-y-1">
        {available.map(({ key, field }) => {
          const isRight = q.correct_answer === key
          const isMine = q.selected === key
          return (
            <div
              key={key}
              className={cn(
                'flex items-start gap-2 rounded-lg border p-2 text-sm',
                isRight
                  ? 'border-emerald-500/40 bg-emerald-500/5'
                  : isMine
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'border-border',
              )}
            >
              <span className="w-5 shrink-0 font-semibold">{key}</span>
              <span className="flex-1">{q[field]}</span>
              {/* Nhãn chữ, không chỉ màu: 8% nam giới mù màu đỏ-lục. */}
              {isRight && <span className="shrink-0 text-xs font-medium text-emerald-600">đúng</span>}
              {isMine && !isRight && (
                <span className="text-destructive shrink-0 text-xs font-medium">bạn chọn</span>
              )}
            </div>
          )
        })}
      </div>

      {q.explanation && (
        <p className="bg-muted/50 rounded-lg p-2.5 text-xs leading-relaxed">
          <strong className="mr-1">Giải thích:</strong>
          {q.explanation}
        </p>
      )}
    </div>
  )
}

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

      {groupsToShow.map(({ group, items }) => (
        <div key={group.id} className="border-border bg-card overflow-hidden rounded-xl border">
          {group.image_path !== null && (
            <img
              src={mediaUrl(group.image_path)}
              alt={`Hình Part ${group.part}`}
              className="w-full"
              loading="lazy"
            />
          )}

          {/*
            Xem lại thì CHO PHÉP tua và phát lại — ngược hẳn với lúc thi. Bài đã chốt,
            điểm đã có; giữ `controls` tắt ở đây chỉ làm mất công dụng duy nhất của việc
            xem lại phần Nghe.
          */}
          {group.audio_path !== null && (
            <audio
              src={mediaUrl(group.audio_path)}
              controls
              preload="none"
              className="w-full"
            />
          )}

          {group.passages.map((text, i) => (
            <p key={i} className="bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">
              {text}
            </p>
          ))}

          {/* Transcript: chỉ có trong payload khi review đã mở. Đây là thứ đáng giá
              nhất của phần Nghe — nghe không ra thì đọc lại lời thoại. */}
          {group.transcript !== null && (
            <details className="border-border border-t">
              <summary className="hover:bg-accent/50 cursor-pointer p-3 text-xs font-medium">
                Lời thoại (transcript)
              </summary>
              <p className="bg-muted/40 p-3 text-sm leading-relaxed whitespace-pre-wrap">
                {group.transcript}
              </p>
            </details>
          )}

          {items.map((q) => (
            <QuestionCard key={q.id} q={q} />
          ))}
        </div>
      ))}
    </section>
  )
}
