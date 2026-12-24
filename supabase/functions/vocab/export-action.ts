import ExcelJS from 'npm:exceljs@4'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { CORS } from '../_shared/http.ts'
import { type CardRow, type CardStatus, serverError, statusOf } from './vocab-card-row.ts'
import { buildFilteredQuery, parseListFilter } from './vocab-list-filter.ts'

// Equals the per-student card cap and the PostgREST row cap, so one request holds the whole notebook.
const EXPORT_LIMIT = 1000
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const STATUS_LABEL: Record<CardStatus, string> = { due: 'Đến hạn ôn', learning: 'Đang học', remembered: 'Đã ghi nhớ' }
const SAIGON_OFFSET_MS = 7 * 3_600_000
const DAY_MS = 86_400_000

// Date cells carry no timezone: keep the Asia/Saigon calendar day by shifting it into UTC midnight.
const saigonDay = (iso: string) => new Date(Math.floor((Date.parse(iso) + SAIGON_OFFSET_MS) / DAY_MS) * DAY_MS)

export async function handleExport(
  admin: SupabaseClient,
  studentId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const parsed = await parseListFilter(admin, studentId, body)
  if (!parsed.ok) return parsed.response

  const now = new Date()
  const [cardsRes, decksRes] = await Promise.all([
    buildFilteredQuery(admin, studentId, parsed.filter, now, false).range(0, EXPORT_LIMIT - 1),
    admin.from('vocab_decks').select('id, name').eq('student_id', studentId),
  ])
  if (cardsRes.error) return serverError('export', cardsRes.error)
  if (decksRes.error) return serverError('export', decksRes.error)

  const deckNames = new Map((decksRes.data ?? []).map((d: { id: string; name: string }) => [d.id, d.name]))
  const rows = (cardsRes.data ?? []) as unknown as CardRow[]

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Sổ từ vựng')
  sheet.columns = [
    { header: 'Từ', key: 'word', width: 22 },
    { header: 'Nghĩa', key: 'meaning', width: 28 },
    { header: 'Câu ví dụ', key: 'context', width: 50 },
    { header: 'Bộ', key: 'deck', width: 18 },
    { header: 'Đề nguồn', key: 'exam', width: 30 },
    { header: 'Trạng thái', key: 'status', width: 14 },
    { header: 'Lần ôn tới', key: 'due', width: 14, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Khoảng cách (ngày)', key: 'interval', width: 18 },
    { header: 'Số lần ôn', key: 'reps', width: 11 },
    { header: 'Ngày thêm', key: 'added', width: 14, style: { numFmt: 'dd/mm/yyyy' } },
  ]
  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  for (const r of rows) {
    // Plain values only: a leading "=" in student text stays a string cell, never a formula.
    sheet.addRow({
      word: r.word,
      meaning: r.meaning ?? '',
      context: r.context_sentence ?? '',
      deck: r.deck_id === null ? 'Chưa phân loại' : (deckNames.get(r.deck_id) ?? ''),
      exam: r.exams?.title ?? '',
      status: STATUS_LABEL[statusOf(r, now)],
      due: saigonDay(r.due_at),
      interval: r.scheduled_days,
      reps: r.reps,
      added: saigonDay(r.created_at),
    })
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return new Response(buffer, { status: 200, headers: { ...CORS, 'Content-Type': XLSX_MIME } })
}
