import { createHash } from 'node:crypto'
import { objectUrl } from '../supabase/functions/_shared/media-s3-core.ts'
import { readMediaEnv } from './lib/media-env.ts'
import { createMediaStorage } from './lib/media-storage.ts'
import { fail } from './lib/remote-service-env.ts'

const args = process.argv.slice(2)
const checkOnly = args.includes('--check')
const originArg = args[args.indexOf('--origin') + 1]

if (!args.includes('--remote')) {
  fail('Chỉ chạy với --remote: S3 của Supabase local không có API CORS bucket (local không cần CORS).')
}
if (!args.includes('--origin') || !originArg) {
  fail('Dùng: npm run media:cors -- --remote --origin https://<origin production> [--check]')
}
const origin = originArg.replace(/\/+$/, '')
let parsedOrigin = ''
try {
  parsedOrigin = new URL(origin).origin
} catch {
  // Reported just below together with the other malformed shapes.
}
if (parsedOrigin !== origin || !origin.startsWith('https://')) {
  fail(`--origin phải là một origin https, không path: "${originArg}"`)
}

const env = readMediaEnv('remote')
const storage = createMediaStorage(env)
console.log(`\n→ Bucket "${storage.bucket}" · origin ${origin}`)

// Lowercase header name: browsers send Access-Control-Request-Headers lowercased.
const corsXml =
  '<CORSConfiguration><CORSRule><ID>app-media</ID>' +
  `<AllowedOrigin>${origin}</AllowedOrigin>` +
  '<AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedMethod>PUT</AllowedMethod>' +
  '<AllowedHeader>content-type</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds>' +
  '</CORSRule></CORSConfiguration>'

if (!checkOnly) {
  const put = await storage.fetchBucket('cors', {
    method: 'PUT',
    body: corsXml,
    headers: {
      'content-type': 'application/xml',
      'content-md5': createHash('md5').update(corsXml).digest('base64'),
    },
  })
  const putBody = await put.text()
  if (put.status === 401 || put.status === 403) {
    console.error(`\n✗ PutBucketCors bị từ chối (HTTP ${put.status}): key của bucket không có quyền sửa CORS.`)
    console.error('  Dự phòng: cài B2 CLI, chạy MỘT LẦN bằng master key ngay trong terminal (không lưu file):\n')
    const rules = [{
      corsRuleName: 'app-media',
      allowedOrigins: [origin],
      allowedOperations: ['s3_get', 's3_head', 's3_put'],
      allowedHeaders: ['content-type'],
      maxAgeSeconds: 3600,
    }]
    console.error(`    b2 bucket update --cors-rules '${JSON.stringify(rules)}' ${storage.bucket} allPrivate\n`)
    console.error('  Rồi kiểm lại: npm run media:cors -- --remote --origin <origin> --check\n')
    process.exit(1)
  }
  if (!put.ok) fail(`PutBucketCors thất bại: HTTP ${put.status} ${putBody}`)
  console.log('  ✓ PutBucketCors')

  const get = await storage.fetchBucket('cors')
  console.log(`  GetBucketCors (HTTP ${get.status}): ${await get.text()}`)
}

// Real preflights: rules set through the B2 native API never show up in GetBucketCors.
const probeUrl = objectUrl(env.endpoint, env.bucket, '_cors-probe/x.mp3')
async function preflight(from: string, method: string, headers?: string): Promise<string | null> {
  const res = await fetch(probeUrl, {
    method: 'OPTIONS',
    headers: {
      Origin: from,
      'Access-Control-Request-Method': method,
      ...(headers ? { 'Access-Control-Request-Headers': headers } : {}),
    },
  })
  await res.body?.cancel()
  return res.ok ? res.headers.get('access-control-allow-origin') : null
}

console.log('\n→ Thử preflight như trình duyệt')
const checks: [string, boolean][] = [
  ['PUT + content-type từ origin prod → cho phép', (await preflight(origin, 'PUT', 'content-type')) === origin],
  ['GET từ origin prod → cho phép', (await preflight(origin, 'GET')) === origin],
  ['PUT từ origin lạ → chặn', (await preflight('https://evil.example', 'PUT', 'content-type')) === null],
]
for (const [label, ok] of checks) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`)
const failed = checks.filter(([, ok]) => !ok).length
console.log(failed ? `\n✗ ${failed} preflight sai — CORS chưa đúng.\n` : '\n✓ CORS bucket đúng.\n')
process.exit(failed ? 1 : 0)
