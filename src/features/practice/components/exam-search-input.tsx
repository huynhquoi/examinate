import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

import { cn } from '@/lib/utils'

type Props = {
  value: string
  onChange: (value: string) => void
  className?: string
  inputClassName?: string
}

export function ExamSearchInput({ value, onChange, className, inputClassName }: Props) {
  return (
    <div className={cn('relative w-full max-w-xs', className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Tìm theo tên đề…"
        maxLength={100}
        className={cn('pl-9', inputClassName)}
        aria-label="Tìm đề theo tên"
      />
    </div>
  )
}
