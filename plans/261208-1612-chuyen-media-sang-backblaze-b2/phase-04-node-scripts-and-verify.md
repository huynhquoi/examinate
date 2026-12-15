# Phase 04 — Script Node + verify

## Context Links
- [plan.md](plan.md) (hợp đồng env) · [phase-01](phase-01-spike-and-env-contract.md)
- `scripts/lib/exam-import/upload-media.ts` (upload/xoá cho CLI) · `scripts/lib/local-supabase-env.ts` · `scripts/lib/remote-service-env.ts`

## Overview
- Priority: P1. Status: done (2026-12-15). Phụ thuộc: 01. Chạy song song với 02/03 được vì khác file.
- Sửa CLI import/delete và 6 verify script sang S3. Thêm verify bucket private và script sinh env local cho functions.

## Key Insights
- Node không resolve được `npm:` specifier, nên **không** import được `_shared/media-storage.ts`. **Đã làm khác plan gốc (không trùng lặp):** tách lõi `_shared/media-s3-core.ts` không import gì (`objectUrl`, `presign`, `deleteKeys`, `listKeys`), mỗi bên tự đưa client `aws4fetch` của mình vào. Bản Deno (`_shared/media-storage.ts`) và bản Node (`scripts/lib/media-storage.ts`, thêm `putObject`/`headObject`) chỉ còn là vỏ mỏng. Bảng MIME dùng chung qua `_shared/media-mime.ts`.
- Script chạy trên host, nên ở local `ENDPOINT` = `127.0.0.1:55321`. Không cần `INTERNAL`.
- Đổi chữ ký hàm: `uploadMedia(supabase, …)` / `deleteUploaded(supabase, …)` → nhận `MediaStorage` thay vì `SupabaseClient`.

## Requirements
- `readMediaEnv('local' | 'remote')`:
  - local: `endpoint` + key/region lấy từ `supabase status -o env` (tên biến đã chốt ở phase 01), bucket `exam-media`.
  - remote: `MEDIA_S3_*` trong `.env.db-remote`. Thiếu biến → báo đúng tên biến, `exit 1`.
- Ghi đè object được (PUT idempotent), tương đương `upsert: true` hiện nay.
- `verify:media-private` (local) và `verify:media-private:remote`, **tự đủ** — không cần object có sẵn, nên chạy được trên bucket B2 còn trống. Đây là bước thử B2 đầu tiên của runbook phase 06 (thay phần spike B2 đã bỏ ở phase 01):
  - PUT presigned một object thử `_verify/<uuid> (1) 'ă'.mp3` (≥ 100 byte, ký Content-Type `audio/mpeg`) → 2xx; PUT cùng URL với Content-Type khác → 403. Tên có dấu cách, `()`, `'` và Unicode để bắt lỗi encode/ký riêng của B2 (reviewer phase 02);
  - GET không ký → 401/403;
  - GET đã ký + `Range: bytes=0-99` → 206 và body dài 100 byte;
  - `listKeys('_verify/')` thấy key vừa tạo;
  - DELETE object thử trong `finally` — kể cả khi bước trước fail. Chỉ xoá đúng key vừa tạo.

## Related Code Files
**Tạo**
- `scripts/lib/media-storage.ts`: `presignGet`, `putObject`, `headObject`, `deleteObjects`, `listKeys`
- `scripts/lib/media-env.ts`: `readMediaEnv`
- `scripts/verify-media-private.ts`
- `scripts/write-local-functions-env.ts`: ghi `supabase/functions/.env` gồm `MEDIA_S3_*` local cộng `MEDIA_S3_INTERNAL_ENDPOINT`. Không in giá trị ra màn hình.
- `supabase/functions/.env.example`: chỉ tên biến (gitignore đã có `!.env*.example`)

**Sửa**
- `scripts/lib/local-supabase-env.ts`: thêm các trường S3 khi có
- `scripts/lib/exam-import/upload-media.ts`: S3 thay `supabase.storage`. Import `MIME_BY_EXT` từ `supabase/functions/_shared/media-mime.ts`, bỏ `BUCKET`
- `scripts/import-exam.ts`: truyền storage; dòng 155 in tên bucket từ env
- `scripts/delete-exam.ts:96`: `listKeys` + `deleteObjects`
- 6 verify script đang dùng `admin.storage`: `verify-dictation-fn.ts`, `verify-edit-exam.ts`, `verify-exam-import-e2e.ts`, `verify-import-exam-web.ts`, `verify-delete-exam.ts`, `verify-import-cleanup.ts`
- Kiểm assertion về dạng URL trong `verify-dictation-fn.ts`, `verify-dictation-submit.ts`, `verify-edit-dirty-state.ts` (grep `audioPath|signedUrl|startsWith('/')`). URL giờ là tuyệt đối
- `scripts/verify-client-key-guard.ts`: thêm check offline, fail nếu `src/` có chuỗi `MEDIA_S3` hoặc `VITE_MEDIA`
- `package.json`:
  - thêm `media:local-env`, `verify:media-private`, `verify:media-private:remote`
  - thêm `verify:media-private` vào `verify:all`, bản `:remote` vào `verify:all:remote`
- `.env.example` (root): một dòng comment, `MEDIA_S3_*` KHÔNG đặt ở đây, xem `supabase/functions/.env.example`

**Giữ nguyên:** `scripts/verify-client-key-lockdown.ts`. Nó kiểm bucket Supabase cũ không public, vẫn đúng chừng nào bucket đó còn tồn tại.

## Implementation Steps
1. `media-env.ts` + `media-storage.ts` (Node), viết theo sketch ở phase 02.
2. `write-local-functions-env.ts` → `npm run media:local-env` → restart `supabase functions serve`.
3. Chuyển `upload-media.ts`, `import-exam.ts`, `delete-exam.ts`.
4. Chuyển 6 verify script, sửa các assertion về dạng URL.
5. Viết `verify-media-private.ts`, nối vào `package.json`.
6. Chạy `npm run verify:offline`, sau đó `npm run verify:all` (local stack phải đang chạy).

## Todo List
- [x] media-env + media-storage (Node)
- [x] `media:local-env` + `supabase/functions/.env.example`
- [x] CLI import/delete sang S3
- [x] 6 verify script + assertion dạng URL
- [x] verify-media-private (local; remote chạy ở runbook phase 06)
- [x] Check `MEDIA_S3` trong `src/`
- [x] `verify:offline` và `verify:all` xanh

## Kết quả (2026-12-15)
- **Bug thật bắt được nhờ key đặc biệt:** `encodeURIComponent` để nguyên `!'()*`, còn SigV4 mã hoá chặt RFC 3986 → key kiểu `anh (1).png` (tên trình duyệt đặt cho file tải trùng) bị `403 SignatureDoesNotMatch`. Sửa `objectUrl` trong lõi chung (áp dụng cho cả Edge Functions). `verify:edit-exam` giờ upload `anh (1) 'x'.png` qua function thật.
- Supabase local từ chối key **không phải ASCII** (`InvalidKey`) — giới hạn có từ trước (Supabase Storage cũng vậy), không phải hồi quy. B2 nhận key UTF-8, nên `verify:media-private` chỉ thêm `ă` khi `--remote`.
- S3 DELETE idempotent: path không tồn tại tính là đã xoá. Nhánh "kho từ chối xoá → không nuốt lỗi" của `deleteUploaded` giữ bằng stub trong `verify:import-cleanup`.
- `media:local-env` ghi ra file trùng từng byte với bản viết tay ở phase 02 (mode 600, gitignored), không in giá trị.
- Thêm vào verify sẵn có: `verify:delete-exam` kiểm cả Edge Function xoá media S3 (trước chỉ kiểm DB); `verify:import-exam-web` PUT thật qua URL đã ký + `headObject` đúng Content-Type; `verify:exam-import` kiểm Content-Type audio trên S3.
- Kiểm: `tsc -b`, eslint, `deno check`/`deno lint` sạch. `verify:offline` 534 PASS. `verify:all` xanh (1549 PASS tới `verify:delete-exam`; lần đầu dừng ở đó vì canary dùng `ă` — sửa rồi chạy lại phần còn lại, xanh). Bucket local còn đúng 70 object của đề thật, không rác.
- Grep cổng `storage.from|admin.storage|BUCKET` trong `scripts` → 0 (`migrate-media-to-s3.ts` là việc phase 05).
- Sau review ([reviewer-261215-2130-phase04-node-scripts.md](reports/reviewer-261215-2130-phase04-node-scripts.md)):
  - `delete-exam`: mở storage **trước** câu hỏi xác nhận (thiếu `MEDIA_S3_*` → fail trước khi GV gõ "xoa"); `listKeys` lỗi → câu rõ "chưa xoá gì", không stack trace.
  - `readMediaEnv('remote')`: endpoint không phải `https://` → fail.
  - `putObject` huỷ body response khi thành công.
  - Đã thử bằng `.env.db-remote` giả (giá trị dummy, xoá ngay): http → fail; thiếu biến → chỉ in tên; `delete-exam --remote` fail trước prompt.
  - Bỏ qua: entity XML dạng số (key đã lọc, không xảy ra); comment inline trong `.env.db-remote` (parser có từ trước); `isPresignedUrlFor` so `endsWith` (caller luôn truyền key đủ `examId/…`); guard `src/` chỉ quét `.ts/.tsx` (Vite chỉ lộ `VITE_*`); XML lỗi in access key ID (không phải secret).

## Success Criteria
- `grep -rn "storage.from" scripts` chỉ còn `scripts/migrate-media-to-s3.ts` (phase 05).
- `npm run import:exam -- <fixture.xlsx> --media <dir>` ở local → object nằm trong bucket S3 local, học viên nghe được.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Verify script dọn rác sai prefix, xoá nhầm media đề thật ở local | Chỉ xoá theo danh sách key chính script vừa tạo, giống hiện nay. Không xoá theo prefix rộng |
| Trùng lặp wrapper Deno/Node bị lệch | Cùng tên hàm, cùng sketch. `verify:media-private` chạy qua cả hai đường (function ký, script kiểm) |

## Security Considerations
- `.env.db-remote` và `supabase/functions/.env` đều gitignored (đã kiểm tra: `.gitignore` dòng 9–11).
- Script không log key. Khi báo lỗi thiếu biến, chỉ in **tên** biến.

## Next Steps
- Phase 05 dùng `scripts/lib/media-storage.ts` để set CORS và copy media.
