export type TuitionAmounts = { due: number | null; net: number; outstanding: number; overpaid: number }

export type TuitionStatus = { label: string; variant: 'success' | 'destructive' | 'listening' | 'muted' }

// Labels only: every number comes from the server.
export function tuitionStatus({ due, net, outstanding, overpaid }: TuitionAmounts): TuitionStatus {
  if (due === null) return { label: 'Chưa đặt', variant: 'muted' }
  if (overpaid > 0) return { label: 'Đóng thừa', variant: 'listening' }
  if (due === 0) return { label: 'Miễn phí', variant: 'muted' }
  if (outstanding === 0) return { label: 'Đã đủ', variant: 'success' }
  return net === 0 ? { label: 'Chưa đóng', variant: 'destructive' } : { label: 'Còn nợ', variant: 'destructive' }
}
