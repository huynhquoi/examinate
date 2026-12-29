# Sửa trang admin, đợt 4

Ngày 2026-12-29. Kế hoạch: `plans/261229-1125-sua-trang-admin/plan.md` (phase 9–10). Nhánh `feat/sua-trang-admin-dot-4`, chưa deploy. Migration `20270105090000`.

## Đã làm
- Bảng `assignments` (RLS bật, không policy, revoke mọi grant). Client chỉ gọi RPC `assignment_*`, kiểm `can_manage_class` ngay trong hàm. Học viên đọc qua `student_assignments`, chỉ `service_role`, gọi từ `student-home`.
- Giao cả đề, theo Part, hoặc sổ từ (số từ mới). Đề xong khi có một lượt Thi thử nộp sau lúc giao, phủ đủ Part. Sổ xong khi học đủ N từ mới sau lúc giao, hoặc hết sổ.
- Không lưu trạng thái. Đúng hạn / Trễ / Chưa làm / Đang ẩn tính lại mỗi lần đọc. Quá hạn vẫn làm được, chỉ ghi Trễ.
- Đề hoặc sổ đang giao không xoá được: `409 has_assignments` kèm tên lớp. Lỗi đọc bài giao thì fail-closed: `500 db_error`, chưa xoá gì.
- Tab "Bài giao" trong lớp, `/admin/assignments`, và mục "Bài được giao" ở trang chủ học viên (ẩn khi rỗng). Link cả đề trỏ `/practice/:examId`, không `/do`, để không bật đồng hồ 120 phút.

## Quyết định
- Chỉ sửa được hạn. Đổi nội dung thì xoá rồi giao lại.
- Người phải làm là học viên đang ở lớp lúc xem. Em chuyển lớp thì bài mất; em mới vào thì thấy bài.
- Đề hoặc sổ ẩn: bài ghi "Đang ẩn", không tính trễ.
- Chưa drop `practice_dashboard_overview`, `practice_top_wrong_questions`, `admin_list_users`, `admin_list_students`. Để rollback frontend về bản cũ vẫn chạy. Cái giá là một migration dọn riêng sau này.
- Không nhận gợi ý `(data ?? [])` ở `home-assignments.ts`. RPC trả tập hàng nên không có hàng thì `data` là `[]`; lỗi RPC đã trả `null` ở nhánh riêng.

## Bài học
- Trạng thái tính lại mỗi lần đọc chỉ an toàn khi dữ liệu nguồn không bị xoá. Probe trên DB local (rollback): sổ đã xong, `completed_at` có giá trị, `words = 1`. Xoá một thẻ không thuộc sổ dùng chung: `completed_at = NULL`, `words = 0`. Bài hiện lại ở trang chủ. Đáng lẽ quyết định này phải chốt trước khi viết hàm, không để review hỏi ra.
- Hệ quả chưa kiểm: xoá thẻ rồi học lại thì từ đó thành "từ mới", vì `card_id` trong nhật ký ôn về NULL. Suy từ code, chưa probe.
- Mẫu deny-all + RPC kiểm quyền trong hàm đã cho kết quả sạch: giáo viên B nhận `42501` ở mọi RPC (`supabase/tests/assignments.sql` dòng 180–187).
- Lỗ test: `rejectIfAssigned` (lỗi query) và `loadHomeAssignments` chưa có test. Nhỏ, nhưng `rejectIfAssigned` là chốt fail-closed trước khi xoá media.

## Kiểm tra
- 82/82 bước (build, eslint, 80 bước `verify:all`), exit 0. Eslint: 0 error, 4 warning có sẵn ở `badge.tsx` và `button.tsx`.
- Trình duyệt đạt: giao, học viên nộp, giáo viên thấy Đúng hạn; quá hạn; sổ từ; đề ẩn.
- Review lần 1: 8/10, REWORK, 0 critical. Lần 2: SEALED 9/10, 0 critical.
- Sau review lần 2 thêm 3 phép thử cho sổ đã giao rồi mới ẩn (học viên không thấy; giáo viên thấy nhãn đang ẩn). `test:assignments` 89/89. Con số 82/82 là trước ba phép thử này.
- Đo với 50 em, 20 bài giao: `assignment_list` 725 ms, `assignment_progress` 76 ms (gọi từng em), `student_assignments` 14 ms.

## Còn lại
- Chưa push, chưa deploy đợt 1–4. Chủ dự án chạy theo `docs/deployment.md`: `db push` → `student-home delete-exam vocab-books` → Vercel → smoke một lớp thử.
- Xoá thẻ đã học: cần quyết định sản phẩm. Hiện chấp nhận, ghi ở `docs/deployment.md`, chưa ghi ở CLAUDE.md §4. Chủ dự án xác nhận trước deploy. Phương án khác: gắn "lần học đầu" theo chữ thay vì theo thẻ.
- Khe hẹp `delete-exam`: giao bài đúng lúc xoá đề thì media bị xoá trước, FK mới chặn. Mẫu này đã có ở luyện tập. Chấp nhận; đổi thứ tự thao tác nếu gặp thật.
- Bài chưa làm nằm mãi ở trang chủ, không giới hạn số dòng. Theo dõi khi lớp tích bài cũ.
- Hạn 23:59:59 tính theo giờ máy người giao: chỉ có ở UI, chưa có test.
- Thanh thao tác hàng loạt cao trên màn 375px: để đợt tối ưu UI.
- Nghi flake `verify:dictation-segments` từ đợt 3: đợt 4 không tái hiện (76 pass). Vẫn chưa chứng minh.
