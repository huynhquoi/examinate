import { useState } from 'react'
import { BookOpen, Check, Headphones } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LISTENING_PARTS, READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import { canStartFullTest } from '../exam-capabilities'
import type { PracticeExamCard } from '../practice-types'
import type { ExamPartStatsState } from '../use-exam-part-stats'
import { ExamPartAccuracy } from './exam-part-accuracy'
import { ExamPracticeHistory } from './exam-practice-history'

const LISTENING = new Set<number>(LISTENING_PARTS)
const READING = new Set<number>(READING_PARTS)

type Tone = 'listening' | 'reading'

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
        'inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors pointer-coarse:min-h-11',
        selected ? TONE_CLASSES[tone].selected : TONE_CLASSES[tone].unselected,
      )}
    >
      {selected && <Check aria-hidden className="size-4" />}
      Part {part}
    </button>
  )
}

type Props = {
  exam: PracticeExamCard
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
  partStats: ExamPartStatsState
}

export function ExamInfoTab({ exam, onPracticeParts, onPracticeFullTest, partStats }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const readingParts = exam.parts.filter((p) => READING.has(p))
  const listeningParts = exam.hasListening ? exam.parts.filter((p) => LISTENING.has(p)) : []
  const showFullTest = canStartFullTest(exam)

  const toggle = (part: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(part)) next.delete(part)
      else next.add(part)
      return next
    })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="space-y-4">
            <h2 className="text-base font-semibold">Luyện theo part</h2>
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
              variant={selected.size === 0 ? 'outline' : 'default'}
              disabled={selected.size === 0}
              onClick={() => onPracticeParts([...selected].sort((a, b) => a - b))}
              className="w-full"
            >
              {selected.size === 0 ? 'Chọn ít nhất một part' : `Luyện ${selected.size} part đã chọn`}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex h-full flex-col gap-3">
            <h2 className="text-base font-semibold">Làm full test</h2>
            {showFullTest ? (
              <>
                <p className="text-muted-foreground flex-1 text-sm">
                  Làm trọn 200 câu, đếm ngược cố định 120 phút — không chọn được giờ.
                </p>
                <Button type="button" onClick={onPracticeFullTest} className="w-full">
                  Bắt đầu full test
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                Đề này thiếu phần Nghe hoặc phần Đọc, không đủ để làm full test.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <ExamPartAccuracy parts={exam.parts} state={partStats} />

      <div>
        <h2 className="mb-2 text-sm font-semibold">Kết quả làm bài của bạn</h2>
        <ExamPracticeHistory examId={exam.id} />
      </div>
    </div>
  )
}
