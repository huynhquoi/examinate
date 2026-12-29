import { handlePreflight, json } from '../_shared/http.ts'
import { MAX_XLSX_BYTES } from '../_shared/parse-exam-xlsx.ts'
import { requireRole } from '../_shared/require-role.ts'
import { fileTooLarge, handleImport } from './import-action.ts'
import { handleList, handleManage } from './manage-action.ts'
import { handleUpdateWord, handleWords } from './word-action.ts'

const ACTIONS = ['list', 'preview', 'apply', 'set-hidden', 'rename', 'delete', 'words', 'update-word'] as const
const FORM_SLACK_BYTES = 64 * 1024
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = new URL(req.url).searchParams.get('action') as Action
  if (!ACTIONS.includes(action)) return json({ error: 'bad_request', message: 'action không hợp lệ.' }, 400)

  const gate = await requireRole(req, ['admin'])
  if (!gate.ok) return gate.response
  const { admin, userId } = gate

  try {
    if (action === 'list') return await handleList(admin)
    if (action === 'preview' || action === 'apply') {
      // Discard, never buffer; replying with the body unread hangs the client. Slack covers multipart framing.
      if (Number(req.headers.get('content-length') ?? 0) > MAX_XLSX_BYTES + FORM_SLACK_BYTES) {
        await req.body?.pipeTo(new WritableStream())
        return fileTooLarge()
      }
      return await handleImport(req, admin, userId, action === 'apply')
    }
    if (action === 'words') return await handleWords(req, admin)
    if (action === 'update-word') return await handleUpdateWord(req, admin)
    return await handleManage(req, admin, action)
  } catch (err) {
    console.error(`vocab-books ${action} lỗi: ${err instanceof Error ? err.name : 'không rõ'}`)
    return json({ error: 'server_error', message: 'Không xử lý được yêu cầu. Thử lại sau.' }, 500)
  }
})
