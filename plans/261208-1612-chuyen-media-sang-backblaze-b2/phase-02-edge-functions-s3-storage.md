# Phase 02 — Edge Functions ký/xoá qua S3

## Context Links
- [plan.md](plan.md) (trục chung, hợp đồng env) · [phase-01](phase-01-spike-and-env-contract.md) (kết quả spike)
- Hiện tại: `supabase/functions/_shared/signed-urls.ts` (`BUCKET`, `SIGNED_URL_TTL_SECONDS`, `signMediaPaths`)

## Overview
- Priority: P1. Status: done (2026-12-15). Phụ thuộc: 01.
- Thay toàn bộ lời gọi `admin.storage` trong Edge Functions bằng một module S3 dùng chung.

## Key Insights
- `signMediaPaths` hiện trả path **tương đối**, vì trong edge runtime local `SUPABASE_URL` là `http://kong:8000`. Presigned S3 trả URL **tuyệt đối** ký theo `MEDIA_S3_ENDPOINT` mà trình duyệt gọi được. Đây là lý do client phải đổi ở phase 03.
- Supabase `createSignedUrls` trả `null` cho file thiếu, còn presign S3 không kiểm tra file có tồn tại hay không. Hệ quả: mất cảnh báo "file thiếu" lúc ký, file thiếu sẽ thành 404 lúc phát. Bù lại bằng bước đối chiếu DB↔bucket ở phase 05 và validator của importer (đã kiểm file tồn tại).
- Với B2, DELETE trên bucket có version chỉ tạo **hide marker**. Lifecycle "Keep only the last version" mà user đã bật sẽ dọn sau 1 ngày, code không cần làm gì.
- Xoá từng object bằng `DELETE`, tối đa 10 lời gọi song song. Không dùng `DeleteObjects` vì nó bắt header `Content-MD5`. Một đề chỉ khoảng 70 file nên vẫn đơn giản.

## Requirements
- Tạo `_shared/media-storage.ts` với các hàm:
  - `presignGet(keys[]) → Map<key, url>` (TTL 3h)
  - `presignPut(key, contentType) → url` (TTL 2h, ký Content-Type)
  - `deleteObjects(keys[]) → { errors: string[] }` (mỗi phần tử "key (lý do)"; 404 coi như đã xoá)
  - `listKeys(prefix) → string[]` (xử lý `IsTruncated`)
- Env thiếu → ném lỗi rõ tên biến ngay lúc gọi lần đầu, function trả 500 `server_error` như hiện nay.
- Upload chỉ nhận đuôi file trong allowlist. MIME lấy từ một bảng duy nhất `_shared/media-mime.ts` (file TS thuần, không import gì).

## Architecture
```ts
// _shared/media-storage.ts (sketch)
import { AwsClient } from 'npm:aws4fetch@1.0.20'
const cfg = readMediaEnv()            // MEDIA_S3_*; INTERNAL defaults to ENDPOINT
const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region })
const objectUrl = (base: string, key: string) =>
  `${base}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`

async function presign(method: 'GET' | 'PUT', key: string, ttl: number, contentType?: string) {
  const url = new URL(objectUrl(cfg.endpoint, key))
  url.searchParams.set('X-Amz-Expires', String(ttl))
  const headers = contentType ? { 'content-type': contentType } : undefined
  // allHeaders: aws4fetch skips content-type by default, so the PUT would accept any file type
  const signed = await client.sign(new Request(url, { method, headers }), { aws: { signQuery: true, allHeaders: true } })
  return signed.url
}
// delete/list use client.fetch against cfg.internalEndpoint
```
Response `import-exam?action=upload-urls` và `edit-exam?action=upload-media` đổi từ `{ name, path, token }` sang **`{ name, path, url, contentType }`**.

## Related Code Files
**Tạo**
- `supabase/functions/_shared/media-storage.ts`
- `supabase/functions/_shared/media-mime.ts`: chuyển `MIME_BY_EXT` vào đây. Script Node import thẳng file này qua đuôi `.ts` (tsx chạy được), nên chỉ còn một nguồn.

**Sửa**
- `_shared/signed-urls.ts`: `signMediaPaths(paths)` gọi `presignGet`, **bỏ tham số `admin`**. `SIGNED_URL_TTL_SECONDS` thành hằng nội bộ (không ai import). Bỏ `BUCKET` và `toRelativePath`.
- 8 chỗ gọi `signMediaPaths` (bỏ đối số `admin`):
  - `practice-start/index.ts:113`
  - `practice-exam/answers-action.ts:33`
  - `_shared/practice-review-payload.ts:109`
  - `dictation-start/index.ts:49`
  - `dictation-history/detail-action.ts:42`
  - `teacher-attempt-detail/index.ts:116`
  - `edit-exam/read-exam-action.ts:33`
  - còn lại: chạy `grep -rn signMediaPaths` để chắc chắn đủ
- `import-exam/index.ts:55`: `createSignedUploadUrl` → `presignPut`. Đuôi file không nằm trong allowlist → 400.
- `edit-exam/upload-media-action.ts:30`: như trên.
- `edit-exam/save-group-action.ts:111`: `removeOrphans` → `deleteObjects`. Vẫn best-effort, chỉ log.
- `delete-exam/index.ts:87-92`: `list` + `remove` → `listKeys(`${examId}/`)` + `deleteObjects`. Giữ nguyên hợp đồng lỗi: xoá media lỗi → 500, chưa xoá gì trong DB.

## Implementation Steps
1. Tạo `media-mime.ts` (copy bảng từ `scripts/lib/exam-import/upload-media.ts`) và `media-storage.ts` theo sketch, kèm parse XML `ListObjectsV2` bằng regex `<Key>`, `<IsTruncated>`, `<NextContinuationToken>`.
2. Viết lại `signed-urls.ts`. Sửa các chỗ gọi.
3. Sửa 4 chỗ upload/xoá.
4. `deno check` toàn bộ functions đã đổi.
5. Tạo `supabase/functions/.env` (gitignored) bằng script ở phase 04 hoặc viết tay theo bảng env. Restart `supabase functions serve`.
6. Smoke local: `practice-start` trả URL tuyệt đối, `curl` URL đó + `Range` → 206.

## Todo List
- [x] `_shared/media-mime.ts` + `_shared/media-storage.ts`
- [x] `signed-urls.ts` + các chỗ gọi `signMediaPaths`
- [x] import-exam / edit-exam upload → presign PUT
- [x] save-group / delete-exam → delete/list qua S3
- [x] `deno check` sạch, smoke local

## Kết quả (2026-12-15)
- `deno check` + `deno lint` sạch. Grep cổng (`storage.from|createSigned|BUCKET`) trong `supabase/functions` → 0.
- `supabase/functions/.env` viết tay từ `supabase status` (gitignored). Script `media:local-env` + `.env.example` vẫn là việc của phase 04.
- Smoke local qua function thật (script tạm, không commit):
  - `practice-exam` answers: 70 URL tuyệt đối, TTL 10800, cả 70 → 206 với `Range`; URL không ký → 403.
  - `import-exam?action=upload`: đuôi lạ → 400; `.MP3` → `audio/mpeg`; PUT sai Content-Type → 403.
  - `edit-exam?action=upload-media`: key có tiền tố uuid, PUT 200.
  - `delete-exam`: list + delete qua `host.docker.internal` trong container, object + hàng `exams` đều mất.
- **Frontend tạm hỏng tới phase 03**: client còn ghép URL tương đối và upload bằng `token`.
- Phase 04 sửa thêm ở lõi chung: `objectUrl` mã hoá chặt RFC 3986 (`!'()*` → `%XX`); trước đó key có `(` `)` `'` bị `403 SignatureDoesNotMatch`. Code mẫu ở trên là bản cũ.

## Success Criteria
- `grep -rn "storage.from\|createSigned" supabase/functions` → 0.
- `verify:practice-fn`, `verify:dictation-fn`, `verify:teacher-attempt-detail` xanh sau khi phase 04 sửa xong phía script.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Ký sai do encode key (tên file có dấu cách/Unicode) | Encode từng đoạn, `service:'s3'`. Thêm 1 case tên có dấu cách vào verify |
| Cold start nặng thêm | `aws4fetch` rất nhỏ, ký 54 URL chỉ là HMAC, không gọi mạng |
| Quên một chỗ gọi `admin.storage` | Lấy grep ở Success Criteria làm cổng |

## Security Considerations
- Mọi gate cũ giữ nguyên: identityToken, `is_disabled`, quyền sở hữu đề/học sinh chạy **trước** khi ký URL.
- URL presign lộ `X-Amz-Credential` (access key **ID**). Đây là chuẩn SigV4, không phải bí mật. Secret không bao giờ rời function.
- PUT ký kèm Content-Type nên chặn được upload sai loại file. **Không chặn được dung lượng** (presigned PUT không có policy). Chấp nhận, vì URL chỉ cấp cho GV chủ đề và hết hạn sau 2h.

## Next Steps
- Phase 03 đổi client theo response mới.
