import type { LucideIcon } from 'lucide-react'

export type StatTile = { label: string; icon: LucideIcon; value: string; note: string }

export function StatTiles({ tiles }: { tiles: StatTile[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {tiles.map(({ label, icon: Icon, value, note }) => (
        <li key={label} className="border-border bg-card min-w-0 rounded-xl border-[1.5px] p-4 sm:p-5">
          <span className="flex items-center gap-2">
            <span className="bg-primary-soft text-primary-soft-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 grow text-sm font-medium">{label}</span>
          </span>
          <span className="mt-3 block text-3xl font-bold tabular-nums">{value}</span>
          <span className="text-muted-foreground block text-xs leading-5">{note}</span>
        </li>
      ))}
    </ul>
  )
}
