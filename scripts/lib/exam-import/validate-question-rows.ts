/**
 * Luật validate ở mức TỪNG HÀNG — đáp án, options, media.
 *
 * Luật cấu trúc đề nằm ở validate-exam-structure.ts.
 */
import { PART_SPEC, partForQuestionNo, validAnswersForPart } from '../../../src/lib/toeic-constants.ts'
import type { GroupRow, QuestionRow, ValidationIssue } from './exam-import-types.ts'
import { ALLOWED_MEDIA_EXTS } from './media-extensions.ts'

/**
 * Cách kiểm file media có tồn tại. `null` = KHÔNG kiểm được.
 *
 * CLI truyền một closure đọc đĩa. Edge Function truyền `null` — nó không có đĩa, và
 * file media không đi qua đường web (xem `import-exam/index.ts`). Không kiểm được thì
 * BỎ RIÊNG phép thử tồn tại; các luật khác (part nào cần media, đuôi file) VẪN chạy.
 *
 * Cố ý là tham số chứ không phải cờ boolean: một cờ `skipFileChecks` phải nhớ truyền
 * đúng chiều, còn thứ này thì "không có hàm kiểm" = "không kiểm được", tự hiển nhiên.
 */
export type MediaProbe = {
  exists: (fileName: string) => boolean
  /** Chỉ để in vào thông báo lỗi. */
  where: string
} | null

/**
 * Đáp án: có mặt, hợp lệ với part, và KHỚP cột nhập lần 2.
 *
 * `answer_check` là biện pháp CHÍNH bắt lỗi sai đáp án — thứ mà không luật nào
 * khác bắt được. Một ô ghi B trong khi đúng là C thì mọi luật đếm/format đều
 * thấy hợp lệ, và đề hỏng một cách im lặng. Nhập hai lần độc lập rồi đối chiếu
 * là cách duy nhất phát hiện.
 */
export function checkAnswers(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const q of questions) {
    const at = { sheet: 'Questions' as const, row: q.excelRow }

    if (q.answer === null) {
      issues.push({ ...at, message: 'answer rỗng' })
    }
    if (q.answerCheck === null) {
      issues.push({ ...at, message: 'answer_check rỗng — phải nhập đáp án lần 2 độc lập' })
    }
    if (q.answer !== null && q.answerCheck !== null && q.answer !== q.answerCheck) {
      issues.push({
        ...at,
        message:
          `ĐÁP ÁN LỆCH: answer = "${q.answer}" nhưng answer_check = "${q.answerCheck}". ` +
          'Mở lại sách đối chiếu — đây là loại lỗi không luật nào khác bắt được.',
      })
    }

    if (q.questionNo === null || q.answer === null) continue
    const part = partForQuestionNo(q.questionNo)
    if (part === null) continue

    const valid = validAnswersForPart(part)
    if (!valid.includes(q.answer)) {
      issues.push({
        ...at,
        message: `answer "${q.answer}" không hợp lệ với Part ${part} (chỉ nhận ${valid.join('/')})`,
      })
    }
  }
  return issues
}

/** Options: A/B/C bắt buộc; D bắt buộc ở part 4-options và PHẢI rỗng ở Part 2. */
export function checkOptions(questions: QuestionRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const q of questions) {
    if (q.questionNo === null) continue
    const part = partForQuestionNo(q.questionNo)
    if (part === null) continue
    const at = { sheet: 'Questions' as const, row: q.excelRow }
    const spec = PART_SPEC[part]

    // Part 1 và 2 hầu như không có text trên giấy — options nằm trong audio.
    // Nên KHÔNG bắt buộc opt_a/b/c ở hai part đó (CLAUDE.md §3).
    if (part >= 3) {
      for (const [name, val] of [['opt_a', q.optA], ['opt_b', q.optB], ['opt_c', q.optC]] as const) {
        if (val === null) issues.push({ ...at, message: `${name} rỗng` })
      }
      if (spec.options === 4 && q.optD === null) {
        issues.push({ ...at, message: 'opt_d rỗng (part này có 4 đáp án)' })
      }
    }

    if (spec.options === 3 && q.optD !== null) {
      issues.push({
        ...at,
        message: `Part ${part} chỉ có 3 đáp án nhưng opt_d có nội dung: "${truncate(q.optD)}"`,
      })
    }
  }
  return issues
}

/**
 * Media: part nào cần audio/ảnh, file có tồn tại trên đĩa, và ĐUÔI có được phép.
 *
 * Kiểm đuôi ở ĐÂY chứ không chỉ lúc upload: `.wav` tồn tại trên đĩa thì đi qua hết
 * validator, in "✓ không lỗi nào", rồi chết giữa lúc upload — sau khi đã có file
 * lên bucket. Ở đây nó thành một lỗi có SỐ DÒNG EXCEL, đúng trước khi chạm mạng.
 */
export function checkMedia(groups: GroupRow[], probe: MediaProbe): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const g of groups) {
    const at = { sheet: 'Groups' as const, row: g.excelRow }
    if (g.part === null || g.part < 1 || g.part > 7) continue
    const spec = PART_SPEC[g.part as keyof typeof PART_SPEC]

    if (spec.needsAudio && g.audioFile === null) {
      issues.push({ ...at, message: `Part ${g.part} bắt buộc có audio_file` })
    }
    if (spec.needsImage && g.imageFile === null) {
      issues.push({ ...at, message: `Part ${g.part} bắt buộc có image_file` })
    }
    if (!spec.needsAudio && g.audioFile !== null) {
      issues.push({
        ...at,
        message: `Part ${g.part} không dùng audio nhưng audio_file = "${g.audioFile}" — nhập lẫn dòng?`,
      })
    }
    // ẢNH KHÔNG có chiều kiểm ngược — cố ý.
    //
    // Từng có luật "part không bắt buộc ảnh thì cấm có ảnh", và nó SAI với TOEIC
    // thật: Part 3/4 mấy câu cuối có graphic, Part 6/7 mà layout mang nghĩa thì
    // crop ảnh là cách nhập đúng. Luật đó từ chối một đề 200 câu hợp lệ.
    //
    // Đánh đổi đã biết: mất khả năng bắt một `image_file` gõ lạc dòng. Chấp nhận —
    // ảnh lạc chỉ tốn một file trên bucket, còn từ chối đề đúng thì GV không nhập
    // được. Audio VẪN giữ hai chiều vì nó quyết định timeline, không chỉ hiển thị.

    for (const [col, file] of [['audio_file', g.audioFile], ['image_file', g.imageFile]] as const) {
      if (file === null) continue
      if (probe !== null && !probe.exists(file)) {
        issues.push({ ...at, message: `${col} "${file}" không tồn tại trong ${probe.where}` })
        continue
      }
      // Đuôi file kiểm ĐƯỢC mà không cần đĩa — đó là luật về TÊN, không về nội dung.
      const ext = (file.match(/\.[^.]*$/)?.[0] ?? '').toLowerCase()
      if (!ALLOWED_MEDIA_EXTS.includes(ext)) {
        issues.push({
          ...at,
          message:
            `${col} "${file}" có đuôi ${ext || '(không có)'} không được phép. ` +
            `Bucket chỉ nhận ${ALLOWED_MEDIA_EXTS.join(', ')} — chuyển đổi file trước khi import.`,
        })
      }
    }
  }
  return issues
}

/**
 * Mỗi group Listening phải có audio RIÊNG — không group nào dùng lại file của group khác.
 *
 * ─── ĐÂY LÀ BẤT BIẾN NGƯỢC VỚI BẢN TRƯỚC ───────────────────────────────────
 *
 * Bản trước (`checkAudioConsistentPerPart`) đòi mọi group cùng part phải trỏ CÙNG một
 * file, vì §6 cắt audio thành 4 file theo part. Cấu trúc đã đổi: một file mỗi group
 * (migration `20260731160000`), nên yêu cầu ngược lại.
 *
 * Vì sao vẫn cần một luật ở đây: lỗi thực tế là GV copy `part1.mp3` xuống cả 6 dòng
 * Part 1. Không luật nào chặn thì đề vào DB với 6 group cùng một file → học sinh nghe
 * lại câu 1 sáu lần, và tổng độ dài băng bị đếm gấp 6 nên deadline sai luôn.
 */
export function checkAudioUniquePerGroup(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const rowsByFile = new Map<string, number[]>()

  for (const g of groups) {
    if (g.audioFile === null) continue
    rowsByFile.set(g.audioFile, [...(rowsByFile.get(g.audioFile) ?? []), g.excelRow])
  }

  for (const [file, rows] of rowsByFile) {
    if (rows.length <= 1) continue
    issues.push({
      sheet: 'Groups',
      row: rows[1],
      message:
        `audio_file "${file}" dùng ở ${rows.length} group (dòng ${rows.join(', ')}). ` +
        'Mỗi group Listening phải có file audio RIÊNG — copy cùng một file xuống nhiều ' +
        'dòng làm học sinh nghe lại một câu nhiều lần, và tổng độ dài băng bị đếm trùng ' +
        'nên deadline sai theo.',
    })
  }
  return issues
}

/**
 * Passage: không được có khoảng trống giữa các cột.
 *
 * passage_1 rỗng mà passage_2 có nội dung, hoặc passage_2 rỗng mà passage_3 có
 * nội dung → gần như luôn là nhập lệch ô, không phải chủ ý.
 */
export function checkPassages(groups: GroupRow[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  for (const g of groups) {
    const cells = g.passageCells
    const lastFilled = cells.reduce((acc, c, i) => (c !== null ? i : acc), -1)
    for (let i = 0; i < lastFilled; i++) {
      if (cells[i] === null) {
        issues.push({
          sheet: 'Groups',
          row: g.excelRow,
          message: `passage_${i + 1} rỗng nhưng passage_${lastFilled + 1} có nội dung — nhập lệch ô?`,
        })
      }
    }
    // Part 6 và 7 đều phải có NỘI DUNG ĐỌC — dạng text hoặc dạng ảnh.
    // Không đòi riêng passage: đoạn văn không lấy được thành text thì crop ảnh.
    if ((g.part === 6 || g.part === 7) && lastFilled === -1 && g.imageFile === null) {
      issues.push({
        sheet: 'Groups',
        row: g.excelRow,
        message:
          `Part ${g.part} phải có passage hoặc image_file ` +
          '(layout email/form/bảng biểu mang nghĩa → nên crop ảnh)',
      })
    }
  }
  return issues
}

function truncate(s: string, n = 40): string {
  return s.length <= n ? s : `${s.slice(0, n)}…`
}
