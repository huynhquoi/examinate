# Phase 03 — Client: mediaUrl + upload PUT

## Context Links
- [phase-02](phase-02-edge-functions-s3-storage.md) (response upload mới `{ name, path, url, contentType }`)
- `src/features/exam/exam-api.ts:7`: `mediaUrl = (p) => `${SUPABASE_URL}${p}``

## Overview
- Priority: P1. Status: done (2026-12-15). Phụ thuộc: 02.
- Hai chỗ đổi: `mediaUrl` nhận URL tuyệt đối, và upload của GV chuyển từ `uploadToSignedUrl` sang `fetch PUT`.

## Key Insights
- `mediaUrl` là điểm nghẽn duy nhất phía client. Nó được dùng ở `use-sequential-audio`, `use-audio-preload`, `passage-panel`, `review-group-card`, `dictation-player`. Sửa một chỗ là đủ.
- **Phải chạy được với cả hai kiểu URL.** URL tuyệt đối thì giữ nguyên. Path tương đối thì vẫn ghép `SUPABASE_URL`. Nhờ vậy frontend mới chạy được với functions cũ trong khoảng giữa hai lần deploy (phase 06).
- `<audio>` và `<img>` không đặt `crossorigin` nên GET không cần CORS. Chỉ PUT từ trang GV mới cần CORS (phase 05).

## Requirements
- `mediaUrl(p)`: `/^https?:\/\//.test(p) ? p : `${SUPABASE_URL}${p}``, kèm comment một dòng tiếng Anh giải thích lý do.
- `uploadMedia` (`import-api.ts`) và `uploadMediaFile` (`edit-api.ts`): `fetch(up.url, { method: 'PUT', body: file, headers: { 'Content-Type': up.contentType } })`. `!res.ok` → lỗi kèm status, giữ đúng câu thông báo tiếng Việt hiện có.
- Type `UploadPlan.uploads[]` / `MediaUpload`: `token` → `url` + `contentType`.
- **CSP** (`vite.config.ts`, `cspPlugin`): thêm origin lấy từ `VITE_MEDIA_ORIGIN` vào `img-src`, `media-src`, `connect-src`. Parse bằng `new URL(...).origin` giống cách đang làm với `VITE_SUPABASE_URL`. Bỏ trống thì không thêm gì. **Không** khai báo trong `src/vite-env.d.ts`: chỉ `vite.config.ts` đọc biến này, và check ở phase 04 fail nếu `src/` có chuỗi `VITE_MEDIA`.

## Related Code Files
- Sửa: `vite.config.ts` (CSP), `src/vite-env.d.ts`, `.env.remote.example`, `src/features/exam/exam-api.ts`, `src/features/teacher/import/import-api.ts`, `src/features/teacher/edit/edit-api.ts`, cùng file type tương ứng (grep `token` trong `features/teacher`).
- Xoá: `src/features/teacher/import/media-bucket.ts`, nếu sau khi sửa không còn ai import (grep `media-bucket`).
- Không đụng TanStack Query của route học sinh (§7).

## Implementation Steps
1. Sửa `mediaUrl`.
2. Sửa type upload và hai hàm upload. Bỏ import `supabase`/`BUCKET` nếu không còn dùng.
3. `npx tsc -b`, `npx eslint` các file đã đổi.
4. Smoke local:
   - Trang `/teacher/exams/new` import một đề fixture → object xuất hiện trong bucket local.
   - Trang sửa đề thay một ảnh → ảnh mới hiển thị, ảnh cũ bị xoá (orphan cleanup).
   - Học viên làm Part 1 → audio phát, tua được, ảnh hiện.

## Todo List
- [x] `mediaUrl` chạy được với cả hai kiểu URL
- [x] Upload PUT ở import + edit
- [x] Dọn `media-bucket.ts` nếu thừa
- [x] tsc/eslint sạch, smoke 3 luồng

## Kết quả (2026-12-15)
- Upload dùng chung `src/features/teacher/import/signed-upload.ts` (`SignedUpload`, `putSignedUpload`) thay cho `media-bucket.ts` (đã xoá). Type `MediaUpload` trong `edit-types.ts` bỏ, dùng `SignedUpload`.
- `tsc -b`, eslint, `verify:offline` (532 PASS, gồm `verify:student-bundle`) xanh. Grep cổng trong `src` → 0.
- CSP: build có `VITE_MEDIA_ORIGIN=https://s3.<region>.backblazeb2.com/<path>` → 3 directive có thêm đúng origin (bỏ path); không đặt biến → không thêm gì. Bundle không chứa chuỗi env media.
- Smoke trình duyệt headless (Puppeteer, script tạm không commit):
  - Học viên Part 1: `<audio>` src là URL S3 tuyệt đối, đang phát (currentTime 4,9s), response 206; ảnh Part 1 hiện.
  - GV sửa đề (GV + đề tạm): thêm ảnh rồi thay ảnh → PUT 200 từ trình duyệt, key có tiền tố uuid, ảnh hiện sau khi tải lại trang (UX sẵn có: "Đã lưu — tải lại trang để xem thử"), ảnh cũ bị xoá khỏi bucket.
  - **Chưa smoke UI import đề** (`/teacher/exams/new`, cần file Excel + media): cùng helper `putSignedUpload` với trang sửa đề; phần server đã smoke ở phase 02. Phase 04 `verify:import-exam-web` phủ tiếp.
- 404 trong console là `/favicon.ico` (có từ trước, `index.html` không khai báo icon) — không liên quan.
- Sau review ([reviewer-261215-1950-phase03-client-media.md](reports/reviewer-261215-1950-phase03-client-media.md)):
  - `VITE_MEDIA_ORIGIN` có giá trị mà không ra origin http(s) → **build fail** kèm thông báo (trước đó im lặng bỏ qua → CSP chặn hết media prod). Đã thử: `s3...:443` fail, origin đúng/để trống build OK.
  - `putSignedUpload`: lỗi mạng/CORS → câu rõ nghĩa; HTTP lỗi kèm `<Code>` của S3 (vd `403 SignatureDoesNotMatch`) để chẩn đoán B2 ở runbook. Đã thử cả 3 nhánh qua tsx.
  - Bỏ qua: origin trùng lặp trong CSP (vô hại), upload tuần tự không timeout (hành vi sẵn có).

## Success Criteria
- `grep -rn "uploadToSignedUrl\|storage.from" src` → 0.
- `npm run verify:student-bundle` xanh, bundle học viên không lẫn chuỗi `MEDIA_S3`.

## Risk Assessment
| Rủi ro | Giảm thiểu |
|---|---|
| `file.type` của trình duyệt khác MIME đã ký (ví dụ `.m4a`) | Gửi `up.contentType` do server trả, **không** dùng `file.type` |
| PUT bị chặn CORS trên prod | Phase 05 set CORS trước khi deploy, smoke ngay sau deploy |
| CSP chặn audio/ảnh B2. Chỉ lộ ra trên bản build, `npm run dev` không có CSP | Smoke bằng `npm run build:remote && npm run preview` với `VITE_MEDIA_ORIGIN` đã set, trước khi deploy |

## Security Considerations
- Client không bao giờ thấy secret, chỉ thấy URL đã ký có hạn dùng.

## Next Steps
- Phase 06 deploy frontend trong cùng đợt với functions.
