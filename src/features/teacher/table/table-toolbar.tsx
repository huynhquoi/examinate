import { useEffect, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { SEARCH_MAX_LENGTH } from './table-params'

const SEARCH_DELAY_MS = 300

type Props = {
  searchLabel: string
  query: string
  onSearch: (query: string) => void
  children?: ReactNode
}

export function TableToolbar({ searchLabel, query, onSearch, children }: Props) {
  const [draft, setDraft] = useState(query)
  const [sent, setSent] = useState(query)
  const [seen, setSeen] = useState(query)

  // Follow Back/Forward, but not the echo of our own search: that would drop letters typed since.
  if (query !== seen) {
    setSeen(query)
    if (query !== sent) {
      setSent(query)
      setDraft(query)
    }
  }

  useEffect(() => {
    const next = draft.trim()
    if (next === query) return
    const timer = window.setTimeout(() => {
      setSent(next)
      onSearch(next)
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [draft, query, onSearch])

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-sm">
        <Search aria-hidden className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          maxLength={SEARCH_MAX_LENGTH}
          className="pl-9"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      {children}
    </div>
  )
}
