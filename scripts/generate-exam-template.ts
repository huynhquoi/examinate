/**
 * Sinh templates/exam-template.xlsx.
 *
 * Sinh bằng code chứ không commit file binary: header phải khớp CHÍNH XÁC với
 * parse-workbook.ts, `*.xlsx` lại bị gitignore (CLAUDE.md §9), và một file .xlsx
 * trong repo thì không ai review được khi nó lệch.
 *
 * Nội dung workbook nằm ở `lib/exam-import/build-template-workbook.ts` — dùng chung
 * với Edge Function `import-exam` (nút "Tải file mẫu" trên trang web). Một nguồn sự
 * thật; hai đường tải về không thể lệch nhau.
 *
 * Chạy: npm run gen:template
 */
import ExcelJS from 'exceljs'
import { mkdirSync } from 'node:fs'
import { buildTemplateWorkbook } from './lib/exam-import/build-template-workbook.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './lib/exam-import/parse-workbook.ts'

const OUT = 'templates/exam-template.xlsx'

const wb = buildTemplateWorkbook(ExcelJS.Workbook)
mkdirSync('templates', { recursive: true })
await wb.xlsx.writeFile(OUT)

console.log(`✓ ${OUT}`)
console.log(`  Groups:    ${GROUPS_HEADER.join(', ')}`)
console.log(`  Questions: ${QUESTIONS_HEADER.join(', ')}`)
console.log('  (kèm 4 dòng mẫu ở mỗi sheet — xoá đi rồi nhập đề thật)')
