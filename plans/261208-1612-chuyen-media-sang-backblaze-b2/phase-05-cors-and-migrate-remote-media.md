# Phase 05 — CORS + copy media remote sang B2

## Context Links
- [phase-04](phase-04-node-scripts-and-verify.md) (`scripts/lib/media-storage.ts`, `media-env.ts`)
- [B2 S3 Put Bucket CORS](https://backblaze.com/apidocs/s3-put-bucket-cors) · [B2 CORS rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-rules)
- Origin production: xem Vercel Dashboard — repo PUBLIC nên KHÔNG ghi URL thật vào file tracked; dưới đây viết `<origin production>`

## Overview
- Priority: P1. Status: done phần code (2026-12-15); chạy remote theo runbook phase 06. Phụ thuộc: 04.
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
1. Viết `set-media-cors.ts`, XML theo chuẩn AWS (B2 nhận cùng format). Origin nhận qua cờ bắt buộc `--origin <origin production>`, không hardcode (repo PUBLIC).
2. Viết `migrate-media-to-s3.ts`:
   - liệt kê thư mục gốc rồi từng `examId` (`list` có `limit`/`offset`, lặp đến hết);
   - copy tuần tự, in tiến độ `i/N`;
   - đối chiếu DB↔B2.
3. Thử ở local trước. Không có MinIO thì chạy dry-run với nguồn là Supabase local và đích là local S3: cùng bucket, mọi object phải báo "đã có". Đây là phép thử logic liệt kê và đối chiếu.
4. **Remote: user chạy trên máy cá nhân** theo runbook phase 06 (máy dev không có env remote). Code viết và thử xong ở local, mang qua bằng git.

## Todo List
- [x] `set-media-cors.ts`
- [x] `migrate-media-to-s3.ts` (dry-run mặc định, chạy lại an toàn, đối chiếu DB)
- [x] Thử ở local
- [ ] Chạy remote: CORS → migrate → verify

## Kết quả (2026-12-15)
- **Làm khác plan gốc, có lý do:**
  - Copy **chỉ các key DB tham chiếu** (`audio_url`/`image_url`), không liệt kê cả bucket: DB là nguồn sự thật, rác mồ côi không sang B2. Chỉ liệt kê Supabase theo thư mục `examId` có trong DB (lấy dung lượng + phát hiện key hỏng).
  - "Đã có" = key có trong `listKeys` của đích, không so dung lượng: S3 PUT là nguyên tử, có key là có đủ byte. Liệt kê (Class C, 1 lần/1000 key) thay vì `HEAD` từng key.
  - Key DB tham chiếu mà Supabase **không có**: cảnh báo "hỏng từ trước", **không** làm fail (trên Supabase cũng không phát được, migrate không làm tệ hơn). Exit 1 chỉ khi key có ở Supabase mà đích còn thiếu.
  - `media:cors` bắt buộc `--remote` (S3 Supabase local hiểu `PUT ?cors` thành CreateBucket → 409). Sau khi set, script gửi **preflight thật** (OPTIONS) thay vì chỉ tin GetBucketCors: quy tắc đặt qua B2 CLI (native) không hiện trong GetBucketCors của S3. Cờ `--check` chỉ chạy preflight.
  - Code `storage.from` nằm ở `scripts/lib/media-migration.ts` (CLI `migrate-media-to-s3.ts` gọi lib) — chỗ duy nhất còn đọc bucket cũ.
- Tài liệu B2 (đọc 2026-12-15): Class B (GET/HEAD) và Class C (list, CORS) hiện **miễn phí, không trần ngày** → học viên phát audio không đụng giới hạn giao dịch.
- Thử ở local:
  - dry-run và `--apply` (nguồn = đích cùng bucket): 70 key đã có, exit 0. Bắt được 60 key `_fixtures/full-exam/…` của đề test `[PRACTICE-SCOPE]` còn sót từ 2026-09 (có 2 lượt dictation nên verify không dọn được) → báo đúng là hỏng từ trước.
  - Copy thật qua lib sang bucket tạm: 70 object trong 0,9s, trùng từng byte, Content-Type đúng (`audio/mpeg`, `image/jpeg`), chạy lại 0 key cần copy, dung lượng tải về lệch list → báo lỗi. Bucket tạm đã xoá.
  - `media:cors` với mock HTTPS S3 (script tạm, không commit): PUT có chữ ký SigV4 + `Content-MD5` đúng; preflight prod PUT/GET → cho phép, origin lạ → chặn; nhánh 403 in lệnh B2 CLI dự phòng; origin có path hoặc `http://` → từ chối.
- Runbook phase 06: thêm bước chạy lại `media:migrate --apply` ngay sau deploy (bắt media GV upload giữa lúc migrate và lúc deploy).
- Sau review ([reviewer-261215-2100-phase05-cors-migrate.md](reports/reviewer-261215-2100-phase05-cors-migrate.md)):
  - **H1 (sửa):** liệt kê nguồn chỉ theo đoạn đầu của key → key lồng sâu hơn `examId/file` không bao giờ được tìm thấy, bị coi là "hỏng", không copy, mà vẫn exit 0 (✓ giả). Giờ liệt kê theo đúng thư mục cha của key. Đã thử: key 3 tầng có `(1)` và key ở gốc bucket đều tìm thấy, đúng dung lượng.
  - **H2 (sửa):** mọi key bị coi là "không có trên Supabase" được kiểm lại từng cái bằng `info()`; nếu thật ra có → liệt kê sai → **dừng, exit 1**. Dùng `info()` vì `exists()` trả lỗi 400 trơn cho object thiếu, không phân biệt được với lỗi thật. 60 key fixture ở local xác nhận thiếu thật (404).
  - **M1 (sửa):** phân trang PostgREST và Storage dừng ở trang **rỗng**, không dừng ở trang ngắn (server tự cắt dưới 1000 thì không sót).
  - **M3 (sửa):** PutBucketCors trả 401 cũng in lệnh B2 CLI dự phòng như 403.
  - Bỏ qua: so dung lượng khi đã có key (M2 — key không bao giờ được ghi lại: sửa đề dùng tiền tố uuid, import tạo `examId` mới); in `apiUrl` ra terminal của chính user (L1 — `import-exam`/`delete-exam` cũng in); `ExposeHeaders` (L4 — client không đọc header S3 qua fetch).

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
