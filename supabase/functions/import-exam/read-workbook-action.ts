/**
 * `action=read` — đọc file Excel, KHÔNG ghi gì cả.
 *
 * Bytes đi vào, parse, rồi biến mất cùng request: không Storage, không /tmp. Trả về đủ
 * để UI đối chiếu (summary + issues kèm số dòng) VÀ đủ để bước `import` ghi lại (rows).
 */
import ExcelJS from 'npm:exceljs@4'
import JSZip from 'npm:jszip@3'
import type { ParsedWorkbook } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import {
  parseWorkbook,
  WorkbookFormatError,
} from '../../../scripts/lib/exam-import/parse-workbook.ts'
import { stripXlsxComments } from '../../../scripts/lib/exam-import/strip-xlsx-comments.ts'
import { json } from '../_shared/http.ts'
import { validateAndSummarise } from './summarise.ts'

/**
 * Đề 200 câu chỉ khoảng 100 KB. Trần 5 MB chặn file nhúng ảnh vào Excel — thứ không
 * dùng được, vì importer đọc `image_file` là TÊN FILE (media lên bucket riêng).
 */
const MAX_XLSX_BYTES = 5 * 1024 * 1024

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))

export async function handleRead(req: Request): Promise<Response> {
  let bytes: ArrayBuffer
  let mediaNames: Set<string>
  try {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return json({ error: 'bad_request', message: 'Thiếu file trong form-data.' }, 400)
    }
    if (file.size > MAX_XLSX_BYTES) {
      return json(
        {
          error: 'too_large',
          message:
            `File ${(file.size / 1024 / 1024).toFixed(1)} MB, vượt mức ` +
            `${MAX_XLSX_BYTES / 1024 / 1024} MB. Đề 200 câu chỉ khoảng 100 KB — kiểm lại ` +
            'xem có nhúng ảnh vào Excel không (importer đọc image_file là TÊN FILE).',
        },
        413,
      )
    }
    const raw = form.get('mediaNames')
    mediaNames = new Set<string>(typeof raw === 'string' ? JSON.parse(raw) : [])
    bytes = await file.arrayBuffer()
  } catch (err) {
    return json({ error: 'bad_request', message: `Không đọc được form-data: ${msg(err)}` }, 400)
  }

  let wb: ParsedWorkbook
  try {
    const book = new ExcelJS.Workbook()
    // Gỡ comment trước: ExcelJS chết khi đọc comment do editor khác ghi, và file
    // mẫu của dự án CÓ ghi chú hover nên mọi đề soạn từ nó đều đi qua đây.
    await book.xlsx.load((await stripXlsxComments(JSZip, bytes)) as never)
    wb = parseWorkbook(book)
  } catch (err) {
    // `WorkbookFormatError` là lỗi GV SỬA ĐƯỢC (sai header, thiếu sheet) — nói nguyên
    // văn. Lỗi khác nghĩa là file không phải .xlsx hợp lệ.
    return json(
      {
        error: 'bad_file',
        message:
          err instanceof WorkbookFormatError
            ? err.message
            : 'Không mở được file. Phải là .xlsx thật (không phải .xls, không phải CSV ' +
              `đổi tên). Chi tiết: ${msg(err)}`,
      },
      400,
    )
  }

  return json({ ...validateAndSummarise(wb, mediaNames), groups: wb.groups, questions: wb.questions })
}
