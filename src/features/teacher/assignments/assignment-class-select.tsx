import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { useClassOptions } from '../people/use-people'

type Props = { value: string; disabled: boolean; onChange: (id: string) => void }

// Admin only: the class labels carry teacher names, which a teacher may not list.
export function AssignmentClassSelect({ value, disabled, onChange }: Props) {
  const { options, error } = useClassOptions()
  return (
    <div className="space-y-1.5">
      <Label htmlFor="assignment-class">Lớp</Label>
      <select
        id="assignment-class"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={options === undefined || disabled}
        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
      >
        <option value="">Chọn lớp</option>
        {(options ?? []).filter((c) => !c.ended).map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <ErrorNote error={error} fallback="Không tải được danh sách lớp." />
    </div>
  )
}
