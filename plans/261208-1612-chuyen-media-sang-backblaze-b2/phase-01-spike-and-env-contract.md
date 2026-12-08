# Phase 01 — Spike S3 (local + B2) + chốt hợp đồng env

## Context Links
- [plan.md](plan.md): bảng hợp đồng env
- `supabase/config.toml` dòng 69: `[storage.s3_protocol] enabled = false`
- `scripts/lib/local-supabase-env.ts`: đọc `supabase status -o env`
- Tài liệu: [Supabase S3 auth](https://supabase.com/docs/guides/storage/s3/authentication), [B2 S3 API](https://www.backblaze.com/docs/cloud-storage-call-the-s3-compatible-api), [B2 CORS qua S3](https://backblaze.com/docs/cloud-storage-enable-cors-with-the-s3-compatible-api), [aws4fetch presign (mẫu R2)](https://developers.cloudflare.com/r2/examples/aws/aws4fetch)

## Overview
- Priority: P1, chặn mọi phase sau. Status: pending.
- Thử thật trước khi code: chứng minh `aws4fetch` ký được GET/PUT/DELETE/LIST trên **cả hai** endpoint, đúng các header mà app sẽ dùng. Ra quyết định cuối cho local.

## Key Insights
- Có báo cáo cộng đồng rằng S3 trên Supabase local hay lỗi chữ ký do Host header khi đi qua Kong. Vì vậy phải thử trước, không giả định.
- SigV4 ký cả Host. URL đưa cho trình duyệt ký theo `127.0.0.1:54321`. Lệnh mà Edge Function tự gọi (từ trong Docker) phải ký theo host mà container nhìn thấy, ví dụ `host.docker.internal:54321` (OrbStack hỗ trợ) hoặc `kong:8000`. Spike chọn cái chạy được.
- `aws4fetch` phải dùng `service: 's3'` để không bị encode path 2 lần. Encode từng đoạn key bằng `encodeURIComponent`, dùng URL dạng path-style `${endpoint}/${bucket}/${key}`.
- **Gotcha:** bật `[storage.s3_protocol]` trong `config.toml` thì `supabase config push` sẽ bật luôn S3 protocol trên remote. Remote không có S3 access key nào và RLS storage là deny-all, nên vô hại, nhưng phải ghi lại ở docs (phase 06).

## Requirements
- Local: S3 local chạy được GET (có `Range`), PUT (Content-Type đã ký), DELETE, ListObjectsV2.
- B2: chạy được các thao tác như local. Thêm: URL không ký → 401/403 (bucket private). PutBucketCors bằng key giới hạn bucket → ghi kết quả (được hay 403).
- Trình duyệt: PUT từ `http://localhost:5173` tới S3 local qua được preflight CORS.

## Architecture
Script spike tạm đặt trong scratchpad, **không commit**: `spike-s3.ts` (Node + `aws4fetch`), nhận `--target local|remote`.
- `local`: lấy key từ `supabase status -o env` (spike xác nhận tên biến, dự kiến `S3_PROTOCOL_ACCESS_KEY_ID` / `S3_PROTOCOL_ACCESS_KEY_SECRET` / `S3_PROTOCOL_REGION`).
- `remote`: đọc `MEDIA_S3_*` từ `.env.db-remote`.

## Related Code Files
- Sửa: `supabase/config.toml` (`[storage.s3_protocol] enabled = true`)
- Thêm dependency: `aws4fetch` (devDependency, cho script Node). Phía Deno dùng `npm:aws4fetch@<version>`, ghim cùng phiên bản.
- Không file nào khác.

## Implementation Steps
1. Bật `s3_protocol` trong `config.toml`. Restart stack bằng `npm run db:stop && npm run db:start` **mà không reset DB** (memory: không `db:reset` khi chưa hỏi). Chạy `npx supabase status -o env`, ghi lại tên biến S3.
2. `npm i -D aws4fetch`.
3. Spike local: presign PUT một file mp3 nhỏ (ký Content-Type `audio/mpeg`) → `curl -T` với đúng header (200) và với header sai (403). Presign GET + `Range: bytes=0-99` → 206. LIST prefix → thấy key. DELETE → 204.
4. Spike local từ trong container edge runtime: chạy một function tạm (không commit) gọi LIST qua `host.docker.internal:54321/storage/v1/s3`, rồi thử `kong:8000`. Chốt giá trị `MEDIA_S3_INTERNAL_ENDPOINT`.
5. Spike B2 (`--target remote`): chạy lại các bước như bước 3, cộng `curl` URL không ký → 401/403, cộng PutBucketCors thử bằng key bucket.
6. Spike CORS: mở `localhost:5173`, gọi `fetch(PUT presigned)` từ console, xác nhận local không bị chặn preflight.
7. Nếu local S3 thất bại không gỡ được trong khoảng 30 phút → **dùng phương án dự phòng: MinIO** (`docker run` cổng 9000, bucket `exam-media`). Code vẫn y hệt, chỉ đổi env. Phải copy media local hiện có sang MinIO bằng script ở phase 05 chạy ở chế độ local.
8. Ghi kết quả vào `plans/261208-1612-chuyen-media-sang-backblaze-b2/reports/spike-s3-results.md`. Cập nhật bảng env trong `plan.md` nếu có gì khác dự kiến.

## Todo List
- [ ] Bật s3_protocol local, ghi tên biến trong `supabase status`
- [ ] Spike local GET/Range/PUT/DELETE/LIST
- [ ] Chốt `MEDIA_S3_INTERNAL_ENDPOINT` cho container
- [ ] Spike B2 + kiểm tra private + PutBucketCors
- [ ] Spike PUT từ trình duyệt (CORS)
- [ ] Ghi báo cáo spike, cập nhật bảng env

## Success Criteria
- Bảng env trong `plan.md` không còn ô "spike chốt".
- Có câu trả lời có/không: key bucket có set được CORS không.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Chữ ký S3 local lỗi qua Kong | Thử 2 host nội bộ. Không được → MinIO (bước 7) |
| B2 không chấp nhận PutBucketCors bằng key bucket | Phase 05 dùng đường dự phòng: B2 CLI với master key chạy 1 lần trong terminal của user, không lưu |
| Restart stack làm mất function serve | Restart lại `supabase functions serve` từ repo này (memory `local-stack-orbstack-edge-runtime`) |

## Security Considerations
- Spike đọc key từ file env, **không in key ra log**. Script spike không commit.
- Object test trên B2 dùng prefix `spike/`, xoá ngay sau khi chạy xong.

## Next Steps
- Phase 02 và 04 bắt đầu với hợp đồng env đã chốt.
