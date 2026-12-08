import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const DICTATION_PARTS = [1, 2, 3, 4]

const DICTATION_GROUP_COLUMNS =
  'id, part, order_index, transcript, dictation_template, image_url, audio_url, audio_duration_seconds'

export type DictationGroupRow = {
  id: string
  part: number
  order_index: number
  transcript: string
  dictation_template: string | null
  image_url: string | null
  audio_url: string | null
  audio_duration_seconds: number | null
}

export async function fetchDictationGroupsIfEnabled(
  supabase: SupabaseClient,
  examId: string,
): Promise<DictationGroupRow[] | null> {
  // Disabled exams return null so dictation never starts on them.
  const { data: examRow, error: examError } = await supabase
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) throw new Error(`Đọc exams thất bại: ${examError.message}`)
  if (!examRow) return null

  const { data, error } = await supabase
    .from('question_groups')
    .select(DICTATION_GROUP_COLUMNS)
    .eq('exam_id', examId)
    .in('part', DICTATION_PARTS)
    .not('transcript', 'is', null)
    .order('part')
    .order('order_index')
  if (error) throw new Error(`Đọc question_groups thất bại: ${error.message}`)

  return (data ?? []) as DictationGroupRow[]
}

export function assertPayloadKeysSubset(
  obj: Record<string, unknown>,
  allowedKeys: string[],
): void {
  const allowed = new Set(allowedKeys)
  const extra = Object.keys(obj).filter((k) => !allowed.has(k))
  if (extra.length > 0) {
    throw new Error(
      `dictation-start: payload chứa khoá NGOÀI allowlist: ${extra.join(', ')}. ` +
        'Đây là lỗi lập trình — xem khối comment đầu dictation-payload.ts.',
    )
  }
}
