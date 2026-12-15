import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import {
  copyObject,
  findListingMisses,
  listDbMediaKeys,
  listSourceObjects,
  megabytes,
  SOURCE_BUCKET,
} from './lib/media-migration.ts'
import { openMediaStorage } from './lib/media-storage.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

const args = process.argv.slice(2)
const useRemote = args.includes('--remote')
const apply = args.includes('--apply')
const target = useRemote ? 'remote' : 'local'

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const dest = openMediaStorage(target)

const printKeys = (keys: string[]) => {
  for (const k of keys.slice(0, 20)) console.error(`      ${k}`)
  if (keys.length > 20) console.error(`      … và ${keys.length - 20} key nữa`)
}

console.log(`\n→ ${target.toUpperCase()}  Supabase Storage "${SOURCE_BUCKET}" (${env.apiUrl}) → S3 "${dest.bucket}"`)
console.log(apply ? '  Chế độ: --apply (copy thật)' : '  Chế độ: dry-run (thêm --apply để copy)')

const dbKeys = await listDbMediaKeys(admin)
const source = await listSourceObjects(admin, dbKeys)
const onDest = new Set(await dest.listKeys(''))

const brokenInSource = dbKeys.filter((k) => !source.has(k))
const listingMisses = await findListingMisses(admin, brokenInSource)
if (listingMisses.length > 0) {
  console.error(`\n✗ ${listingMisses.length} key có trên Supabase nhưng KHÔNG hiện khi liệt kê — không tin được kết quả, dừng:`)
  printKeys(listingMisses)
  process.exit(1)
}
const toCopy = dbKeys.filter((k) => source.has(k) && !onDest.has(k))
const sizeOf = (keys: string[]) => keys.reduce((sum, k) => sum + (source.get(k)?.size ?? 0), 0)

console.log(`\n  ${dbKeys.length} key được DB tham chiếu · ${megabytes(sizeOf(dbKeys))}`)
console.log(`  ${dbKeys.length - toCopy.length - brokenInSource.length} đã có trên đích`)
console.log(`  ${toCopy.length} cần copy · ${megabytes(sizeOf(toCopy))}`)
if (brokenInSource.length > 0) {
  console.error(`  ⚠ ${brokenInSource.length} key DB tham chiếu nhưng KHÔNG có trên Supabase Storage:`)
  printKeys(brokenInSource)
  // Already broken before the move, so they do not block it; copying cannot recover them.
  console.error('    Hỏng từ trước (trên Supabase cũng không phát được), copy không cứu được, KHÔNG chặn deploy.')
}

const failed: string[] = []
if (apply && toCopy.length > 0) {
  console.log('\n→ Copy')
  for (const [i, key] of toCopy.entries()) {
    const info = source.get(key)!
    try {
      await copyObject(admin, dest, key, info)
      console.log(`  ${i + 1}/${toCopy.length}  ${key}  (${megabytes(info.size)})`)
    } catch (e) {
      failed.push(key)
      console.error(`  ✗ ${i + 1}/${toCopy.length}  ${e instanceof Error ? e.message : String(e)}`)
    }
  }
}

console.log('\n→ Đối chiếu DB ↔ đích')
const finalDest = new Set(await dest.listKeys(''))
const missing = dbKeys.filter((k) => source.has(k) && !finalDest.has(k))
if (missing.length === 0) {
  const copyable = dbKeys.length - brokenInSource.length
  console.log(`  ✓ cả ${copyable} key có trên Supabase đều đã có trên "${dest.bucket}"\n`)
  process.exit(0)
}
console.error(`  ✗ ${missing.length} key DB tham chiếu CHƯA có trên "${dest.bucket}":`)
printKeys(missing)
if (failed.length > 0) console.error(`  (${failed.length} key copy lỗi ở trên — chạy lại, key đã có sẽ được bỏ qua)`)
if (!apply) console.error('  Dry-run: chạy lại với --apply để copy.')
console.error('  Chưa deploy code mới khi còn key thiếu.\n')
process.exit(1)
