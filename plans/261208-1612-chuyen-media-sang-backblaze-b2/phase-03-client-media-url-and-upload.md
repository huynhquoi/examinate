# Phase 03 — Client: mediaUrl + upload PUT

## Context Links
- [phase-02](phase-02-edge-functions-s3-storage.md) (response upload mới `{ name, path, url, contentType }`)
- `src/features/exam/exam-api.ts:7`: `mediaUrl = (p) => `${SUPABASE_URL}${p}``

## Overview
- Priority: P1. Status: pending. Phụ thuộc: 02.
- Hai chỗ đổi: `mediaUrl` nhận URL tuyệt đối, và upload của GV chuyển từ `uploadToSignedUrl` sang `fetch PUT`.

## Key Insights
- `mediaUrl` là điểm nghẽn duy nhất phía client. Nó được dùng ở `use-sequential-audio`, `use-audio-preload`, `passage-panel`, `review-group-card`, `dictation-player`. Sửa một chỗ là đủ.
- **Phải chạy được với cả hai kiểu URL.** URL tuyệt đối thì giữ nguyên. Path tương đối thì vẫn ghép `SUPABASE_URL`. Nhờ vậy frontend mới chạy được với functions cũ trong khoảng giữa hai lần deploy (phase 06).
- `<audio>` và `<img>` không đặt `crossorigin` nên GET không cần CORS. Chỉ PUT từ trang GV mới cần CORS (phase 05).

## Requirements
- `mediaUrl(p)`: `/^https?:\/\//.test(p) ? p : `${SUPABASE_URL}${p}``, kèm comment một dòng tiếng Anh giải thích lý do.
- `uploadMedia` (`import-api.ts`) và `uploadMediaFile` (`edit-api.ts`): `fetch(up.url, { method: 'PUT', body: file, headers: { 'Content-Type': up.contentType } })`. `!res.ok` → lỗi kèm status, giữ đúng câu thông báo tiếng Việt hiện có.
- Type `UploadPlan.uploads[]` / `MediaUpload`: `token` → `url` + `contentType`.
- **CSP** (`vite.config.ts`, `cspPlugin`): thêm origin lấy từ `VITE_MEDIA_ORIGIN` vào `img-src`, `media-src`, `connect-src`. Parse bằng `new URL(...).origin` giống cách đang làm với `VITE_SUPABASE_URL`. Bỏ trống thì không thêm gì. Khai báo trong `src/vite-env.d.ts`.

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
- [ ] `mediaUrl` chạy được với cả hai kiểu URL
- [ ] Upload PUT ở import + edit
- [ ] Dọn `media-bucket.ts` nếu thừa
- [ ] tsc/eslint sạch, smoke 3 luồng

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
