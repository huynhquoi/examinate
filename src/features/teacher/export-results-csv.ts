/**
 * Xuất bảng điểm ra CSV. HÀM THUẦN — không chạm DOM, để test được từ Node.
 *
 * ─── UTF-8 BOM LÀ BẮT BUỘC ──────────────────────────────────────────────────
 *
 * Excel trên Windows đọc CSV không có BOM bằng code page của hệ thống, nên
 * "Nguyễn Văn A" ra thành "Nguyá»…n VÄƒn A". GV sẽ nghĩ app xuất sai và gõ lại 30
 * dòng bằng tay. Ba byte `EF BB BF` ở đầu file sửa hẳn chuyện đó.
 *
 * ─── DẤU PHẨY VÀ DẤU NHÁY TRONG TÊN ────────────────────────────────────────
 *
 * Tên lớp kiểu `TOEIC-01, ca sáng` mà không escape là lệch hết cột từ đó trở đi.
 * Luật RFC 4180: bọc trong nháy kép, và nháy kép bên trong thì gấp đôi.
 */
import type { AttemptRow } from './attempt-row'

const HEADER = [
  'Họ tên',
  'Mã HS',
  'Lớp',
  'Trạng thái',
  'Raw Listening',
  'Raw Reading',
  'Scaled Listening',
  'Scaled Reading',
  'Tổng',
  'Nộp lúc',
] as const

/** RFC 4180. Bọc khi có phẩy, nháy, hoặc xuống dòng. */
function cell(value: string | number | null): string {
  if (value === null) return ''
  const s = String(value)
  if (!/[",\n\r]/.test(s)) return s
  return `"${s.replace(/"/g, '""')}"`
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Chưa mở link',
  in_progress: 'Đang làm',
  submitted: 'Đã nộp',
  expired: 'Hết hạn',
}

/**
 * Thời điểm ISO → `dd/mm/yyyy hh:mm` theo giờ máy GV.
 *
 * KHÔNG xuất ISO thô: Excel tự hiểu `2026-07-31T14:03:00Z` thành một con số serial
 * hoặc để nguyên chuỗi tuỳ locale, và cả hai đều không đọc được.
 */
function localTime(iso: string | null): string {
  if (iso === null) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function buildResultsCsv(rows: AttemptRow[]): string {
  const lines = [
    HEADER.join(','),
    ...rows.map((a) =>
      [
        cell(a.student?.full_name ?? null),
        cell(a.student?.student_code ?? null),
        cell(a.student?.class_label ?? null),
        cell(STATUS_LABEL[a.status] ?? a.status),
        cell(a.raw_listening),
        cell(a.raw_reading),
        cell(a.scaled_listening),
        cell(a.scaled_reading),
        cell(a.total_score),
        cell(localTime(a.submitted_at)),
      ].join(','),
    ),
  ]
  // BOM viết bằng escape, KHÔNG dán ký tự thật: ký tự U+FEFF trong source là vô
  // hình, `no-irregular-whitespace` báo lỗi, và người đọc diff không thấy nó ở đâu.
  const BOM = '\uFEFF'
  // CRLF: Excel cũ trên Windows không tách dòng với LF trần.
  return `${BOM}${lines.join('\r\n')}\r\n`
}

/** Tên file có ngày, để GV không ghi đè bảng điểm buổi trước. */
export function resultsCsvFileName(examTitle: string, now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`
  // Bỏ ký tự không hợp lệ trong tên file trên cả ba hệ điều hành.
  const safe = examTitle.replace(/[/\\?%*:|"<>]/g, '-').trim().slice(0, 60)
  return `diem-${safe}-${stamp}.csv`
}
