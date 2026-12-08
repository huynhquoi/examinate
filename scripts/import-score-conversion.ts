import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { parseScoreConversionCsv } from '../src/lib/validate-score-conversion.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

const args = process.argv.slice(2)
const useRemote = args.includes('--remote')
const csvPath = args.find((a) => !a.startsWith('--'))

if (!csvPath) {
  console.error(
    'Thiếu đường dẫn CSV.\n  npx tsx scripts/import-score-conversion.ts <file.csv> [--remote]',
  )
  process.exit(1)
}

const { rows, errors } = parseScoreConversionCsv(readFileSync(csvPath, 'utf8'))

if (errors.length > 0) {
  console.error(`\n✗ ${errors.length} lỗi — KHÔNG ghi gì vào DB:\n`)
  errors.slice(0, 30).forEach((e) => console.error(`  ${e}`))
  if (errors.length > 30) console.error(`  … và ${errors.length - 30} lỗi nữa`)
  console.error('')
  process.exit(1)
}

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
console.log(`\n→ Đích: ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}`)

const { error } = await admin.from('score_conversion').upsert(rows, {
  onConflict: 'section,raw_correct',
})
if (error) {
  console.error(`✗ Ghi DB thất bại: ${error.message}`)
  process.exit(1)
}

for (const section of ['listening', 'reading'] as const) {
  const sub = rows.filter((r) => r.section === section)
  const at = (raw: number) => sub.find((r) => r.raw_correct === raw)?.scaled
  console.log(`  ${section.padEnd(10)} ${sub.length} dòng · raw 0→${at(0)} · raw 100→${at(100)}`)
}
console.log(`\n✓ Nạp ${rows.length} dòng vào score_conversion\n`)
