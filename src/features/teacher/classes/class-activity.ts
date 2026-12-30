const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export const isInactive = (lastActivityAt: string | null) =>
  lastActivityAt === null || Date.now() - new Date(lastActivityAt).getTime() > WEEK_MS

export function activityBadge(lastActivityAt: string | null): { label: string; variant: 'success' | 'reading' | 'muted' } {
  if (lastActivityAt === null) return { label: 'Chưa học', variant: 'muted' }
  return isInactive(lastActivityAt) ? { label: 'Ít hoạt động', variant: 'reading' } : { label: 'Hoạt động', variant: 'success' }
}
