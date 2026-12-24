import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { ParsedWorkbook, ValidationIssue } from '../../../scripts/lib/exam-import/exam-import-types.ts'
import { formatIssues, validateExam } from '../../../scripts/lib/exam-import/validate-exam.ts'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { json } from '../_shared/http.ts'
import { parseExamXlsx, tooLarge } from '../_shared/parse-exam-xlsx.ts'
import { fetchTemplateByGroup } from './read-exam-action.ts'
import { hashUpdatePlan, planUpdate } from './xlsx-update-diff.ts'
import { measureWrongFile } from './xlsx-update-guard.ts'
import { matchStructure } from './xlsx-update-match.ts'
import type { DbExamContent, UpdatePlan, XlsxPreview } from './xlsx-update-types.ts'

const MAX_SHOWN_ISSUES = 80
const MAX_CONTENT_CHANGES = 120

const RPC_ERRORS: Record<string, { status: number; message: string }> = {
  EDIT_NOT_OWNER: { status: 403, message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
  XLSX_TARGET_MISMATCH: {
    status: 409,
    message: 'Đề vừa thay đổi trong lúc ghi — đã huỷ toàn bộ. Tải lại và xem trước lại.',
  },
  EDIT_BAD_PAYLOAD: { status: 400, message: 'Dữ liệu ghi không hợp lệ.' },
}

const issueBody = (issues: ValidationIssue[]) => ({
  issueCount: issues.length,
  issues: issues.slice(0, MAX_SHOWN_ISSUES),
  issuesText: formatIssues(issues, MAX_SHOWN_ISSUES),
})

async function loadExamContent(admin: SupabaseClient, examId: string): Promise<DbExamContent> {
  const [review, templates] = await Promise.all([
    // Teachers read answers and transcripts here; access was already gated by ownership.
    fetchExamForReview(admin, examId),
    fetchTemplateByGroup(admin, examId),
  ])
  if (templates.error) throw new Error(`Đọc mẫu đục lỗ thất bại: ${templates.error.message}`)
  const templateById = new Map(
    (templates.data ?? []).map((g) => [g.id as string, g.dictation_template as string | null]),
  )
  return {
    groups: review.groups.map((g) => ({
      id: g.id,
      part: g.part,
      order_index: g.order_index,
      image_url: g.image_url,
      passages: Array.isArray(g.passages) ? g.passages : [],
      transcript: g.transcript,
      dictation_template: templateById.get(g.id) ?? null,
    })),
    questions: review.questions.map((q) => ({
      id: q.id,
      group_id: q.group_id,
      question_no: q.question_no,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_answer: q.correct_answer,
      explanation: q.explanation,
    })),
  }
}

async function countSubmittedAttempts(admin: SupabaseClient, examId: string): Promise<number> {
  const { count, error } = await admin
    .from('practice_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('exam_id', examId)
    .not('submitted_at', 'is', null)
  if (error) throw new Error(`Đếm lượt luyện tập thất bại: ${error.message}`)
  return count ?? 0
}

// Old values ride along so the RPC refuses rows edited since the diff was computed.
function withOldValues(plan: UpdatePlan) {
  const oldG = new Map(plan.oldGroups.map((g) => [g.id, g]))
  const oldQ = new Map(plan.oldQuestions.map((q) => [q.id, q]))
  return {
    groups: plan.groups.map((g) => {
      const o = oldG.get(g.id)
      return { ...g, old_passages: o?.passages, old_transcript: o?.transcript }
    }),
    questions: plan.questions.map((q) => {
      const o = oldQ.get(q.id)
      return {
        ...q,
        old_question_text: o?.question_text,
        old_option_a: o?.option_a,
        old_option_b: o?.option_b,
        old_option_c: o?.option_c,
        old_option_d: o?.option_d,
        old_correct_answer: o?.correct_answer,
        old_explanation: o?.explanation,
      }
    }),
  }
}

async function readUpload(req: Request): Promise<{ form: FormData; bytes: ArrayBuffer } | Response> {
  try {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return json({ error: 'bad_request', message: 'Thiếu file trong form-data.' }, 400)
    }
    return tooLarge(file) ?? { form, bytes: await file.arrayBuffer() }
  } catch {
    return json({ error: 'bad_request', message: 'Không đọc được form-data.' }, 400)
  }
}

export async function handleXlsxUpdate(
  req: Request,
  admin: SupabaseClient,
  teacherId: string,
  examId: string,
  apply: boolean,
): Promise<Response> {
  const upload = await readUpload(req)
  if (upload instanceof Response) return upload

  const parsed = await parseExamXlsx(upload.bytes)
  if ('error' in parsed) return parsed.error
  const wb: ParsedWorkbook = parsed.wb

  // Same pipeline for preview and apply; the client never sends parsed content.
  const wbIssues = validateExam(wb, { media: null, ignoreMediaColumns: true })
  if (wbIssues.length > 0) {
    return apply
      ? json({ error: 'invalid_workbook', message: 'File Excel có lỗi.', ...issueBody(wbIssues) }, 400)
      : json({ ok: false, stage: 'workbook', ...issueBody(wbIssues) })
  }

  try {
    const db = await loadExamContent(admin, examId)
    const match = matchStructure(wb, db)
    if (!match.ok) {
      return apply
        ? json({ error: 'structure_mismatch', message: 'File lệch cấu trúc so với đề.', ...issueBody(match.issues) }, 400)
        : json({ ok: false, stage: 'structure', ...issueBody(match.issues) })
    }

    const plan = planUpdate(match.pairs)
    const guard = measureWrongFile(match.pairs)
    const diffHash = await hashUpdatePlan(examId, plan)
    const totals = { questions: plan.questions.length, groups: plan.groups.length }

    if (!apply) {
      const preview: XlsxPreview = {
        ok: true,
        diffHash,
        guard,
        totals,
        counts: plan.counts,
        explanationExamples: plan.explanationExamples,
        contentChanges: plan.contentChanges.slice(0, MAX_CONTENT_CHANGES),
        moreContentChanges: Math.max(0, plan.contentChanges.length - MAX_CONTENT_CHANGES),
        answerChanges: plan.answerChanges,
        transcriptChanges: plan.transcriptChanges,
        submittedAttempts: plan.answerChanges.length > 0 ? await countSubmittedAttempts(admin, examId) : 0,
      }
      return json(preview)
    }

    if (guard.blocked) {
      return json(
        {
          error: 'wrong_file',
          message:
            `File này không giống đề đang sửa (${Math.round(guard.ratio * 100)}% nội dung tiếng Anh khác, ` +
            `giới hạn ${Math.round(guard.limit * 100)}%). Có thể bạn chọn nhầm file của đề khác. ` +
            'Cần sửa nhiều chỗ thì sửa từng nhóm câu ở trang sửa đề.',
        },
        422,
      )
    }
    // Nothing to write is checked before the hash so a double click is harmless.
    if (totals.questions === 0 && totals.groups === 0) {
      return json({ ok: true, questionsUpdated: 0, groupsUpdated: 0 })
    }
    if (upload.form.get('diffHash') !== diffHash) {
      return json(
        {
          error: 'stale_preview',
          message: 'Nội dung đề đã thay đổi so với lúc xem trước (hoặc file khác). Hãy xem trước lại.',
        },
        409,
      )
    }

    const { data, error } = await admin.rpc('apply_exam_content_update', {
      payload: { teacher_id: teacherId, exam_id: examId, ...withOldValues(plan) },
    })
    if (error) {
      const token = (error.message ?? '').split(':')[0].trim()
      const known = RPC_ERRORS[token]
      if (known) return json({ error: token.toLowerCase(), message: known.message }, known.status)
      console.error(`apply_exam_content_update thất bại: ${error.message}`)
      return json({ error: 'db_error', message: 'Ghi DB thất bại.' }, 500)
    }

    const result = (data ?? {}) as { questions_updated?: number; groups_updated?: number }
    return json({
      ok: true,
      questionsUpdated: result.questions_updated ?? 0,
      groupsUpdated: result.groups_updated ?? 0,
    })
  } catch (err) {
    console.error(`xlsx-update thất bại: ${err instanceof Error ? err.message : String(err)}`)
    return json({ error: 'server_error', message: 'Không xử lý được file. Thử lại sau.' }, 500)
  }
}
