import { attemptScoreText } from '@/features/practice/exam-progress'
import type { HomeLatestAttempt } from './student-home-api'

export type WelcomeAction = { text: string; cta: string; to: string }

function scopeLabel(a: HomeLatestAttempt): string {
  return a.scope === 'full' ? 'Full test' : `Part ${(a.parts ?? []).join(', ')}`
}

export function describeWelcomeAction(latest: HomeLatestAttempt | null): WelcomeAction {
  if (latest === null) {
    return { text: 'Hôm nay luyện đề nào? Chọn một đề để bắt đầu nhé.', cta: 'Chọn đề', to: '/practice' }
  }
  const where = `${latest.exam_title} · ${scopeLabel(latest)}`
  if (latest.submitted_at === null) {
    return { text: `Bạn đang làm dở ${where}.`, cta: 'Mở lại đề', to: `/practice/${latest.exam_id}` }
  }
  const text = `Lần gần nhất: ${where} — ${attemptScoreText(latest)}.`
  // A hidden exam can't start new attempts, but its submitted attempts stay reviewable.
  return latest.exam_hidden
    ? { text, cta: 'Xem lại bài', to: `/history/${latest.attempt_id}` }
    : { text, cta: 'Luyện tiếp', to: `/practice/${latest.exam_id}` }
}
