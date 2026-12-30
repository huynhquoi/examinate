// Dates stay YYYY-MM-DD strings: a Date object would shift the day by the reader's time zone.
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-')
  return `${date}/${month}/${year}`
}

export function classDatesLabel(startsOn: string | null, endsOn: string | null): string | null {
  if (startsOn !== null && endsOn !== null) return `Từ ${formatDay(startsOn)} đến ${formatDay(endsOn)}`
  if (startsOn !== null) return `Từ ${formatDay(startsOn)}`
  if (endsOn !== null) return `Đến ${formatDay(endsOn)}`
  return null
}
