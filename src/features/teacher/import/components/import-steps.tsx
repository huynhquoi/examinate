import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { IMPORT_STEPS } from '../import-progress'

type Props = { current: number; furthest: number; disabled: boolean; onGo: (step: number) => void }

export function ImportStepList({ current, furthest, disabled, onGo }: Props) {
  return (
    <ol aria-label="Các bước nhập đề" className="flex flex-wrap gap-2">
      {IMPORT_STEPS.map((label, step) => (
        <li key={label}>
          <button
            type="button"
            aria-current={step === current ? 'step' : undefined}
            disabled={disabled || step > furthest}
            onClick={() => onGo(step)}
            className={cn(
              'border-border inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50 pointer-coarse:min-h-11',
              step === current ? 'bg-primary-soft text-primary-soft-foreground' : 'hover:bg-accent',
            )}
          >
            {step < current ? <Check aria-hidden className="size-4" /> : <span>{step + 1}</span>}
            {label}
          </button>
        </li>
      ))}
    </ol>
  )
}

const BLOCKED_HINTS = [
  'Chọn file Excel, đặt tên đề và sửa hết lỗi trong file để đi tiếp.',
  'Chọn đủ file đề đang tham chiếu để đi tiếp.',
  'Sửa hết lỗi ở trên rồi chọn lại file.',
]

export function ImportStepNav({ current, furthest, disabled, onGo }: Props) {
  const isLast = current === IMPORT_STEPS.length - 1
  return (
    <div className="flex flex-wrap items-center gap-3">
      {current > 0 && (
        <Button type="button" variant="outline" disabled={disabled} onClick={() => onGo(current - 1)}>
          Quay lại
        </Button>
      )}
      {!isLast && (
        <Button type="button" disabled={disabled || current >= furthest} onClick={() => onGo(current + 1)}>
          Tiếp tục
        </Button>
      )}
      {!disabled && current >= furthest && !isLast && (
        <p className="text-muted-foreground text-sm">{BLOCKED_HINTS[current]}</p>
      )}
    </div>
  )
}
