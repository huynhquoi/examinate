export const MAX_VND = 1_000_000_000

const VND = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
// Dots or spaces are accepted only as thousands separators: "1.5" is not 15.
const PLAIN_OR_GROUPED = /^(?:\d+|\d{1,3}(?:[.\s]\d{3})+)$/

export const formatVnd = (amount: number) => `${VND.format(amount)} đ`

export function parseVnd(text: string): number | null {
  const value = text.trim()
  if (!PLAIN_OR_GROUPED.test(value)) return null
  const amount = Number(value.replace(/[.\s]/g, ''))
  return amount <= MAX_VND ? amount : null
}
