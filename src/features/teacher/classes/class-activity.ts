const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export const isInactive = (lastActivityAt: string | null) =>
  lastActivityAt === null || Date.now() - new Date(lastActivityAt).getTime() > WEEK_MS
