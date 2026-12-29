const n = (value: number) => value.toLocaleString('vi-VN')

export function BookProgress({ learned, total }: { learned: number; total: number }) {
  const percent = total === 0 ? 0 : Math.min(100, (learned / total) * 100)
  return (
    <div className="space-y-1.5">
      <div
        role="progressbar"
        aria-label="Tiến độ học sổ"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={learned}
        className="bg-muted h-2 overflow-hidden rounded-full"
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-muted-foreground text-sm tabular-nums">
        Đã học {n(learned)}/{n(total)} từ
      </p>
    </div>
  )
}
