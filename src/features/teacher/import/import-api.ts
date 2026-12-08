import { supabase } from '@/lib/supabase-client'
import { unwrapFunctionResponse as unwrap } from '../unwrap-function-response'
import { BUCKET } from './media-bucket'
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
  uploads: { name: string; path: string; token: string }[]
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
    const { error } = await supabase.storage
      .from(BUCKET)
      .uploadToSignedUrl(up.path, up.token, file, { contentType: file.type || undefined })

    if (error) errors.push(`Upload "${up.name}" thất bại: ${error.message}`)
    else mediaPaths[up.name] = up.path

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
}

export function importExam(input: ImportInput): Promise<ImportReadResult & { examId?: string }> {
  return unwrap<ImportReadResult & { examId?: string }>(
    supabase.functions.invoke(withFunctionRegion('import-exam?action=import'), { body: input }),
  )
}
