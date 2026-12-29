import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

export function TabBar({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: string[]
  active: number
  onChange: (index: number) => void
  label?: string
}) {
  const listRef = useRef<HTMLDivElement>(null)

  // scrollIntoView would also move the page vertically, so only the strip itself is scrolled.
  useLayoutEffect(() => {
    const list = listRef.current
    const tab = list?.children[active]
    if (!list || !tab) return
    const reveal = () => {
      const strip = list.getBoundingClientRect()
      const box = tab.getBoundingClientRect()
      if (box.left < strip.left) list.scrollLeft += box.left - strip.left
      else if (box.right > strip.right) list.scrollLeft += box.right - strip.right
    }
    reveal()
    // The web font can arrive after the first layout and widen every tab.
    const observer = new ResizeObserver(reveal)
    observer.observe(list)
    observer.observe(tab)
    return () => observer.disconnect()
  }, [active])

  return (
    <div ref={listRef} role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((label, i) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={i === active}
          onClick={() => onChange(i)}
          className={cn(
            'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg border border-b-0 border-transparent px-3 py-1.5 text-sm font-medium transition-colors pointer-coarse:min-h-11',
            i === active
              ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
              : 'border-border bg-card text-muted-foreground hover:bg-accent',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
