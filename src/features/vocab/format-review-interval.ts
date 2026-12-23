const oneDecimal = (n: number): string => {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',')
}

// Each unit is checked after rounding, so 59.6 minutes reads "1 giờ", never "60 phút".
export function formatReviewInterval(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes} phút`
  const hours = Math.round(seconds / 3600)
  if (hours < 24) return `${hours} giờ`
  const days = Math.round(seconds / 86_400)
  if (days < 30) return `${days} ngày`
  const months = Math.round((days / 30) * 10) / 10
  if (months < 12) return `${oneDecimal(months)} tháng`
  return `${oneDecimal(days / 365)} năm`
}
