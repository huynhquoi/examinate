import { Banknote, CircleAlert, ReceiptText } from 'lucide-react'
import { formatVnd } from './format-vnd'
import type { TuitionTotals } from './use-class-tuition'

export function TuitionTotalsTiles({ totals }: { totals: TuitionTotals }) {
  const unset = totals.member_count > 0 && totals.unset_count === totals.member_count
  const tiles = [
    { label: 'Phải thu', icon: ReceiptText, value: unset ? null : totals.due, note: `${totals.member_count} học viên trong lớp` },
    { label: 'Đã thu', icon: Banknote, value: totals.collected, note: 'Đã trừ các khoản hoàn' },
    {
      label: 'Còn nợ',
      icon: CircleAlert,
      value: unset ? null : totals.outstanding,
      note: unset ? 'Chưa có mức học phí để tính' : totals.debtor_count > 0 ? `${totals.debtor_count} học viên chưa đóng đủ` : 'Không ai còn nợ',
    },
  ]
  return (
    <div className="space-y-2">
      <ul className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {tiles.map(({ label, icon: Icon, value, note }) => (
          <li key={label} className="border-border bg-card min-w-0 rounded-xl border-[1.5px] p-4">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Icon aria-hidden className="text-primary size-5 shrink-0" />
              {label}
            </span>
            <span className="mt-2 block text-xl font-bold break-words tabular-nums lg:text-2xl">{value === null ? 'Chưa đặt' : formatVnd(value)}</span>
            <span className="text-muted-foreground block text-xs leading-5">{note}</span>
          </li>
        ))}
      </ul>
      {totals.overpaid !== 0 && (
        <p className="text-sm">
          Đóng thừa: <strong className="tabular-nums">{formatVnd(totals.overpaid)}</strong>
        </p>
      )}
      {totals.left_net !== 0 && (
        <p className="text-sm">
          Đã thu từ em đã rời lớp: <strong className="tabular-nums">{formatVnd(totals.left_net)}</strong>
        </p>
      )}
    </div>
  )
}
