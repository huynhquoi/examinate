import type { EntryKind, PayMethod } from './use-class-tuition'

export const METHOD_LABELS: Record<PayMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản' }
export const KIND_LABELS: Record<EntryKind, string> = { payment: 'Đóng', refund: 'Hoàn' }

export const formatPaidOn = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`
