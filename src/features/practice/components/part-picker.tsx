/**
 * Xác nhận part + giờ tự nộp trước khi vào `do` (phase 01: `onStart` giờ chỉ PUSH URL
 * ở `routes/practice-exam-setup.tsx`, KHÔNG tự gọi RPC — nên hết khái niệm "đang chờ"
 * hay lỗi start ở màn này, hai prop `starting`/`error` bản cũ đã xoá — YAGNI).
 *
 * `parts` LUÔN có giá trị (không còn `null`/full test) — full test giờ đi thẳng
 * `index → do`, không qua màn này nữa (`practice-exam-setup.tsx` tự Navigate về
 * trang đề nếu lỡ thiếu `parts`).
 *
 * Ô chọn giờ tự nộp CHỈ hiện với Part 5/6/7 (Đọc) — độ dài băng đã là giới hạn cho
 * part Nghe. Mặc định KHÔNG GIỚI HẠN — luyện theo part là để học chậm, không phải mô
 * phỏng áp lực thi thật. `selfTimerSeconds` KHÔNG cưỡng chế ở server (chỉ CHECK
 * khoảng 60..10800) — hết giờ ở client chỉ tự nộp, không khoá.
 */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { READING_PARTS } from '@/lib/toeic-constants'
import { TIMER_PRESET_SECONDS } from '../practice-step-params'

const READING = new Set<number>(READING_PARTS)

/** "Không giới hạn" (`seconds: null`) + một nút cho mỗi mốc trong `TIMER_PRESET_SECONDS`
 *  (DRY — validator `practice-step-params.ts` và UI dùng chung MỘT nguồn giây). */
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
  // Hiện ô giờ khi lựa chọn có ÍT NHẤT một part Đọc — kể cả khi trộn cùng part
  // Nghe (mixed). Chỉ-Nghe thì không: băng đã là giới hạn.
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
