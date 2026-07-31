/**
 * Dán danh sách học sinh từ text. HÀM THUẦN.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Lớp 30 em. Nhập tay từng em qua form là 30 lần điền + 30 lần bấm lưu, và GV sẽ
 * làm việc đó lại mỗi khoá. Danh sách lớp thì luôn đã có sẵn ở dạng text (Excel,
 * Zalo, sổ điểm) — chỉ cần dán.
 *
 * Tách thành hàm thuần để test được cả biên: dòng rỗng, thừa dấu phẩy, tên trùng,
 * dấu tiếng Việt. Đây là chỗ dữ liệu NGƯỜI gõ đi vào hệ thống, nên nó bẩn theo mặc
 * định — và một hàng sai ở đây là một học sinh không nhận được link.
 */

export type ParsedStudent = {
  fullName: string
  studentCode: string | null
  classLabel: string | null
  /** Số dòng trong text gốc (1-based) — để báo lỗi chỉ đúng chỗ. */
  line: number
}

export type ParseIssue = {
  line: number
  message: string
  /** Nội dung dòng, để GV nhận ra ngay mình gõ gì. */
  raw: string
}

export type ParseResult = {
  students: ParsedStudent[]
  issues: ParseIssue[]
}

/** Trần số dòng một lần dán. Lớp đóng ~30 em; 500 là dán nhầm cả file. */
const MAX_LINES = 500

/**
 * Mỗi dòng: `Họ tên` · `Họ tên, mã HS` · `Họ tên, mã HS, lớp`.
 *
 * Chấp nhận cả TAB làm dấu phân cách: dán trực tiếp từ Excel ra là tab, không phải
 * phẩy. Bắt GV phải đổi sang phẩy trước khi dán là bắt họ làm việc của máy.
 *
 * Dòng rỗng bị bỏ IM LẶNG (không phải issue): dán từ Excel hay có dòng trống ở cuối,
 * báo lỗi cho chuyện đó chỉ làm nhiễu.
 */
export function parseStudentLines(text: string): ParseResult {
  const students: ParsedStudent[] = []
  const issues: ParseIssue[] = []
  const seen = new Map<string, number>()

  const lines = text.split(/\r?\n/)
  if (lines.length > MAX_LINES) {
    return {
      students: [],
      issues: [
        {
          line: 0,
          message: `Quá ${MAX_LINES} dòng (${lines.length}). Có phải dán nhầm cả file?`,
          raw: '',
        },
      ],
    }
  }

  lines.forEach((rawLine, index) => {
    const line = index + 1
    const trimmed = rawLine.trim()
    if (trimmed === '') return // dòng trống: bỏ im lặng

    const parts = trimmed.split(/[,\t]/).map((p) => p.trim())
    const fullName = parts[0] ?? ''

    if (fullName === '') {
      issues.push({ line, message: 'Thiếu họ tên (dòng bắt đầu bằng dấu phẩy?)', raw: trimmed })
      return
    }
    if (parts.length > 3) {
      issues.push({
        line,
        message: `Quá 3 cột. Định dạng: Họ tên, mã HS, lớp`,
        raw: trimmed,
      })
      return
    }

    // Trùng tên trong CÙNG một lần dán → gần như chắc chắn là dán đôi.
    // Cảnh báo chứ không chặn: lớp có thể có hai em cùng tên thật, và GV là người
    // biết điều đó, không phải hàm này.
    const key = fullName.toLocaleLowerCase('vi')
    const first = seen.get(key)
    if (first !== undefined) {
      issues.push({ line, message: `Trùng tên với dòng ${first}`, raw: trimmed })
    } else {
      seen.set(key, line)
    }

    students.push({
      fullName,
      // Chuỗi rỗng → null, không phải '': cột nullable ở DB, và '' làm mọi phép so
      // sánh sau này phải xử lý hai dạng "không có".
      studentCode: parts[1] ? parts[1] : null,
      classLabel: parts[2] ? parts[2] : null,
      line,
    })
  })

  return { students, issues }
}
