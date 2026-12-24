export type ParsedStudent = {
  fullName: string
  studentCode: string | null
  classLabel: string | null
  email: string | null
  line: number
}

export type ParseIssue = {
  line: number
  message: string
  raw: string
}

export type ParseResult = {
  students: ParsedStudent[]
  issues: ParseIssue[]
}

const MAX_LINES = 500
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parseStudentLines(text: string): ParseResult {
  const students: ParsedStudent[] = []
  const issues: ParseIssue[] = []
  const seen = new Map<string, number>()
  const seenEmails = new Map<string, number>()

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
    if (trimmed === '') return

    const cells = trimmed.split(/[,\t]/).map((p) => p.trim())
    // The email may sit in any column; the remaining cells keep their positions.
    const emails = cells.filter((c) => c.includes('@'))
    const parts = cells.filter((c) => !c.includes('@'))
    const fullName = parts[0] ?? ''

    if (fullName === '') {
      issues.push({ line, message: 'Thiếu họ tên (dòng bắt đầu bằng dấu phẩy?)', raw: trimmed })
      return
    }
    if (emails.length > 1 || (emails[0] && !EMAIL_RE.test(emails[0]))) {
      issues.push({ line, message: 'Email không hợp lệ', raw: trimmed })
      return
    }
    if (parts.length > 3) {
      issues.push({
        line,
        message: `Quá 3 cột (không kể email). Định dạng: Họ tên, mã HS, lớp, email`,
        raw: trimmed,
      })
      return
    }

    const email = emails[0]?.toLowerCase() ?? null
    if (email !== null) {
      const firstEmail = seenEmails.get(email)
      if (firstEmail !== undefined) {
        issues.push({ line, message: `Trùng email với dòng ${firstEmail}`, raw: trimmed })
        return
      }
      seenEmails.set(email, line)
    }

    const key = fullName.toLocaleLowerCase('vi')
    const first = seen.get(key)
    if (first !== undefined) {
      issues.push({ line, message: `Trùng tên với dòng ${first}`, raw: trimmed })
    } else {
      seen.set(key, line)
    }

    students.push({
      fullName,
      studentCode: parts[1] ? parts[1] : null,
      classLabel: parts[2] ? parts[2] : null,
      email,
      line,
    })
  })

  return { students, issues }
}
