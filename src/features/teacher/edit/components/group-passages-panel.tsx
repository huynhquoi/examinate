/**
 * Đoạn văn (Part 6/7) và transcript (Part 1–4) của một nhóm.
 *
 * ─── LUÔN HIỆN BA Ô PASSAGE ────────────────────────────────────────────────
 *
 * Part 7 có bài double/triple passage. Hiện đủ ba ô thì GV thấy ngay chỗ để thêm,
 * không phải đi tìm nút "+". Ô rỗng ở CUỐI bị cắt lúc chuẩn hoá (`normalizeGroup`),
 * nên ba ô trống vẫn lưu thành mảng rỗng — không có đoạn văn ma nào vào DB.
 *
 * ─── TRANSCRIPT CHỈ CÓ NGHĨA Ở PART 1–4 ────────────────────────────────────
 *
 * Nó là lời của băng. Part 5–7 không có băng nên không render — cột vẫn nullable ở
 * DB, chỉ là không có gì để điền.
 */
import type { EditableGroup } from '../edit-types'

const FIELD =
  'border-border bg-background w-full rounded-lg border px-2.5 py-1.5 text-sm ' +
  'disabled:bg-muted disabled:text-muted-foreground'

const PASSAGE_SLOTS = 3

type Props = {
  group: EditableGroup
  disabled: boolean
  onChange: (next: EditableGroup) => void
}

export function GroupPassagesPanel({ group, disabled, onChange }: Props) {
  const setPassage = (index: number, value: string) => {
    const next = Array.from(
      { length: PASSAGE_SLOTS },
      (_, i) => (i === index ? value : (group.passages[i] ?? '')),
    )
    onChange({ ...group, passages: next })
  }

  const isListening = group.part >= 1 && group.part <= 4

  return (
    <div className="space-y-2">
      {Array.from({ length: PASSAGE_SLOTS }, (_, i) => (
        <textarea
          key={i}
          value={group.passages[i] ?? ''}
          onChange={(e) => setPassage(i, e.target.value)}
          disabled={disabled}
          rows={i === 0 ? 4 : 2}
          placeholder={`Đoạn văn ${i + 1}${i === 0 ? '' : ' (để trống nếu không có)'}`}
          className={FIELD}
          aria-label={`Đoạn văn ${i + 1}`}
        />
      ))}

      {isListening && (
        <textarea
          value={group.transcript ?? ''}
          onChange={(e) => onChange({ ...group, transcript: e.target.value })}
          disabled={disabled}
          rows={3}
          placeholder="Transcript — lời của băng, chỉ lộ khi giáo viên mở phần xem lại"
          className={FIELD}
          aria-label="Transcript"
        />
      )}
    </div>
  )
}
