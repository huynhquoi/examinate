# Rà soát kế hoạch phân quyền

Ngày 2026-12-24. Rà bản kế hoạch đầu tiên (cùng ngày) bằng cách đối chiếu với DB local, code và mã nguồn Supabase Auth. Chưa viết code.

## Đã kiểm bằng dữ liệu thật

DB local, migration mới nhất `20261224150000`:

- Quyền bảng của `authenticated`: chỉ `exams` (đủ 4), `students` (đủ 4), `tags` (select, insert), `exam_tags` (select, insert, delete). `anon` không có gì.
- 4 policy, tất cả `to authenticated`: `exams` và `students` theo `created_by = auth.uid()`; `exam_tags` theo chủ đề; `tags` là `true`.
- Không có policy nào trên schema `storage`.
- 8 hàm cấp cho `authenticated`:
  - gate `exams.created_by`: `practice_dashboard_overview`, `practice_exam_summary`, `practice_exam_weak_questions`, `practice_top_wrong_questions`
  - gate `students.created_by`: `practice_history_page`, `practice_student_exams`, `dictation_history_page`, `practice_weak_questions`
- Hàm chỉ service_role gọi, có gate `exams.created_by`: `edit_exam_group`, `apply_exam_content_update`.
- Index theo `student_id` đã có trên `practice_attempts`, `dictation_attempts`, `study_checks`, `vocab_review_events`; `study_answers` có PK `(student_id, question_id)`.

Mã nguồn Supabase Auth (`internal/api/external.go`, nhánh master):

- OAuth với email đã có user: nhánh `LinkAccount`, không kiểm `DisableSignup`.
- OAuth với email lạ: nhánh `CreateAccount` → `signup_disabled`; trả về app dạng `error=access_denied`.
- User chưa xác nhận email: `RemoveUnconfirmedIdentities` xoá identity mật khẩu khi gắn Google.

Tài liệu giới hạn của Supabase Auth: đăng nhập mật khẩu + làm mới token chung giới hạn 150 lần/5 phút/IP, tính cả lần sai; không khoá theo tài khoản.

## Điểm sai hoặc thiếu trong bản đầu, đã sửa

| # | Vấn đề | Sửa ở |
|---|---|---|
| 1 | `seed.sql` chèn `auth.users` sau migration → backfill `profiles` bỏ sót, `db reset` xong GV local mất quyền | Phase 1 |
| 2 | Ghi chung chung "mọi script tạo user"; thực tế 2 script + 6 SQL test chạy dưới `authenticated` cần profile, 11 SQL test khác không cần | Phase 1 |
| 3 | Sót `practice_weak_questions` trong danh sách hàm phải đổi gate | Phase 5 |
| 4 | Prod đồng bộ Auth bằng `config push` → Google chỉ bật ở dashboard sẽ bị lần push sau tắt | Phase 2 |
| 5 | Ghi sai "30 yêu cầu/5 phút" cho đăng nhập mật khẩu; thật là 150, không khoá tài khoản → mật khẩu phải sinh ngẫu nhiên | Phase 2, 4 |
| 6 | Người dùng tự đổi được email của mình qua `auth.updateUser` | Phase 2 (bật xác nhận email + test) |
| 7 | Google chặn trình duyệt nhúng (Zalo, Messenger) | Phase 3 |
| 8 | Local không có OAuth client → nút Google lỗi | Phase 3 (cờ build) |
| 9 | Đổi người đăng nhập trên cùng tab giữ cache TanStack Query của người trước | Phase 3 |
| 10 | `bulk-create` 200 dòng một lần gọi dễ quá thời gian chạy của function | Phase 2 (≤ 50) |
| 11 | Gỡ đường gõ tên để cuối cùng → tên vẫn là credential suốt phase lớp/admin; GV mới thêm học viên trùng tên làm hỏng đường cũ | Đưa lên phase 4 |
| 12 | Trang admin cho tạo admin thứ hai, người này thấy kho đề trống vì gate `created_by` | Chốt một admin; bỏ action tạo/nâng admin |
| 13 | Không ghi ai chạy lệnh prod | plan.md, mục "Việc chủ dự án làm" |

## Quyết định mới của chủ dự án (lần hỏi thứ ba)

- Một admin.
- Lớp còn học viên: chặn xoá.
- Admin ở `/admin/*`, tách khỏi `/teacher/*`.
- PR #10, #11, #12 đã deploy hết → bỏ điều kiện "deploy đợt cũ trước".

## Chấp nhận, không xử lý trong kế hoạch này

- Lượt làm bài của GV/admin được đếm trong 4 hàm dashboard luyện tập.
- Giáo viên biết mật khẩu ban đầu của học viên do mình cấp.
- Không có "quên mật khẩu" tự phục vụ (không có SMTP); GV/admin đặt lại hộ.
- Bundle học viên tăng thêm phần `supabase-js`.

## Chưa kiểm được, phải thử khi làm

1. Google gắn vào user tạo sẵn khi `enable_signup = false`: mới đọc mã nguồn, chưa chạy thật. Phase 2 bước 1.
2. Bật `enable_confirmations` có chặn được tự đổi email trên prod không có SMTP: phase 2 có test.
3. `supabase start` với `[auth.external.google]` dùng giá trị giả: phase 2 bước 3.
4. Màn hình đồng ý của Google ở trạng thái "In production" với scope cơ bản có cần duyệt không: phase 2 bước 1.
