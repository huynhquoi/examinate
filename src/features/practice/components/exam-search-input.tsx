/**
 * Ô tìm đề theo tiêu đề (phase 02) — debounce 300ms Ở NƠI GỌI (`routes/practice.tsx`),
 * KHÔNG debounce ở đây: component này chỉ hiện giá trị và báo mỗi lần gõ, nơi gọi mới
 * biết khi nào cần đổi `page` về 1 hay không (đổi tag/q → page 1, phase 02 Key Insight #4).
 */
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

type Props = {
  value: string
  onChange: (value: string) => void
}

export function ExamSearchInput({ value, onChange }: Props) {
  return (
    <div className="relative w-full max-w-xs">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Tìm theo tên đề…"
        maxLength={100}
        className="pl-9"
        aria-label="Tìm đề theo tên"
      />
    </div>
  )
}
