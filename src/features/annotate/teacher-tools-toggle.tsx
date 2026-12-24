import { PencilRuler } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Props = { open: boolean; onToggle: () => void }

export function TeacherToolsToggle({ open, onToggle }: Props) {
  return (
    <Button type="button" variant={open ? 'default' : 'outline'} size="sm" aria-pressed={open} onClick={onToggle}>
      <PencilRuler />
      Công cụ giáo viên
    </Button>
  )
}
