import ExcelJS from 'exceljs'
import { mkdirSync } from 'node:fs'
import { buildVocabBookTemplate } from './lib/vocab-book/build-vocab-book-template.ts'

const OUT = 'templates/vocab-book-template.xlsx'

mkdirSync('templates', { recursive: true })
await buildVocabBookTemplate(ExcelJS.Workbook).xlsx.writeFile(OUT)

console.log(`✓ ${OUT} (kèm một dòng ví dụ, xoá đi rồi nhập từ thật)`)
