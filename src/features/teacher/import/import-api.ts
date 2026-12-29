import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import { putSignedUpload, type SignedUpload } from './signed-upload'
import type { ImportReadResult, ParsedGroup, ParsedQuestion } from './import-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

export function readWorkbook(file: File, mediaNames: string[]): Promise<ImportReadResult> {
  const form = new FormData()
  form.append('file', file)
  form.append('mediaNames', JSON.stringify(mediaNames))
  return unwrap<ImportReadResult>(
    supabase.functions.invoke(withFunctionRegion('import-exam?action=read'), { body: form }),
  )
}

export type UploadPlan = {
  examId: string
  uploads: SignedUpload[]
}

export function requestUploadUrls(fileNames: string[]): Promise<UploadPlan> {
  return unwrap<UploadPlan>(
    supabase.functions.invoke(withFunctionRegion('import-exam?action=upload'), { body: { fileNames } }),
  )
}

export async function uploadMedia(
  plan: UploadPlan,
  filesByName: Map<string, File>,
  onProgress: (done: number, total: number, name: string) => void,
): Promise<{ mediaPaths: Record<string, string>; errors: string[] }> {
  const mediaPaths: Record<string, string> = {}
  const errors: string[] = []

  for (const [i, up] of plan.uploads.entries()) {
    const file = filesByName.get(up.name)
    if (!file) {
      errors.push(`Thiếu file "${up.name}" trong danh sách đã chọn.`)
      continue
    }
    try {
      await putSignedUpload(up, file)
      mediaPaths[up.name] = up.path
    } catch (e) {
      errors.push(`Upload "${up.name}" thất bại: ${e instanceof Error ? e.message : String(e)}`)
    }

    onProgress(i + 1, plan.uploads.length, up.name)
  }

  return { mediaPaths, errors }
}

export type ImportInput = {
  examId: string
  title: string
  groups: ParsedGroup[]
  questions: ParsedQuestion[]
  mediaPaths: Record<string, string>
  durations: Record<string, number>
  isDisabled: boolean
}

// isDisabled is what the DB holds; an older deployed function does not send it.
export type ImportResult = ImportReadResult & { examId?: string; isDisabled?: boolean | null }

export function importExam(input: ImportInput): Promise<ImportResult> {
  return unwrap<ImportResult>(
    supabase.functions.invoke(withFunctionRegion('import-exam?action=import'), { body: input }),
  )
}

export async function hideImportedExam(examId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('exams')
    .update({ is_disabled: true })
    .eq('id', examId)
    .select('id')
  return !error && data.length === 1
}
