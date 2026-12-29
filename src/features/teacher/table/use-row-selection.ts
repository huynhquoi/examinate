import { useState } from 'react'

const NONE: ReadonlySet<string> = new Set()

// `scope` names the list on screen (search, filters, sort, page): another list starts with nothing selected.
export function useRowSelection(selectableIds: readonly string[], scope: string) {
  const [stored, setStored] = useState({ scope, ids: NONE })
  // Dropped for good, not just hidden: coming back to a list must not bring old ticks back.
  if (stored.scope !== scope) setStored({ scope, ids: NONE })
  const kept = stored.scope === scope ? stored.ids : NONE
  // A row that left the list must not stay selected out of sight.
  const selected: ReadonlySet<string> = new Set(selectableIds.filter((id) => kept.has(id)))
  const allSelected = selectableIds.length > 0 && selected.size === selectableIds.length

  const store = (ids: ReadonlySet<string>) => setStored({ scope, ids })

  return {
    selected,
    allSelected,
    toggle: (id: string) => {
      const next = new Set(selected)
      if (!next.delete(id)) next.add(id)
      store(next)
    },
    toggleAll: () => store(allSelected ? NONE : new Set(selectableIds)),
    clear: () => store(NONE),
  }
}

export type RowSelection = ReturnType<typeof useRowSelection>
