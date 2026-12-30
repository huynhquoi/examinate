export type AccuracyLevel = 'good' | 'fair' | 'weak' | 'poor'

export const ACCURACY_LEVELS: Record<AccuracyLevel, { label: string; range: string; className: string }> = {
  good: {
    label: 'Tốt',
    range: 'từ 80%',
    className: 'border-success-soft-border bg-success-soft text-success-soft-foreground',
  },
  fair: { label: 'Khá', range: '65–79%', className: 'border-border bg-muted text-foreground' },
  weak: {
    label: 'Cần củng cố',
    range: '50–64%',
    className: 'border-accent-pink-soft-border bg-accent-pink-soft text-accent-pink-soft-foreground',
  },
  poor: {
    label: 'Cần hỗ trợ',
    range: 'dưới 50%',
    className: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
}

// Fewer answers than this are shown without a level color.
export const MIN_LEVEL_ANSWERS = 10

export function accuracyLevel(percent: number): AccuracyLevel {
  if (percent >= 80) return 'good'
  if (percent >= 65) return 'fair'
  return percent >= 50 ? 'weak' : 'poor'
}
