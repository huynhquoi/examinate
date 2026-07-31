# Phase 08 — Trang GV: quản lý students + sinh token hàng loạt

## Context Links
- [plan.md](plan.md) · [Phase 02](phase-02-schema-rls-seed.md)
- [CLAUDE.md §1 — Luồng chính](../../CLAUDE.md), §4 bảng `students`

## Overview
- **Priority:** Trung bình
- **Status:** 🟢 xong
- **Effort:** M
- **Chỉ phụ thuộc phase 02** → chạy song song được với phase 04–07.

## Key Insights

- Học sinh **không có tài khoản Supabase Auth**. Chỉ có hàng trong `students` + token trong `exam_attempts`. Chỉ GV có tài khoản Auth.
- **Thi lại: mặc định một lần.** Không ràng buộc UNIQUE ở DB — gặp sự cố thì GV bấm sinh attempt mới, có dấu vết. Học sinh không tự bấm làm lại được.
- Token là UUID v4, đủ lớn để không dò được. Nhưng vẫn phải có `expires_at` ngắn (1 giờ → 1 ngày).
- Phase 04–07 test bằng seed fixtures (phase 02), không chờ trang này.

## Requirements

**Functional**
- Đăng nhập GV (Supabase Auth, email + password)
- CRUD `students`: họ tên, mã HS, lớp
- Import nhanh danh sách HS từ dán text (mỗi dòng một tên) — 30 em nhập tay từng em là cực hình
- Chọn đề + chọn nhiều HS → sinh attempt hàng loạt, đặt `expires_at`
- Bảng theo dõi: HS nào đã mở link, đang làm, đã nộp, hết hạn
- Copy toàn bộ link một lần (định dạng dán được vào Zalo/email)
- Sinh lại attempt cho một HS cụ thể (khi gặp sự cố)

**Non-functional**
- Mọi route dưới `/teacher/*` yêu cầu auth
- Không có landing page, không có trang liệt kê đề công khai

## Architecture

```
/teacher/login        → Supabase Auth
/teacher/students     → CRUD + bulk paste import
/teacher/exams        → danh sách đề đã import
/teacher/exams/:id/attempts
                      → chọn HS → sinh token hàng loạt → bảng theo dõi + copy links
```

Sinh token dùng RLS policy của GV (phase 02) — không cần Edge Function, vì GV là `authenticated` và có quyền ghi `exam_attempts`.

### TanStack Query — chỉ ở đây

`QueryClientProvider` bọc **subtree `/teacher`**, KHÔNG bọc app root. Đây là rào cấu trúc bảo vệ cam kết localStorage-first của trang thi (phase 05) — route thi không import được thứ nó không có trong cây provider.

Dùng cho: `students` list (CRUD + `invalidateQueries`), bảng theo dõi attempt (`refetchInterval: 30_000`), bảng điểm (phase 09), unlock review mutation. Bốn màn hình này nếu viết tay thì mỗi màn ~40 dòng boilerplate loading/error/refetch/interval-cleanup.

Code-split theo route để ~13KB gzip của thư viện không vào bundle trang thi.

## Related Code Files

**Tạo mới**
- `src/routes/teacher/login.tsx`
- `src/routes/teacher/students.tsx`
- `src/routes/teacher/exams.tsx`
- `src/routes/teacher/exam-attempts.tsx`
- `src/features/teacher/use-students.ts`
- `src/features/teacher/use-attempts.ts`
- `src/features/teacher/components/student-bulk-import.tsx`
- `src/features/teacher/components/attempt-status-table.tsx`
- `src/features/teacher/components/token-link-list.tsx`
- `src/components/require-auth.tsx` — guard route

Giữ mỗi file dưới 200 dòng.

## Implementation Steps

1. `require-auth.tsx` — chưa đăng nhập → redirect `/teacher/login`. Bọc mọi route `/teacher/*`.
2. `login.tsx` — Supabase Auth email/password. **Không có nút đăng ký.**
3. `students.tsx` — bảng + form thêm/sửa/xoá.
4. `student-bulk-import.tsx` — textarea, mỗi dòng `Họ tên` hoặc `Họ tên, mã HS`, preview trước khi ghi.
5. `exam-attempts.tsx`:
   - Chọn HS (checkbox, có "chọn tất cả")
   - Chọn `expires_at`: preset 1 giờ / 6 giờ / 1 ngày
   - Sinh: `INSERT INTO exam_attempts (exam_id, student_id, token, status, expires_at)` — `token` dùng `gen_random_uuid()`, `status='pending'`
   - Cảnh báo nếu HS đã có attempt cho đề này → xác nhận trước khi tạo thêm
6. `attempt-status-table.tsx` — hiển thị status, `listening_started_at`, `submitted_at`, điểm (nếu có). Auto-refresh 30s.
7. `token-link-list.tsx` — sinh danh sách `{Tên}: {origin}/t/{token}`, nút copy tất cả.

## Todo List

- [x] `require-auth` bọc mọi route `/teacher/*`
- [x] Login không có nút đăng ký
- [x] CRUD students
- [x] Bulk paste import 30 HS, có preview
- [x] Sinh attempt hàng loạt, đặt `expires_at`
- [x] Cảnh báo khi HS đã có attempt cho đề đó
- [x] Bảng theo dõi status, auto-refresh
- [x] Copy toàn bộ link một lần
- [x] Sinh lại attempt cho 1 HS (xoá lượt cũ → tick lại em đó ở bộ chọn)

## Success Criteria

- Dán 30 dòng tên → 30 hàng `students` đúng
- Sinh 30 attempt một lần → 30 token khác nhau, mỗi token mở đúng 1 bài
- Truy cập `/teacher/students` khi chưa đăng nhập → redirect login, không lộ dữ liệu
- Mở 1 link token → bảng theo dõi đổi status sang `in_progress` trong ≤ 30s
- Token quá `expires_at` → bảng hiển thị `expired`, mở link báo hết hạn
- Không tồn tại route nào không cần auth ngoài `/t/:token`

## Risk Assessment

| Rủi ro | Giảm thiểu |
|--------|-----------|
| GV vô tình tạo 2 attempt cho cùng HS → 2 điểm khác nhau | Cảnh báo + xác nhận trước khi tạo trùng |
| Link bị chuyển cho bạn khác | Không giải quyết ở v1 (CLAUDE.md NEVER #10). `expires_at` ngắn là biện pháp duy nhất |
| Bảng theo dõi poll 30s × 30 HS → tải DB | Quy mô này không đáng lo. Nếu cần, chuyển sang Supabase Realtime sau |
| Xoá student còn attempt → FK vỡ | `ON DELETE RESTRICT`, báo lỗi rõ ràng cho GV |

## Security Considerations

- RLS cho GV đã định ở phase 02. Trang này không được bypass bằng service_role — client GV dùng anon key + session Auth.
- `expires_at` mặc định ngắn nhất (1 giờ), GV phải chủ động chọn dài hơn.
- Route `/t/:token` là route duy nhất không cần auth. Không thêm route public nào khác (NEVER #8).

---

## Kết quả thực tế (2026-07-31)

Đã làm đúng phạm vi trên. Bốn thứ **lệch khỏi kế hoạch**, đều có lý do đo được:

**1. `manualChunks` bị XOÁ, không phải thêm.**
Kế hoạch (và HANDOFF §7) nói phase 08 là lúc `React.lazy` + `manualChunks` cùng giữ TanStack
Query khỏi bundle trang thi. Đo trên build thật thì `manualChunks` làm **đúng ngược lại**:
manifest ghi `index.html → static: ['_teacher-vendor-*.js']`, tức chunk entry mà MỌI route tải
(kể cả `/t/:token`) import TĨNH cái chunk 43 kB chỉ gồm TanStack. Bỏ nó đi thì Rollup tự đặt
TanStack vào chunk `teacher-app` — chỉ đến được qua import động. Chunk trang thi: 271 kB → 235 kB.
`React.lazy` MỘT MÌNH là đủ. Ghi chú dài trong `vite.config.ts`; `verify:student-bundle` chốt lại
(đã chứng minh nó FAIL khi bật `manualChunks` trở lại).

**2. Trigger `protect_submitted_attempt` (migration `20260731120000`).**
Nút "Xoá lượt" là code mới của phase này, và ẩn-nút + `useDeleteAttempt` từ chối đều là kỷ luật
phía client. `attempt_answers` cascade theo `exam_attempts`, nên một `.delete()` gọi tay bằng
session GV hợp lệ là mất cả điểm lẫn toàn bộ đáp án đã sync của một bài đã chấm. Dùng trigger chứ
không dùng policy RLS vì `service_role` bypass RLS — trigger chặn cả đường đó.
Hệ quả đã xử lý: `cleanupAttempt` trong fixture phải hạ `status` trước khi xoá (nhiều suite kết
thúc ở `submitted`); nếu không, fixture để lại rác âm thầm vì `.delete()` của supabase-js không throw.

**3. `displayStatus` tách thành module thuần** (`attempt-display-status.ts`).
`status` trong DB KHÔNG tự đổi thành `expired` khi quá `expires_at` — không ai chạy `UPDATE`, và
cron chỉ chấm bài quá hạn ĐÃ bắt đầu. Đọc thẳng `status` thì bảng theo dõi hiện "Chưa mở link" cho
em không bao giờ vào được nữa. Tách ra để test được (và để `react-refresh` không cảnh báo).

**4. Tài khoản GV thứ hai trong `seed.sql`** (`test@gmail.com` / `123456`, chỉ LOCAL).
Có bộ dữ liệu riêng — RLS lọc theo `created_by` nên tài khoản không có đề của mình đăng nhập vào
chỉ thấy rỗng, trông như app hỏng. Kèm theo, `getTeacherId()` trong fixture đã neo vào email
`gv@examinate.local` thay vì "user đầu tiên": thứ tự `listUsers` không phải hợp đồng ta kiểm soát.

### Đã kiểm

| Cách kiểm | Kết quả |
|---|---|
| `test:token-generation` (SQL, quyền `authenticated`) | 20/20 — 30 token khác nhau trong MỘT insert, `token` UNIQUE, không sinh được lượt trên đề GV khác, bài đã nộp không xoá được (cả bằng quyền cao nhất) |
| `verify:student-parse` | parser + `displayStatus` |
| `verify:student-bundle` | nguồn: không file nào trong đóng bao tĩnh của `main.tsx` chạm TanStack · bundle: đóng bao tĩnh của entry sạch marker |
| Browser thật (34 phép thử) | guard route · không có nút đăng ký · dán 30 HS có preview · sinh 30 link đúng dạng · mở 1 link → bảng theo dõi đổi sang "Đang làm" |
| Browser thật, tài khoản thứ hai (11 phép thử) | đăng nhập được · mỗi GV chỉ thấy đề + HS của mình · sai mật khẩu báo lỗi chung |
| `verify:all` | 25 suite, exit 0 |

### Chưa làm (cố ý)

- **Sửa/đổi tên học sinh.** Chỉ có thêm và xoá. Gõ sai tên thì xoá rồi thêm lại — trừ khi em đó đã
  có lượt thi, lúc đó FK `restrict` chặn xoá và GV phải sửa trong Studio. Sẽ thêm nếu dùng thật thấy vướng.
- **Sinh lại token cho MỘT em bằng một nút riêng.** Đường hiện tại: xoá lượt cũ ở bảng theo dõi rồi
  tick lại em đó. Ít bước hơn một nút mới, và không thêm đường sinh trùng.

## Next Steps
→ [Phase 09 — Kết quả + xem lại bài](phase-09-results-and-review.md)
