# Phase 05 — CORS + copy media remote sang B2

## Context Links
- [phase-04](phase-04-node-scripts-and-verify.md) (`scripts/lib/media-storage.ts`, `media-env.ts`)
- [B2 S3 Put Bucket CORS](https://backblaze.com/apidocs/s3-put-bucket-cors) · [B2 CORS rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-rules)
- Origin production: xem Vercel Dashboard — repo PUBLIC nên KHÔNG ghi URL thật vào file tracked; dưới đây viết `<origin production>`

## Overview
- Priority: P1. Status: pending. Phụ thuộc: 04.
- Hai script vận hành, đều phải chạy **trước** khi deploy code mới:
  - Set CORS cho bucket B2.
  - Copy media của các đề đang có trên remote từ Supabase Storage sang B2, giữ nguyên key.

## Key Insights
- Key giữ nguyên `<examId>/<file>`, nên DB remote **không cần sửa một dòng nào**.
- Copy là thao tác cộng thêm: không xoá gì ở Supabase, chạy lại an toàn (bỏ qua object có cùng dung lượng). Đó cũng là đường rollback.
- Tải media từ Supabase tính vào 5 GB egress/tháng của Supabase. Remote hiện chỉ có vài đề nên không đáng kể. Chạy **một lần**.
- Danh sách `audio_url`/`image_url` trong DB có thể vượt 1000 dòng (khoảng 100 group/đề). Phải phân trang bằng `.range()` (NEVER-cap 1000 hàng của PostgREST).

## Requirements
- `npm run media:cors -- --remote`:
  - PutBucketCors với origin `<origin production>`, methods `GET HEAD PUT`, header `content-type`, `MaxAgeSeconds 3600`, có `Content-MD5`;
  - xong thì GetBucketCors và in quy tắc ra.
  - Không thêm `localhost`: local đi qua S3 của Supabase local.
- `npm run media:migrate -- --remote [--apply]`:
  - mặc định **dry-run**: in số object, tổng MB, số object đã có trên B2;
  - `--apply`: download từ Supabase (service role, `readRemoteServiceEnv`), rồi `putObject` sang B2 với MIME theo đuôi file;
  - cuối cùng **đối chiếu**: mọi key mà DB tham chiếu phải `HEAD` được trên B2. Còn thiếu → in danh sách, `exit 1`.
- Nếu phase 01 phải dùng MinIO cho local: script nhận thêm `--local` (Supabase local → MinIO).

## Related Code Files
**Tạo**
- `scripts/set-media-cors.ts`
- `scripts/migrate-media-to-s3.ts`: chỗ duy nhất còn được dùng `storage.from` (đọc bucket cũ)

**Sửa:** `package.json` (`media:cors`, `media:migrate`)

## Implementation Steps
1. Viết `set-media-cors.ts`, XML theo chuẩn AWS (B2 nhận cùng format).
2. Viết `migrate-media-to-s3.ts`:
   - liệt kê thư mục gốc rồi từng `examId` (`list` có `limit`/`offset`, lặp đến hết);
   - copy tuần tự, in tiến độ `i/N`;
   - đối chiếu DB↔B2.
3. Thử ở local trước. Không có MinIO thì chạy dry-run với nguồn là Supabase local và đích là local S3: cùng bucket, mọi object phải báo "đã có". Đây là phép thử logic liệt kê và đối chiếu.
4. **Remote, user chạy tối nay** (cần `MEDIA_S3_*` + `SUPABASE_SERVICE_ROLE_KEY` trong `.env.db-remote`):
   `media:cors --remote` → `media:migrate --remote` (dry) → `--apply` → `verify:media-private:remote`.

## Todo List
- [ ] `set-media-cors.ts`
- [ ] `migrate-media-to-s3.ts` (dry-run mặc định, chạy lại an toàn, đối chiếu DB)
- [ ] Thử ở local
- [ ] Chạy remote: CORS → migrate → verify

## Success Criteria
- GetBucketCors trả đúng quy tắc.
- Bước đối chiếu: 0 key thiếu. `verify:media-private:remote` xanh.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| Key giới hạn bucket không có quyền PutBucketCors (spike 01 trả lời) | Dự phòng: user cài B2 CLI, chạy **một lần** bằng master key trong terminal (không lưu file): `b2 bucket update --cors-rules '[{"corsRuleName":"app-upload","allowedOrigins":["<origin production>"],"allowedOperations":["s3_get","s3_head","s3_put"],"allowedHeaders":["content-type"],"maxAgeSeconds":3600}]' <bucket> allPrivate` |
| Copy dở dang (mất mạng) | Chạy lại được: bỏ qua object cùng dung lượng |
| Quên đối chiếu, đề cũ mất audio sau khi deploy | Đối chiếu là bước bắt buộc trong script, `exit 1` nếu thiếu |

## Security Considerations
- CORS chỉ mở cho origin prod, không dùng `*`.
- Service role key chỉ đọc từ `.env.db-remote`, theo mục "NỚI LỎNG CÓ Ý THỨC" trong `remote-service-env.ts`.

## Next Steps
- Phase 06: deploy code trong một đợt.
