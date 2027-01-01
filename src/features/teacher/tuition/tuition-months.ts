const MONTHS_SHOWN = 12

// First day of the oldest month shown, so the range ends with the current month.
export function monthsRange(today: string): { from: string; to: string } {
  const index = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - MONTHS_SHOWN
  return { from: `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`, to: today }
}

export const monthLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`
