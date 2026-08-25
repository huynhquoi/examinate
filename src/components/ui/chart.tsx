/**
 * Primitive dùng chung cho MỌI chart trong app — khuôn shadcn/ui chart, bọc Recharts.
 *
 * File DUY NHẤT trong `src/components/ui/` được phép import `recharts` trực tiếp
 * (Phase 07, dataviz skill). Component chart cụ thể (GV lẫn học sinh) dùng lại qua
 * đây, không tự import `recharts` riêng lẻ.
 *
 * TRUNG LẬP theo đúng tiền lệ `tab-bar.tsx`/`practice-history-table.tsx`: KHÔNG
 * import bất cứ gì từ `src/features/teacher/` hay `@tanstack/react-query` — bắt
 * buộc để `scripts/verify-student-bundle.ts` xanh (CLAUDE.md §7), vì component
 * chart phía học sinh (`practice-score-trend-chart.tsx`) cũng dùng file này.
 * Recharts tự nó không phụ thuộc react-query (đã đo bằng `npm ls`, không giả định).
 */
import * as React from 'react'
import { ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts'
import { cn } from '@/lib/utils'

/** Mỗi khoá là một `dataKey` trong dữ liệu chart — sinh CSS var `--color-<key>`. */
export type ChartConfig = Record<string, { label: string; color: string }>

/**
 * `<style>` cô lập theo `data-chart` id: map `--color-<key>` sang giá trị thật
 * (`config[key].color`, luôn là `var(--chart-N)` — không hex tự chọn, xem index.css).
 * Nhiều chart trên cùng trang không đè token của nhau vì mỗi chart một id riêng.
 */
function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const vars = Object.entries(config)
    .map(([key, cfg]) => `--color-${key}: ${cfg.color};`)
    .join(' ')
  if (!vars) return null
  return <style dangerouslySetInnerHTML={{ __html: `[data-chart="${id}"] { ${vars} }` }} />
}

/**
 * Khung chart dùng chung — Recharts `ResponsiveContainer` cần phần tử tổ tiên có
 * chiều cao XÁC ĐỊNH (không phải `auto`), nên caller LUÔN phải truyền chiều cao qua
 * `className`/`style` (không có default áp đặt — mỗi chart cụ thể cần cỡ khác nhau).
 */
export function ChartContainer({
  config,
  className,
  children,
  ...props
}: React.ComponentProps<'div'> & { config: ChartConfig; children: React.ReactElement }) {
  const reactId = React.useId().replace(/:/g, '')
  const chartId = `chart-${reactId}`

  return (
    <div data-slot="chart" data-chart={chartId} className={cn('text-sm', className)} {...props}>
      <ChartStyle id={chartId} config={config} />
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

/** Re-export trần — mỗi chart cụ thể gắn `content={<ChartTooltipContent .../>}`. */
export const ChartTooltip = RechartsTooltip

export type ChartTooltipPayloadItem = {
  dataKey?: string | number
  name?: string | number
  value?: number | string
  color?: string
  /** Dòng dữ liệu GỐC — luôn là object do chính chart tự dựng (an toàn để ép kiểu
   * cụ thể ở nơi gọi, không phải input ngoài không kiểm soát được). */
  payload: Record<string, unknown>
}

/**
 * Khung hộp tooltip dùng chung (viền/nền/bóng) — NỘI DUNG do từng chart tự quyết
 * qua `renderRows` (mỗi chart một hình dạng dữ liệu khác nhau: tỉ lệ sai, số lượt,
 * % câu đúng...). Tooltip CHỈ bổ sung — mọi số ở đây đều đọc lại được từ bảng kề
 * bên (dataviz skill, interaction.md: "tooltips enhance, they never gate").
 */
export function ChartTooltipContent({
  active,
  payload,
  label,
  renderRows,
}: {
  active?: boolean
  payload?: ChartTooltipPayloadItem[]
  label?: string | number
  renderRows: (
    payload: ChartTooltipPayloadItem[],
    label: string | number | undefined,
  ) => React.ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="border-border bg-popover text-popover-foreground min-w-36 rounded-lg border p-2.5 shadow-md">
      {renderRows(payload, label)}
    </div>
  )
}

/** Dòng giá trị trong tooltip — "line key" (vạch màu ngắn), không phải ô vuông đặc
 * (dataviz skill, interaction.md: "Line keys, not boxes"). Giá trị đứng trước, tên
 * chuỗi đứng sau — người đọc đã bấm đúng cột, cần con số hơn cần nhắc lại tên. */
export function ChartTooltipRow({
  color,
  label,
  value,
}: {
  color: string
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="h-2.5 w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto font-semibold tabular-nums">{value}</span>
    </div>
  )
}

export function ChartTooltipLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-foreground mb-1.5 font-medium">{children}</p>
}
