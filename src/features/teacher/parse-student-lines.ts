export type ParsedStudent = {
  fullName: string
  studentCode: string | null
  classLabel: string | null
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
    if (trimmed === '') return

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
      line,
    })
  })

  return { students, issues }
}
