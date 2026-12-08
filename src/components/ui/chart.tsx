import * as React from 'react'
import { ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts'
import { cn } from '@/lib/utils'

export type ChartConfig = Record<string, { label: string; color: string }>

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const vars = Object.entries(config)
    .map(([key, cfg]) => `--color-${key}: ${cfg.color};`)
    .join(' ')
  if (!vars) return null
  return <style dangerouslySetInnerHTML={{ __html: `[data-chart="${id}"] { ${vars} }` }} />
}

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

export const ChartTooltip = RechartsTooltip

export type ChartTooltipPayloadItem = {
  dataKey?: string | number
  name?: string | number
  value?: number | string
  color?: string
  payload: Record<string, unknown>
}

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
