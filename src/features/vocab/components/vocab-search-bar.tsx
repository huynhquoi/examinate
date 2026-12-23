import { useEffect, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const SEARCH_DEBOUNCE_MS = 300

type Props = {
  query: string
  onQueryChange: (q: string) => void
  onAdd: () => void
}

export function VocabSearchBar({ query, onQueryChange, onAdd }: Props) {
  const [input, setInput] = useState(query)

  // Only an outside change of the query (e.g. "Xem thẻ đã có") resets the box; typing keeps its trailing space.
  useEffect(() => setInput((cur) => (cur.trim() === query ? cur : query)), [query])
  useEffect(() => {
    if (input.trim() === query) return
    const timer = window.setTimeout(() => onQueryChange(input.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [input, query, onQueryChange])

  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tìm từ trong sổ"
          aria-label="Tìm từ"
          className="pl-8"
        />
      </div>
      <Button type="button" onClick={onAdd}>
        <Plus />
        Thêm từ
      </Button>
    </div>
  )
}
