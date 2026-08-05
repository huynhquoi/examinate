/**
 * Tạo một link lớp: nhãn · lớp · hạn · số lượt.
 *
 * `max_uses` TỰ ĐIỀN theo lớp đã chọn, và GV sửa được. Lỗi thường gặp nhất khi tự gõ
 * cap là đặt nhỏ hơn lớp, và nó chỉ lộ ra lúc em cuối cùng bị chặn — giữa buổi thi.
 * Dữ liệu đã nằm sẵn ở trang này (`useStudents`), nên tự điền chặn đúng lỗi đó mà
 * không lấy đi quyền quyết định.
 */
import { useState } from 'react'
import { cn } from '@/lib/utils'
import {
  classLabels,
  MAX_USES_CEILING,
  suggestMaxUses,
} from '../exam-link-status'
import type { Student } from '../use-students'
import { EXPIRY_PRESETS, type CreateLinkInput } from '../use-exam-links'

type Props = {
  students: Student[]
  pending: boolean
  onCreate: (input: CreateLinkInput) => void
}

const FIELD =
  'border-border rounded-lg border bg-transparent px-3 py-2 text-sm focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none'

export function CreateLinkForm({ students, pending, onCreate }: Props) {
  const classes = classLabels(students)

  const [label, setLabel] = useState('')
  const [classLabel, setClassLabel] = useState<string | null>(null)
  const [hours, setHours] = useState<number>(EXPIRY_PRESETS[0].hours)

  /**
   * `null` = GV chưa gõ tay, dùng số gợi ý. Giữ riêng thay vì đồng bộ hai chiều: nếu
   * ghi số gợi ý vào state ngay thì đổi lớp sau đó không cập nhật được nữa mà không
   * ghi đè mất con số GV đã gõ.
   */
  const [maxUsesTyped, setMaxUsesTyped] = useState<number | null>(null)
  const suggested = suggestMaxUses(students, classLabel)
  const maxUses = maxUsesTyped ?? suggested

  const submit = () => {
    const trimmed = label.trim()
    onCreate({
      label: trimmed === '' ? null : trimmed,
      classLabel,
      hours,
      maxUses,
    })
    setLabel('')
    setMaxUsesTyped(null)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="border-border bg-card space-y-3 rounded-xl border p-4"
    >
      <div>
        <h2 className="text-sm font-semibold">Tạo link cho lớp</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Một link cho cả lớp. Học sinh mở link, nhập họ tên, là vào bài.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs font-medium">Tên link (tuỳ chọn)</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Buổi chiều 5/8"
            maxLength={80}
            className={cn(FIELD, 'w-44')}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-xs font-medium">Lớp</span>
          <select
            value={classLabel ?? ''}
            onChange={(e) => setClassLabel(e.target.value === '' ? null : e.target.value)}
            className={FIELD}
          >
            <option value="">Cả danh sách</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-xs font-medium">Hết hạn sau</span>
          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className={FIELD}
          >
            {EXPIRY_PRESETS.map((p) => (
              <option key={p.hours} value={p.hours}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-xs font-medium">Số lượt</span>
          <input
            type="number"
            min={1}
            max={MAX_USES_CEILING}
            value={maxUses}
            onChange={(e) => {
              const n = Number(e.target.value)
              setMaxUsesTyped(Number.isFinite(n) && n > 0 ? n : null)
            }}
            className={cn(FIELD, 'w-24')}
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {pending ? 'Đang tạo…' : 'Tạo link'}
        </button>
      </div>

      <p className="text-muted-foreground text-xs">
        {maxUsesTyped === null ? (
          <>
            Số lượt tự điền theo {classLabel === null ? 'cả danh sách' : `lớp ${classLabel}`} (
            {suggested} em) — sửa được.
          </>
        ) : (
          <>
            Đang dùng số bạn gõ ({maxUsesTyped}). Gợi ý theo danh sách là {suggested}.
          </>
        )}{' '}
        Hết hạn chỉ chặn việc VÀO. Em nào đã bắt đầu thì vẫn làm hết giờ của mình.
      </p>
    </form>
  )
}
