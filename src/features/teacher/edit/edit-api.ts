import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import { BUCKET } from '../import/media-bucket'
import { normalizeGroup } from './group-dirty-state'
import type { EditableGroup, ExamEditPayload, MediaUpload, SaveGroupResult } from './edit-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

export function fetchExamForEdit(examId: string): Promise<ExamEditPayload> {
  return unwrap<ExamEditPayload>(
    supabase.functions.invoke(withFunctionRegion('edit-exam?action=read'), { body: { examId } }),
  )
}

export function requestMediaUpload(examId: string, fileNames: string[]): Promise<MediaUpload[]> {
  return unwrap<{ uploads: MediaUpload[] }>(
    supabase.functions.invoke(withFunctionRegion('edit-exam?action=upload-media'), {
      body: { examId, fileNames },
    }),
  ).then((r) => r.uploads)
}

export async function uploadMediaFile(up: MediaUpload, file: File): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .uploadToSignedUrl(up.path, up.token, file, { contentType: file.type || undefined })
  if (error) throw new Error(`Tải "${up.name}" lên thất bại: ${error.message}`)
}

export function saveGroup(examId: string, draft: EditableGroup): Promise<SaveGroupResult> {
  const g = normalizeGroup(draft)
  return unwrap<SaveGroupResult>(
    supabase.functions.invoke(withFunctionRegion('edit-exam?action=save-group'), {
      body: {
        examId,
        group: {
          id: g.id,
          audio_url: g.audio_url,
          audio_duration_seconds: g.audio_duration_seconds,
          image_url: g.image_url,
          passages: g.passages,
          transcript: g.transcript,
          dictation_template: g.dictation_template,
          // Sent only so the server can validate dictation_template (Part 1-4); part is never written.
          part: g.part,
        },
        questions: g.questions.map((q) => ({
          id: q.id,
          question_no: q.question_no,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_answer: q.correct_answer,
          explanation: q.explanation,
        })),
      },
    }),
  )
}
