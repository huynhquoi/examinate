/**
 * Trạng thái một link lớp + gợi ý `max_uses`. HÀM THUẦN — không import gì.
 *
 * Tách khỏi hook cùng lý do như `attempt-row.ts`: suite chạy bằng `tsx` từ Node
 * (`verify:link-status`) không kéo được `@/lib/supabase-client` — alias `@` không có
 * trong tsconfig của `scripts/`, và module đó ném lỗi lúc import nếu thiếu biến môi
 * trường Vite.
 */

export type LinkRow = {
  id: string
  /** Thứ nằm trong URL học sinh nhận: `${origin}/j/${slug}`. */
  slug: string
  label: string | null
  /** Khác NULL = chỉ học sinh lớp đó join được. */
  class_label: string | null
  expires_at: string
  max_uses: number
  uses: number
  /**
   * Khác NULL = đang bị CHẶN. Link không vào được, bài đang làm vẫn sống.
   *
   * Cột vẫn tên `revoked_at` (không đổi schema), nhưng UI gọi là "chặn" vì nó ĐẢO
   * ĐƯỢC: `useReopenLink` đặt lại NULL. "Rút" nghe như một chiều, và một chiều là lý
   * do GV mất luôn cái URL đã phát cho lớp.
   */
  revoked_at: string | null
  created_at: string
}

export type LinkState = 'usable' | 'revoked' | 'expired' | 'full'

/**
 * THỨ TỰ ƯU TIÊN CÓ CHỦ ĐÍCH: chặn → hết hạn → hết lượt.
 *
 * Một link vừa bị chặn vừa hết hạn phải hiện "Đã chặn", vì đó là việc GV đã LÀM — nói
 * "hết hạn" là mô tả một sự thật ít liên quan hơn. (Nút "Mở lại" xử lý cả hai cùng lúc
 * nên GV không phải bấm hai lần, xem `useReopenLink`.)
 *
 * `full` xếp cuối vì nó là trạng thái duy nhất còn cứu được mà không cần link mới:
 * em đã join vẫn vào lại được (RPC kiểm cap SAU khi kiểm resume).
 */
export function linkState(l: LinkRow, now: number): LinkState {
  if (l.revoked_at !== null) return 'revoked'
  if (Date.parse(l.expires_at) <= now) return 'expired'
  if (l.uses >= l.max_uses) return 'full'
  return 'usable'
}

/** Chỉ link `usable` mới đáng copy đi phát. */
export const isUsable = (l: LinkRow, now: number) => linkState(l, now) === 'usable'

export const LINK_STATE_LABEL: Record<LinkState, string> = {
  usable: 'Dùng được',
  revoked: 'Đã chặn',
  expired: 'Hết hạn',
  full: 'Hết lượt',
}

/**
 * Mở lại được không — tức là gỡ chặn + gia hạn có THẬT SỰ làm link dùng được lại.
 *
 * `full` thì KHÔNG: hết lượt là hết lượt, gia hạn bao lâu cũng không thêm một lượt nào.
 * Nút "Mở lại" phải tắt ở đó, bằng không nó hứa một việc nó không làm được — GV bấm,
 * thấy trạng thái vẫn "Hết lượt", và không hiểu tại sao.
 */
export const canReopen = (l: LinkRow) => l.uses < l.max_uses

/** Trần của cột `max_uses` (CHECK `between 1 and 200` ở DB). */
export const MAX_USES_CEILING = 200

/**
 * Số lượt gợi ý cho một link: đúng bằng số em sẽ dùng được nó.
 *
 * Lỗi thường gặp nhất khi tự gõ cap là đặt NHỎ HƠN lớp, và nó chỉ lộ ra lúc em cuối
 * cùng bị chặn — giữa buổi thi. Dữ liệu đã nằm sẵn ở trang này (`useStudents`), nên
 * tự điền chặn đúng lỗi đó mà không lấy đi quyền quyết định của GV.
 *
 * `classLabel === null` = link cho cả roster.
 *
 * Học sinh CHƯA GÁN LỚP (`class_label` null) KHÔNG được đếm vào một link gán lớp —
 * khớp đúng hành vi của RPC, nơi `s.class_label = link.class_label` không bao giờ
 * đúng với NULL. Hai bên lệch nhau là cap nói một con số mà DB cho một con số khác.
 */
export function suggestMaxUses(
  students: readonly { class_label: string | null }[],
  classLabel: string | null,
): number {
  const n =
    classLabel === null
      ? students.length
      : students.filter((s) => s.class_label === classLabel).length

  // Kẹp về [1, 200]: `max_uses` có CHECK ở DB, nên trả 0 cho một lớp rỗng là dựng
  // sẵn một request chắc chắn lỗi.
  return Math.min(MAX_USES_CEILING, Math.max(1, n))
}

/** Danh sách lớp có thật trong roster, để GV chọn thay vì gõ tay. */
export function classLabels(students: readonly { class_label: string | null }[]): string[] {
  const set = new Set<string>()
  for (const s of students) {
    if (s.class_label !== null && s.class_label.trim() !== '') set.add(s.class_label)
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'vi'))
}
