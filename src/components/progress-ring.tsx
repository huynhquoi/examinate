import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const SIZE = 56
const STROKE = 5
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

type Props = {
  // 0..1; null renders the dashed "nothing yet" ring around `children`.
  fraction: number | null
  label: string
  className?: string
  children?: ReactNode
}

export function ProgressRing({ fraction, label, className, children }: Props) {
  const clamped = fraction === null ? 0 : Math.min(1, Math.max(0, fraction))

  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative flex shrink-0 items-center justify-center', className)}
      style={{ width: SIZE, height: SIZE }}
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" aria-hidden>
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-border"
          strokeDasharray={fraction === null ? '4 5' : undefined}
        />
        {fraction !== null && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            className="stroke-primary"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - clamped)}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">
        {children}
      </span>
    </div>
  )
}
