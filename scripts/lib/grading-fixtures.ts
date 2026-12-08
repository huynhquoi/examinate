import type { SupabaseClient } from '@supabase/supabase-js'

export const fakeScaled = (raw: number): number =>
  5 + Math.round(490 * Math.pow(raw / 100, 1.3))

export type ScoreConversionRow = { section: string; raw_correct: number; scaled: number }

export async function snapshotScoreConversion(
  admin: SupabaseClient,
): Promise<ScoreConversionRow[]> {
  const { data, error } = await admin
    .from('score_conversion')
    .select('section, raw_correct, scaled')
  if (error) throw new Error(`đọc score_conversion thất bại: ${error.message}`)
  return data ?? []
}

export async function seedScoreConversion(admin: SupabaseClient): Promise<void> {
  const rows: ScoreConversionRow[] = []
  for (const section of ['listening', 'reading']) {
    for (let raw = 0; raw <= 100; raw++) {
      rows.push({ section, raw_correct: raw, scaled: fakeScaled(raw) })
    }
  }
  const { error } = await admin
    .from('score_conversion')
    .upsert(rows, { onConflict: 'section,raw_correct' })
  if (error) throw new Error(`seed score_conversion thất bại: ${error.message}`)
}

export async function cleanupScoreConversion(
  admin: SupabaseClient,
  snapshot: ScoreConversionRow[],
): Promise<void> {
  await admin.from('score_conversion').delete().gte('raw_correct', 0)
  if (snapshot.length === 0) return

  const { error } = await admin
    .from('score_conversion')
    .upsert(snapshot, { onConflict: 'section,raw_correct' })
  if (error) {
    throw new Error(
      `KHÔI PHỤC score_conversion THẤT BẠI (${snapshot.length} dòng đã mất): ${error.message}\n` +
        'Nạp lại: npx tsx scripts/import-score-conversion.ts seed/score-conversion.csv',
    )
  }
}

export async function addAudioPart(
  admin: SupabaseClient,
  examId: string,
  part = 1,
  durationSeconds = 600,
): Promise<void> {
  const { error } = await admin.from('question_groups').insert({
    exam_id: examId,
    part,
    order_index: 900 + part,
    audio_url: `${examId}/p${part}-audio.mp3`,
    audio_duration_seconds: durationSeconds,
  })
  if (error) throw new Error(`addAudioPart thất bại: ${error.message}`)
}
