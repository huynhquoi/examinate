/**
 * Tab "Thông tin đề" của trang đề (phase 02, Architecture) — kết quả làm bài của
 * chính học sinh (`ExamPracticeHistory`, tái dùng nguyên vẹn) rồi tới TabBar phụ
 * "Luyện tập"/"Làm full test" để chọn part hoặc vào thẳng full test.
 *
 * PartToggle + chọn nhiều part (trộn Nghe+Đọc tự do) chuyển nguyên từ
 * `practice-exam-detail.tsx` bản cũ — hành vi không đổi, chỉ đổi CHỖ ĐỨNG (giờ nằm
 * dưới sub-tab "Luyện tập" thay vì choán hết trang đề).
 */
import { useState } from 'react'
import { BookOpen, Headphones } from 'lucide-react'
import { TabBar } from '@/components/tab-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import type { PracticeExamCard } from '../practice-types'
import { ExamPracticeHistory } from './exam-practice-history'

const SUB_TABS = ['Luyện tập', 'Làm full test']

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
  /** Đang gọi `practice-start` cho full test (phase 03) — vô hiệu hoá nút, đổi nhãn. */
  starting: boolean
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
}

export function ExamInfoTab({ exam, starting, onPracticeParts, onPracticeFullTest }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [subTab, setSubTab] = useState(0)

  const readingParts = exam.parts.filter((p) => READING.has(p))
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
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">Kết quả làm bài của bạn</h2>
        <ExamPracticeHistory examId={exam.id} />
      </div>

      <TabBar tabs={SUB_TABS} active={subTab} onChange={setSubTab} />

      {subTab === 0 && (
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
          </CardContent>
        </Card>
      )}

      {subTab === 1 && (
        <Card>
          <CardContent className="space-y-3 text-center">
            {showFullTest ? (
              <>
                <p className="text-muted-foreground text-sm">
                  Làm trọn 200 câu, đếm ngược cố định 120 phút — không chọn được giờ.
                </p>
                <Button type="button" onClick={onPracticeFullTest} disabled={starting}>
                  {starting ? 'Đang bắt đầu…' : 'Bắt đầu full test'}
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                Đề này thiếu phần Nghe hoặc phần Đọc, không đủ để làm full test.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
