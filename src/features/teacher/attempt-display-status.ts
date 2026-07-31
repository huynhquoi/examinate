/**
 * Trạng thái lượt thi để HIỂN THỊ. HÀM THUẦN.
 *
 * ─── VÌ SAO PHẢI SUY RA, KHÔNG ĐỌC THẲNG `status` ───────────────────────────
 *
 * Cột `status` trong DB KHÔNG tự đổi thành `expired` khi quá `expires_at`: không có
 * ai chạy `UPDATE` cho việc đó, và cron chỉ chấm những bài quá hạn ĐÃ bắt đầu
 * (`grade_expired_attempts`). Nên một em không kịp mở link sẽ nằm mãi ở `pending`.
 *
 * Đọc thẳng `status` thì bảng theo dõi hiện "Chưa mở link" cho em đó — GV sẽ ngồi
 * chờ một em không bao giờ vào được nữa. Phải phân biệt "chưa mở, còn kịp" với
 * "chưa mở, hết hạn rồi".
 *
 * Tách khỏi component để test được, và để `react-refresh` không cảnh báo file vừa
 * export component vừa export hàm.
 */

/** Chỉ những cột cần cho việc suy trạng thái. */
export type AttemptStatusInput = {
  status: string
  expires_at: string
  listening_started_at: string | null
  reading_started_at: string | null
}

export type StatusTone = 'idle' | 'live' | 'done' | 'dead'

export type DisplayStatus = {
  label: string
  tone: StatusTone
}

export function displayStatus(a: AttemptStatusInput, now = Date.now()): DisplayStatus {
  if (a.status === 'submitted') return { label: 'Đã nộp', tone: 'done' }
  if (a.status === 'expired') return { label: 'Hết hạn', tone: 'dead' }

  if (a.status === 'pending') {
    // Chưa từng bắt đầu → `expires_at` mới là thứ cắt. Đã bắt đầu thì nó không cắt
    // nữa (deadline từng section mới cắt) — xem `computeAttemptState`.
    return new Date(a.expires_at).getTime() < now
      ? { label: 'Hết hạn — chưa mở link', tone: 'dead' }
      : { label: 'Chưa mở link', tone: 'idle' }
  }

  // in_progress: nói rõ đang ở section nào để GV biết còn bao lâu nữa.
  if (a.reading_started_at !== null) return { label: 'Đang làm phần Đọc', tone: 'live' }
  if (a.listening_started_at !== null) return { label: 'Đang nghe', tone: 'live' }
  return { label: 'Đang làm', tone: 'live' }
}
