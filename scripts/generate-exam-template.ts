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
