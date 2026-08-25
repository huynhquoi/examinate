/**
 * Màn chọn part/full test của MỘT đề — vào bằng cách bấm thẻ ở hub.
 *
 * CHỌN NHIỀU part cùng lúc, trộn Nghe+Đọc tự do (feedback: "cho trộn được luôn") —
 * không còn bấm-một-part-là-vào-ngay như bản đầu. Part là Ô CHỌN (toggle, không
 * điều hướng ngay); "Luyện các part đã chọn" mới thực sự sang màn `picking`.
 * "Full test" giữ nguyên là một nút bấm-là-đi-ngay riêng, không liên quan tới các ô
 * đã chọn — full test luôn nghĩa là CẢ đề, không phải "chọn hết mọi part tay".
 */
import { useEffect, useState } from 'react'
import { BookOpen, Headphones } from 'lucide-react'
import { TabBar } from '@/components/tab-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { PracticeExamCard } from '../practice-types'
import { ExamPracticeHistory } from './exam-practice-history'

const TABS = ['Luyện tập', 'Lịch sử']

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

type Tone = 'listening' | 'reading'

/** Chip part gắn màu theo ngữ cảnh — Nghe (Part 1-4) xanh, Đọc (Part 5-7) hồng. */
const TONE_CLASSES: Record<Tone, { selected: string; unselected: string }> = {
  listening: {
    selected: 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground',
    unselected: 'border-primary-soft-border text-primary-soft-foreground hover:bg-primary-soft',
  },
  reading: {
    selected: 'border-accent-pink-soft-border bg-accent-pink-soft text-accent-pink-soft-foreground',
    unselected:
      'border-accent-pink-soft-border text-accent-pink-soft-foreground hover:bg-accent-pink-soft',
  },
}

function PartToggle({
  part,
  selected,
  onToggle,
  tone,
}: {
  part: number
  selected: boolean
  onToggle: () => void
  tone: Tone
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cn(
        'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
        selected ? TONE_CLASSES[tone].selected : TONE_CLASSES[tone].unselected,
      )}
    >
      Part {part}
    </button>
  )
}

type Props = {
  exam: PracticeExamCard
  /** 1 hoặc nhiều part, trộn Nghe+Đọc tự do — đã sắp tăng, bỏ trùng (là `Set` nên tự bỏ trùng). */
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
  onBack: () => void
}

export function PracticeExamDetail({ exam, onPracticeParts, onPracticeFullTest, onBack }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [tab, setTab] = useState(0)

  // React Router KHÔNG remount component này khi HS mở đề này rồi mở đề khác qua
  // hub (chỉ `exam` đổi) — thiếu effect này, tab "Lịch sử" đang chọn ở đề trước giữ
  // nguyên khi mở đề sau, hiện nhầm ngữ cảnh (cùng lý do reset ở `results.tsx`, P3).
  useEffect(() => setTab(0), [exam.id])

  const readingParts = exam.parts.filter((p) => READING.has(p))
  // Nghe chỉ hiện khi part có trong đề VÀ server xác nhận đề có audio (`hasListening`).
  const listeningParts = exam.hasListening ? exam.parts.filter((p) => LISTENING.has(p)) : []
  const showFullTest = exam.hasListening && readingParts.length > 0

  const toggle = (part: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(part)) next.delete(part)
      else next.add(part)
      return next
    })

  return (
    <div className="mx-auto max-w-md space-y-5 p-4 sm:p-6">
      <button type="button" onClick={onBack} className="text-muted-foreground text-sm hover:underline">
        ← Danh sách đề
      </button>

      <div>
        <h1 className="text-lg font-semibold">{exam.title}</h1>
        <p className="text-muted-foreground text-sm">Đã luyện {exam.practiceCount} lượt</p>
      </div>

      <TabBar tabs={TABS} active={tab} onChange={setTab} />

      {tab === 1 && <ExamPracticeHistory examId={exam.id} />}

      {tab === 0 && (
        <Card>
          <CardContent className="space-y-4">
            {listeningParts.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <Headphones className="size-4" />
                  Nghe
                </p>
                <div className="flex flex-wrap gap-2">
                  {listeningParts.map((part) => (
                    <PartToggle
                      key={part}
                      part={part}
                      selected={selected.has(part)}
                      onToggle={() => toggle(part)}
                      tone="listening"
                    />
                  ))}
                </div>
              </div>
            )}

            {readingParts.length > 0 && (
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <BookOpen className="size-4" />
                  Đọc
                </p>
                <div className="flex flex-wrap gap-2">
                  {readingParts.map((part) => (
                    <PartToggle
                      key={part}
                      part={part}
                      selected={selected.has(part)}
                      onToggle={() => toggle(part)}
                      tone="reading"
                    />
                  ))}
                </div>
              </div>
            )}

            <Button
              type="button"
              disabled={selected.size === 0}
              onClick={() => onPracticeParts([...selected].sort((a, b) => a - b))}
              className="w-full"
            >
              {selected.size === 0 ? 'Chọn ít nhất một part' : `Luyện ${selected.size} part đã chọn`}
            </Button>

            {showFullTest && (
              <div>
                <p className="mb-2 text-sm font-medium">Cả đề</p>
                <Button type="button" variant="outline" onClick={onPracticeFullTest}>
                  Full test
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
