import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { READING_PARTS } from '@/lib/toeic-constants'
import { TIMER_PRESET_SECONDS } from '../practice-step-params'

const READING = new Set<number>(READING_PARTS)

const PRESETS: { label: string; seconds: number | null }[] = [
  { label: 'Không giới hạn', seconds: null },
  ...TIMER_PRESET_SECONDS.map((seconds) => ({ label: `${seconds / 60} phút`, seconds })),
]

type Props = {
  examTitle: string
  parts: number[]
  onStart: (selfTimerSeconds: number | null) => void
  onCancel: () => void
}

export function PartPicker({ examTitle, parts, onStart, onCancel }: Props) {
  const [selfTimerSeconds, setSelfTimerSeconds] = useState<number | null>(null)
  const showTimer = parts.some((p) => READING.has(p))

  return (
    <Card>
      <CardContent className="space-y-4">
        <div>
          <p className="text-muted-foreground text-sm tracking-wide uppercase">{examTitle || 'Luyện tập'}</p>
          <h2 className="text-xl font-bold">Part {parts.join(', ')}</h2>
        </div>

        {showTimer && (
          <div>
            <p className="mb-2 text-sm font-medium">Đặt giờ tự nộp</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Button
                  key={p.label}
                  type="button"
                  size="sm"
                  variant={selfTimerSeconds === p.seconds ? 'default' : 'outline'}
                  onClick={() => setSelfTimerSeconds(p.seconds)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
            Quay lại
          </Button>
          <Button type="button" onClick={() => onStart(showTimer ? selfTimerSeconds : null)} className="flex-1">
            Bắt đầu luyện tập
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
