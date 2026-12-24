import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Props = {
  // 0..1; null renders the dashed "nothing yet" ring around `children`.
  fraction: number | null
  label: string
  // Defaults keep the compact 56px ring used by the exam cards.
  size?: number
  stroke?: number
  arcClassName?: string
  trackClassName?: string
  className?: string
  children?: ReactNode
}

export function ProgressRing({ fraction, label, size = 56, stroke = 5, arcClassName = 'stroke-primary', trackClassName = 'stroke-border', className, children }: Props) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = fraction === null ? 0 : Math.min(1, Math.max(0, fraction))

  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className={trackClassName}
          strokeDasharray={fraction === null ? '4 5' : undefined}
        />
        {fraction !== null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            className={arcClassName}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - clamped)}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">
        {children}
      </span>
    </div>
  )
}
