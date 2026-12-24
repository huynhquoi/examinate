import { supabase } from '@/lib/supabase-client'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { EdgeFunctionError, unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import type { XlsxApplyResult, XlsxPreview } from './xlsx-update-types'

// A 409 means the preview no longer matches the exam; the caller must preview again.
export class StalePreviewError extends EdgeFunctionError {}

function buildForm(examId: string, file: File, diffHash?: string): FormData {
  const form = new FormData()
  form.append('examId', examId)
  form.append('file', file)
  if (diffHash !== undefined) form.append('diffHash', diffHash)
  return form
}

export function previewXlsxUpdate(examId: string, file: File): Promise<XlsxPreview> {
  return unwrap<XlsxPreview>(
    supabase.functions.invoke(withFunctionRegion('edit-exam?action=xlsx-preview'), {
      body: buildForm(examId, file),
    }),
  )
}

export async function applyXlsxUpdate(
  examId: string,
  file: File,
  diffHash: string,
): Promise<XlsxApplyResult> {
  const res = await supabase.functions.invoke(withFunctionRegion('edit-exam?action=xlsx-apply'), {
    body: buildForm(examId, file, diffHash),
  })
  const status = (res.error as { context?: Response } | null)?.context?.status
  try {
    return await unwrap<XlsxApplyResult>(Promise.resolve(res))
  } catch (e) {
    if (status === 409 && e instanceof EdgeFunctionError) {
      throw new StalePreviewError(e.message)
    }
    throw e
  }
}
