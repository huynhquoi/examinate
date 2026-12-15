# Phase 01 — Spike S3 (local + B2) + chốt hợp đồng env

## Context Links
- [plan.md](plan.md): bảng hợp đồng env
- `supabase/config.toml` dòng 69: `[storage.s3_protocol] enabled = false`
- `scripts/lib/local-supabase-env.ts`: đọc `supabase status -o env`
- Tài liệu: [Supabase S3 auth](https://supabase.com/docs/guides/storage/s3/authentication), [B2 S3 API](https://www.backblaze.com/docs/cloud-storage-call-the-s3-compatible-api), [B2 CORS qua S3](https://backblaze.com/docs/cloud-storage-enable-cors-with-the-s3-compatible-api), [aws4fetch presign (mẫu R2)](https://developers.cloudflare.com/r2/examples/aws/aws4fetch)

## Overview
- Priority: P1, chặn mọi phase sau. Status: done (2026-12-15) — kết quả: [reports/spike-s3-results.md](reports/spike-s3-results.md).
- Thử thật trước khi code: chứng minh `aws4fetch` ký được GET/PUT/DELETE/LIST trên S3 local, đúng các header mà app sẽ dùng. Ra quyết định cuối cho local.
- **Không thử B2 ở phase này** (quyết định 2026-12-15): máy dev chỉ có env local, mọi bước chạm B2/prod chạy trên máy cá nhân của user. Bước thử B2 thành bước đầu runbook phase 06, qua `verify:media-private:remote` (phase 04) — chạy trước khi copy media hay deploy, nên B2 khác local thì prod chưa bị đụng.

## Key Insights
- Có báo cáo cộng đồng rằng S3 trên Supabase local hay lỗi chữ ký do Host header khi đi qua Kong. Vì vậy phải thử trước, không giả định.
- SigV4 ký cả Host. URL đưa cho trình duyệt ký theo `127.0.0.1:55321`. Lệnh mà Edge Function tự gọi (từ trong Docker) phải ký theo host mà container nhìn thấy, ví dụ `host.docker.internal:55321` (OrbStack hỗ trợ) hoặc `kong:8000`. Spike chọn cái chạy được.
- `aws4fetch` phải dùng `service: 's3'` để không bị encode path 2 lần. Encode từng đoạn key bằng `encodeURIComponent`, dùng URL dạng path-style `${endpoint}/${bucket}/${key}`.
- **Gotcha:** bật `[storage.s3_protocol]` trong `config.toml` thì `supabase config push` sẽ bật luôn S3 protocol trên remote. Remote không có S3 access key nào và RLS storage là deny-all, nên vô hại, nhưng phải ghi lại ở docs (phase 06).

## Requirements
- Local: S3 local chạy được GET (có `Range`), PUT (Content-Type đã ký), DELETE, ListObjectsV2.
- Trình duyệt: PUT từ `http://localhost:5173` tới S3 local qua được preflight CORS.

## Architecture
Script spike tạm đặt trong scratchpad, **không commit**: `spike-s3.ts` (Node + `aws4fetch`), chỉ chạy local. Lấy key từ `supabase status -o env` (spike xác nhận tên biến, dự kiến `S3_PROTOCOL_ACCESS_KEY_ID` / `S3_PROTOCOL_ACCESS_KEY_SECRET` / `S3_PROTOCOL_REGION`).

## Related Code Files
- Sửa: `supabase/config.toml` (`[storage.s3_protocol] enabled = true`)
- Thêm dependency: `aws4fetch` (devDependency, cho script Node). Phía Deno dùng `npm:aws4fetch@<version>`, ghim cùng phiên bản.
- Không file nào khác.

## Implementation Steps
1. Bật `s3_protocol` trong `config.toml`. Restart stack bằng `npm run db:stop && npm run db:start` **mà không reset DB** (memory: không `db:reset` khi chưa hỏi). Chạy `npx supabase status -o env`, ghi lại tên biến S3.
2. `npm i -D aws4fetch`.
3. Spike local: presign PUT một file mp3 nhỏ (ký Content-Type `audio/mpeg`) → `curl -T` với đúng header (200) và với header sai (403). Presign GET + `Range: bytes=0-99` → 206. LIST prefix → thấy key. DELETE → 204.
4. Spike local từ trong container edge runtime: chạy một function tạm (không commit) gọi LIST qua `host.docker.internal:55321/storage/v1/s3`, rồi thử `kong:8000`. Chốt giá trị `MEDIA_S3_INTERNAL_ENDPOINT`.
5. Spike CORS: mở `localhost:5173`, gọi `fetch(PUT presigned)` từ console, xác nhận local không bị chặn preflight.
6. Nếu local S3 thất bại không gỡ được trong khoảng 30 phút → **dùng phương án dự phòng: MinIO** (`docker run` cổng 9000, bucket `exam-media`). Code vẫn y hệt, chỉ đổi env. Phải copy media local hiện có sang MinIO bằng script ở phase 05 chạy ở chế độ local.
7. Ghi kết quả vào `plans/261208-1612-chuyen-media-sang-backblaze-b2/reports/spike-s3-results.md`. Cập nhật bảng env trong `plan.md` nếu có gì khác dự kiến.

## Todo List
- [x] Bật s3_protocol local, ghi tên biến trong `supabase status`
- [x] Spike local GET/Range/PUT/DELETE/LIST
- [x] Chốt `MEDIA_S3_INTERNAL_ENDPOINT` cho container
- [x] Spike PUT từ trình duyệt (CORS)
- [x] Ghi báo cáo spike, cập nhật bảng env

## Success Criteria
- Bảng env trong `plan.md` không còn ô "spike chốt" ở cột Local.
- Câu hỏi "key giới hạn bucket có set được CORS không" để lại cho runbook phase 06 (`media:cors --remote` trên máy cá nhân).

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Chữ ký S3 local lỗi qua Kong | Thử 2 host nội bộ. Không được → MinIO (bước 7) |
| B2 khác S3 local (header PUT, CORS, Range) mà chỉ lộ ra trên máy cá nhân | `verify:media-private:remote` là bước đầu runbook, trước migrate/deploy. Fail → sửa code, push, pull lại |
| B2 không chấp nhận PutBucketCors bằng key bucket | Phase 05 dùng đường dự phòng: B2 CLI với master key chạy 1 lần trong terminal của user, không lưu |
| Restart stack làm mất function serve | Restart lại `supabase functions serve` từ repo này (memory `local-stack-orbstack-edge-runtime`) |

## Security Considerations
- Spike đọc key từ `supabase status`, **không in key ra log**. Script spike không commit.

## Next Steps
- Phase 02 và 04 bắt đầu với hợp đồng env đã chốt.
