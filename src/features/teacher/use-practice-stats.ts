import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

export type { PracticeAttemptRow }

export type PracticeWeakQuestion = {
  question_no: number
  part: number
  times_answered: number
  times_wrong: number
}

export const NOT_YOURS = 'Học viên này không thuộc lớp của bạn.'

export function translateOwnershipError(
  error: { message: string },
  notYoursMessage: string = NOT_YOURS,
): string {
  if (error.message.includes('not yours')) return notYoursMessage
  if (error.message.includes('not authenticated')) {
    return 'Phiên đăng nhập đã hết hạn, tải lại trang.'
  }
  return error.message
}
