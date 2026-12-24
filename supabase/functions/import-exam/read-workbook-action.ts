import { json } from '../_shared/http.ts'
import { parseExamXlsx, tooLarge } from '../_shared/parse-exam-xlsx.ts'
import { validateAndSummarise } from './summarise.ts'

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
    const big = tooLarge(file)
    if (big) return big
    const raw = form.get('mediaNames')
    mediaNames = new Set<string>(typeof raw === 'string' ? JSON.parse(raw) : [])
    bytes = await file.arrayBuffer()
  } catch (err) {
    return json({ error: 'bad_request', message: `Không đọc được form-data: ${msg(err)}` }, 400)
  }

  const parsed = await parseExamXlsx(bytes)
  if ('error' in parsed) return parsed.error
  const { wb } = parsed

  return json({ ...validateAndSummarise(wb, mediaNames), groups: wb.groups, questions: wb.questions })
}
