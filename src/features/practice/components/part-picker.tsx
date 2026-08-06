/**
 * Xác nhận trước khi bắt đầu luyện một part hoặc full test.
 *
 * Ô chọn giờ tự nộp CHỈ hiện với Part 5/6/7 (Đọc). Part 1–4 (Nghe) và full test đều
 * KHÔNG có ô này: độ dài băng đã là giới hạn cho part Nghe, và full test dùng đúng
 * `duration_listening`/`duration_reading` của đề — cả hai không có gì để "tự nộp sớm
 * hơn" mà cần chọn (phase-04.md Key Insights).
 *
 * Mặc định KHÔNG GIỚI HẠN cho Đọc — luyện theo part là để học chậm, không phải mô
 * phỏng áp lực thi thật (phase-03.md, quyết định #7). `selfTimerSeconds` KHÔNG cưỡng
 * chế ở server (chỉ CHECK khoảng 60..10800) — hết giờ ở client chỉ tự nộp, không khoá.
 */
import { useState } from 'react'
import { READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'

const READING = new Set<number>(READING_PARTS)

const PRESETS: { label: string; seconds: number | null }[] = [
  { label: 'Không giới hạn', seconds: null },
  { label: '15 phút', seconds: 15 * 60 },
  { label: '30 phút', seconds: 30 * 60 },
  { label: '45 phút', seconds: 45 * 60 },
  { label: '60 phút', seconds: 60 * 60 },
]

type Props = {
  examTitle: string
  /** `null` = full test (không phải part tự chọn). */
  parts: number[] | null
  starting: boolean
  error: string | null
  onStart: (selfTimerSeconds: number | null) => void
  onCancel: () => void
}

export function PartPicker({ examTitle, parts, starting, error, onStart, onCancel }: Props) {
  const [selfTimerSeconds, setSelfTimerSeconds] = useState<number | null>(null)
  // Hiện ô giờ khi lựa chọn có ÍT NHẤT một part Đọc — kể cả khi trộn cùng part
  // Nghe (mixed). Chỉ-Nghe hoặc full test thì không: băng/đề đã là giới hạn.
  const showTimer = parts !== null && parts.some((p) => READING.has(p))

  return (
    <div className="border-border bg-card space-y-4 rounded-xl border p-6">
      <div>
        <p className="text-muted-foreground text-xs tracking-wide uppercase">
          {examTitle || 'Luyện tập'}
        </p>
        <h2 className="text-lg font-semibold">
          {parts === null ? 'Full test' : `Part ${parts.join(', ')}`}
        </h2>
      </div>

      {showTimer && (
        <div>
          <p className="mb-2 text-sm font-medium">Đặt giờ tự nộp</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setSelfTimerSeconds(p.seconds)}
                disabled={starting}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                  selfTimerSeconds === p.seconds
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border hover:bg-accent',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {error !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={starting}
          className="border-border flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          Quay lại
        </button>
        <button
          type="button"
          onClick={() => onStart(showTimer ? selfTimerSeconds : null)}
          disabled={starting}
          className="bg-primary text-primary-foreground flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
        >
          {starting ? 'Đang bắt đầu…' : 'Bắt đầu luyện tập'}
        </button>
      </div>
    </div>
  )
}
