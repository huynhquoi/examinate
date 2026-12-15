---
title: "Chuyển media đề từ Supabase Storage sang Backblaze B2"
description: "Audio + ảnh đề đi qua S3 API (presigned URL) — remote là bucket B2 private, local là S3 protocol của Supabase local. DB không đổi: object key giữ nguyên `<examId>/<file>`."
status: implemented-locally-remote-pending
priority: P1
effort: 10h
branch: feat/media-backblaze-b2
tags: [storage, edge-functions, frontend, scripts, ops]
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off)"
created: 2026-12-08
phases:
  - { id: "01", name: "Spike S3 local + chốt hợp đồng env", status: done }
  - { id: "02", name: "Edge Functions ký/xoá qua S3", status: done }
  - { id: "03", name: "Client: mediaUrl + upload PUT", status: done }
  - { id: "04", name: "Script Node + verify", status: done }
  - { id: "05", name: "CORS + copy media remote sang B2", status: done }
  - { id: "06", name: "Docs + runbook triển khai", status: done }
---

# Chuyển media đề sang Backblaze B2

## Vì sao

Khoảng 70 đề sắp nhập. Đề thật duy nhất ở local đo được 40,6 MB audio (~109 kbps, 52 phút nghe) và 3,3 MB ảnh.
- 70 đề chiếm 2–3 GB, trong khi Supabase Free chỉ có **1 GB storage** và 5 GB egress/tháng. Nén 32 kbps vẫn vượt.
- **B2 Free có 10 GB, không cần thẻ.** Egress miễn phí tới 3 lần dung lượng đang lưu.
- Egress miễn phí ≈ 3 lần dung lượng đang lưu, tức **≈ 3 × số đề** lượt full test mỗi tháng cho cả lớp, bất kể bitrate (70 đề ≈ 210 lượt). Một lượt full test tốn băng thông bằng khoảng 50 đoạn nghe điền từ. Vượt mức thì giá $0,01/GB.
- R2 bị loại vì có thể bị đòi thẻ. Firebase cần gói Blaze. Drive đã bị loại ở §6. GitHub phạm NEVER #4.
- User đã tạo bucket B2 ngày 2026-12-08: Private, lifecycle "Keep only the last version", key chỉ cấp cho 1 bucket.

**Luật:** [CLAUDE.md](../../CLAUDE.md) §2 (NEVER #1, #3, #4), §6, §9. File < 200 dòng, kebab-case, comment tiếng Anh một dòng.

## Trục chung

1. **Một đường code S3 duy nhất.** Remote dùng B2, local dùng S3 protocol của Supabase local (bucket `exam-media` sẵn có, media local giữ nguyên). Đổi nhà cung cấp chỉ là đổi env. Không có adapter hai backend.
2. **DB không đổi.** `audio_url`/`image_url` vẫn là object key `<examId>/<file>`. Không có migration SQL.
3. **Ký URL không cần gọi mạng.** Presign GET/PUT là phép HMAC thuần (thư viện `aws4fetch`). Chỉ xoá và liệt kê file mới gọi tới storage.
4. Presigned GET giữ **TTL 3 giờ** như §6. Presigned PUT có TTL 2 giờ và **ký kèm Content-Type** lấy từ allowlist đuôi file, nên client không đổi được loại file.
5. Secret `MEDIA_S3_SECRET_ACCESS_KEY` chỉ được nằm trong Edge Function secrets và các file env đã gitignore. **Không bao giờ có tiền tố `VITE_`.** Đây là phần mở rộng của NEVER #1.
6. Bucket Supabase `exam-media` trên remote **giữ nguyên ít nhất 2 tuần** sau khi chuyển, làm đường rollback. Việc xoá là một quyết định riêng.
7. **Hai máy** (quyết định 2026-12-15). Máy dev chỉ có env local: phase 01–05 viết và thử hết ở đó trên S3 local, không đụng B2. Chỉ có **một bucket B2, cho prod**. Mọi bước chạm B2/prod (thử B2, CORS, copy media, secrets, deploy) chạy trên máy cá nhân của user theo runbook phase 06, bắt đầu bằng `verify:media-private:remote`.

## Hợp đồng env (chốt ở phase 01)

| Biến | Remote (B2) | Local (Supabase S3) |
|---|---|---|
| `MEDIA_S3_ENDPOINT` | `https://s3.<region>.backblazeb2.com` | `http://127.0.0.1:55321/storage/v1/s3` |
| `MEDIA_S3_INTERNAL_ENDPOINT` | (bỏ trống, mặc định = ENDPOINT) | `http://host.docker.internal:55321/storage/v1/s3` (spike: `kong:8000` bị 403 sai chữ ký) |
| `MEDIA_S3_REGION` | `us-west-004` (hoặc region thật) | `local` (`S3_PROTOCOL_REGION`) |
| `MEDIA_S3_BUCKET` | tên bucket B2 | `exam-media` |
| `MEDIA_S3_ACCESS_KEY_ID` / `MEDIA_S3_SECRET_ACCESS_KEY` | keyID / applicationKey | `S3_PROTOCOL_ACCESS_KEY_ID` / `S3_PROTOCOL_ACCESS_KEY_SECRET` trong `supabase status -o env` |
| `VITE_MEDIA_ORIGIN` (**frontend, công khai**) | `https://s3.<region>.backblazeb2.com` (Vercel env) | bỏ trống (cùng origin với Supabase local) |

**CSP:** `vite.config.ts` (`cspPlugin`, chỉ chạy lúc build) chỉ cho `img-src`/`media-src`/`connect-src` tới origin Supabase. Vì vậy **link B2 sẽ bị chặn trên production** dù lúc dev vẫn chạy bình thường. `VITE_MEDIA_ORIGIN` được thêm vào cả 3 directive (phase 03).

`ENDPOINT` dùng để ký URL mà **trình duyệt** sẽ gọi. `INTERNAL_ENDPOINT` dùng cho các lệnh xoá/liệt kê mà **Edge Function tự gọi** từ trong Docker, nơi `127.0.0.1` trỏ vào chính container chứ không phải máy host. Lý do tách hai biến: SigV4 ký cả header Host.

## Phases

| # | Phase | Effort | Phụ thuộc |
|---|---|---|---|
| 01 | [Spike + hợp đồng env](phase-01-spike-and-env-contract.md) | 1.5h | — |
| 02 | [Edge Functions qua S3](phase-02-edge-functions-s3-storage.md) | 2.5h | 01 |
| 03 | [Client mediaUrl + upload PUT](phase-03-client-media-url-and-upload.md) | 1h | 02 (shape response) |
| 04 | [Script Node + verify](phase-04-node-scripts-and-verify.md) | 2.5h | 01 (chạy song song với 02/03 được) |
| 05 | [CORS + copy media remote](phase-05-cors-and-migrate-remote-media.md) | 1.5h | 04 |
| 06 | [Docs + runbook](phase-06-docs-and-rollout-runbook.md) | 1h | 02–05 |

## Đo thành công

- `grep -rn "storage.from\|uploadToSignedUrl\|createSignedUrls" src supabase/functions scripts` ra **0 kết quả**, trừ 2 chỗ: script copy media ở phase 05 và check lockdown bucket Supabase cũ.
- `npm run verify:all` xanh ở local qua S3. `npm run verify:media-private` xanh ở cả local lẫn remote: URL không ký → 401/403; URL ký + `Range` → 206.
- Trên remote, học viên nghe được audio, tua được, thấy ảnh. GV import đề mới và thay ảnh ở trang sửa đề được. Object mới nằm trên B2, Supabase Storage không có object mới.

## Liên quan

- Kế hoạch **nhập hàng loạt ~70 đề** (chưa viết) chỉ đẩy lên remote **sau khi plan này xong**. Nhập vào local thì làm được song song.
- Deploy đang chờ (memory `vercel-deploy-pending`): các functions `dictation-history`, `teacher-attempt-detail`, `student-home` chưa lên remote. Plan này gộp chúng vào cùng đợt deploy ở phase 06.
- Không plan nào đang mở chạm tới storage, nên không có `blockedBy`/`blocks`.
