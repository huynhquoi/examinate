import { objectUrl } from '../supabase/functions/_shared/media-s3-core.ts'
import { readMediaEnv } from './lib/media-env.ts'
import { createMediaStorage } from './lib/media-storage.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const target = process.argv.includes('--remote') ? 'remote' : 'local'
const env = readMediaEnv(target)
const storage = createMediaStorage(env)
const h = makeHarness()
const want = h.want

// Space, parentheses and quote catch SigV4 encoding bugs; local Supabase rejects non-ASCII keys, B2 must take them.
const key = `_verify/${crypto.randomUUID()} (1) '${target === 'remote' ? 'ă' : 'a'}'.mp3`
const body = Uint8Array.from({ length: 256 }, (_, i) => i)

console.log(`Bucket: ${storage.bucket} (${target})`)

try {
  console.log('\n══ PUT qua URL đã ký ══')
  const putUrl = await storage.presignPut(key, 'audio/mpeg', 300)
  const put = await fetch(putUrl, { method: 'PUT', body, headers: { 'Content-Type': 'audio/mpeg' } })
  want(put.ok, 'PUT đúng Content-Type đã ký → 2xx', `HTTP ${put.status} ${put.ok ? '' : await put.text()}`)

  const wrongType = await fetch(putUrl, { method: 'PUT', body, headers: { 'Content-Type': 'text/html' } })
  want(wrongType.status === 403, 'PUT cùng URL nhưng đổi Content-Type → 403', `HTTP ${wrongType.status}`)
  await wrongType.body?.cancel()

  const head = await storage.headObject(key)
  want(head?.size === body.length, `object đủ ${body.length} byte`, String(head?.size))
  want(head?.contentType === 'audio/mpeg', 'Content-Type lưu là audio/mpeg (không bị PUT sai đè)',
    String(head?.contentType))

  console.log('\n══ bucket private ══')
  const unsigned = await fetch(objectUrl(env.endpoint, env.bucket, key))
  want(unsigned.status === 401 || unsigned.status === 403, 'GET không ký → 401/403', `HTTP ${unsigned.status}`)
  await unsigned.body?.cancel()

  console.log('\n══ GET đã ký + Range (tua audio) ══')
  const getUrl = await storage.presignGet(key, 300)
  const ranged = await fetch(getUrl, { headers: { Range: 'bytes=0-99' } })
  const chunk = new Uint8Array(await ranged.arrayBuffer())
  want(ranged.status === 206, 'Range → 206 Partial Content', `HTTP ${ranged.status}`)
  want(chunk.length === 100 && chunk.every((b, i) => b === i), 'body đúng 100 byte đầu', String(chunk.length))

  console.log('\n══ list ══')
  const keys = await storage.listKeys('_verify/')
  want(keys.includes(key), 'listKeys thấy key vừa tạo (decode đúng tên đặc biệt)', JSON.stringify(keys.slice(0, 3)))
} catch (err) {
  want(false, 'không ném lỗi giữa chừng', err instanceof Error ? err.message : String(err))
} finally {
  const { failed } = await storage.deleteObjects([key])
  want(failed.length === 0, 'dọn object thử (chỉ đúng key vừa tạo)', JSON.stringify(failed))
  const gone = await storage.headObject(key).then((o) => o === null, () => false)
  want(gone, 'object thử đã biến mất')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary(`bucket ${target} private, ký PUT/GET đúng`))
