import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { periodProblem } from './report-draft-form'

type Props = { from: string; to: string; disabled: boolean; onChange: (from: string, to: string) => void }

export function PeriodFields({ from, to, disabled, onChange }: Props) {
  const problem = periodProblem(from, to)
  const bounds = { type: 'date', min: '2000-01-01', max: '2100-12-31', disabled } as const

  return (
    <div className="space-y-1.5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="report-from">Từ ngày</Label>
          <Input id="report-from" {...bounds} value={from} onChange={(e) => onChange(e.target.value, to)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-to">Đến hết ngày</Label>
          <Input id="report-to" {...bounds} value={to} aria-invalid={problem !== null} onChange={(e) => onChange(from, e.target.value)} />
        </div>
      </div>
      {problem && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
    </div>
  )
}
