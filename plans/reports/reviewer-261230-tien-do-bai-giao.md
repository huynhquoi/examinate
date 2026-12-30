# Review đợt 2: Tiến độ, Bài giao (nhánh feat/tien-do-bai-giao, chưa commit, base 42cb4d8)

## Kết luận

Không có lỗi Critical/High. Quyền, grant, atomic, điểm của lượt hoàn thành đều đúng khi chạy thật. 1 Medium, 5 Low.

## Phát hiện

### 1. Medium: "Ngày học / 7 ngày" và "Học gần nhất / Trạng thái" lệch nguồn
- `supabase/migrations/20270111090000_class_progress_assignment_results.sql:126-128` (đếm `study_checks`) so với `students_last_activity` trong `supabase/migrations/20270110090000_class_overview.sql` (không đếm `study_checks`).
- Kịch bản: em làm Luyện tập rồi bấm "Làm lại từ đầu" (`study_reset_parts` xoá `study_answers`, giữ `study_checks`). Bảng hiện 1 ngày học nhưng "Học gần nhất —", "Chưa học", nằm trong lọc "Chưa học 7 ngày". Đầu trang chi tiết em đó (`student_profile_header`, có đếm `study_checks`) lại hiện hoạt động hôm nay. GV nhắc nhầm em có học.
- Trái yêu cầu phase "cùng nguồn hoạt động với đợt 1".
- Sửa: trong migration mới `create or replace students_last_activity` thêm `max(study_checks.checked_at)`; thêm một phép thử SQL.
- Xác nhận: ĐÃ CHẠY (BEGIN..ROLLBACK) — `active_days_7 = 1`, `last_activity_at = NULL`.

### 2. Low: hai cửa sổ "7 ngày" khác nhau
- `src/features/teacher/classes/class-activity.ts` (7×24 giờ trượt) so với `students_active_days` (7 ngày lịch giờ VN, từ 00:00 ngày hôm nay - 6).
- Kịch bản: hoạt động cách gần 7×24 giờ, trước 00:00 của ngày đầu cửa sổ: "Hoạt động" nhưng "0" ngày học.
- Sửa: chấp nhận và ghi chú, hoặc dùng cùng mốc 00:00 giờ VN.
- Xác nhận: đọc code, chưa chạy.

### 3. Low: tài liệu deploy dễ hiểu sai
- `docs/deployment.md:762,772`, mục "Bảng Tiến độ và trang kết quả bài giao".
- "Không đổi function nào" trong khi migration drop/tạo lại nhiều hàm SQL (ý là Edge Function). "Đừng deploy Vercel trước" chỉ nêu giao bài và trang kết quả; bảng Tiến độ (cột mới `undefined`) và đặt mục tiêu cũng hỏng.
- Sửa: "Không đổi Edge Function nào"; thêm bảng Tiến độ vào cảnh báo.
- Xác nhận: đọc.

### 4. Low: form giao lại sổ từ có thể khoá nút mà không báo lý do
- `src/features/teacher/assignments/use-assignment-form.ts:12,22`.
- Kịch bản: bài cũ 20 từ, sổ nay còn ít hơn 20: ô số từ giữ 20, `wordsValid=false`, nút disabled, không có thông báo (validation của trình duyệt không chạy vì không submit được). `chooseTarget` có kẹp nhưng giá trị điền sẵn thì không.
- Sửa: kẹp theo `maxWords` khi điền sẵn, hoặc hiện dòng "tối đa N từ".
- Xác nhận: đọc, chưa chạy.

### 5. Low: xoá bài giao ở trang kết quả để lại cache detail/progress
- `src/features/teacher/assignments/use-assignments.ts:153-154` (`useDeleteAssignment`).
- Kịch bản: xoá, rồi mở lại đúng URL trong gcTime: hiện dữ liệu cũ một nhịp rồi mới báo lỗi, menu vẫn bấm được. `replace: true` đã chặn nút Back.
- Sửa: `qc.removeQueries` cho detail/progress của id khi thành công.
- Xác nhận: đọc, chưa chạy.

### 6. Low: 2 cảnh báo eslint mới
- `src/features/teacher/classes/progress-cells.tsx:12,32` (`react-refresh/only-export-components`).
- Sửa: đổi file thành nơi chỉ export component hoặc chuyển `progressCells` sang `.ts` riêng.
- Xác nhận: ĐÃ CHẠY eslint (0 lỗi, 2 cảnh báo).

## Đã kiểm và đạt
- RPC mới/đổi: kiểm quyền bên trong, `search_path=''`, không grant `anon`/public; `assignment_attempt`, `assignment_outcome`, `students_active_days` chỉ `postgres` (đọc `pg_proc.proacl`).
- `student_goals` deny-all; `student_goal_set` chỉ admin/teacher + `can_view_student`; không Edge Function nào đọc bảng này.
- Không trả nội dung câu hỏi hay đáp án, chỉ số đếm và điểm.
- `student_profile_header`: so thân hàm với bản cũ, chỉ thêm `target_total`.
- Migration trên DB đang chạy: drop/recreate chỉ thêm cột, grant cấp lại; frontend cũ tương thích.
- `assignment_create_many`: một transaction, lớp trùng được distinct, lớp kết thúc/của GV khác làm hỏng cả lô (test SQL). Giới hạn 50 tính cả phần tử trùng (UI không gửi trùng). Kiểm `class_ended` không khoá hàng là có từ trước.
- Hiệu năng (rollback, 50 em, 30 bài giao, 5000 lượt nộp): `class_progress` 7 ms, `assignment_list` 84 ms, `assignment_progress` 7 ms; dưới ngưỡng 300 ms.
- React: mutation invalidate `ROSTER_KEY`; lớp đã chọn được lọc theo danh sách sống; đề/sổ ẩn khi giao lại có thông báo; route cho cả `/classes` và `/admin/classes`; không dùng `asChild`; file < 200 dòng; comment một dòng tiếng Anh.

## Đã chạy
`tsc -b --noEmit` (đạt), eslint phần sửa, `verify:breadcrumbs` (đạt), SQL: class-progress-assignment-results 57/57, assignments 89/89, class-overview 36/36, schema-invariants 37/37.

Chưa chạy: build, `verify:student-bundle`, `verify:all` (gồm role-matrix, assignments), kiểm trình duyệt (cả 390 px, focus sau khi đóng dialog mở từ dropdown).

## Tiêu chí của phase

| Tiêu chí | Kết quả | Cách kiểm |
|---|---|---|
| Cột Tiến độ mới, chọn cột, nhớ localStorage | Đạt (trừ #1) | đọc code, test SQL; chưa xem trình duyệt |
| Thay đổi điểm = 2 full test gần nhất, một lượt thì "—" | Đạt | test SQL, đọc code |
| Tỷ lệ bài giao = đã xong / bài không ẩn | Đạt | test SQL, ghi chú dưới bảng |
| Ngày học theo giờ VN, cùng nguồn đợt 1 | Giờ VN đạt; nguồn lệch (#1) | test SQL mép ngày, chạy repro |
| Thẻ bài giao, trang kết quả, route 2 base | Đạt | đọc code, verify:breadcrumbs |
| Điểm đúng lượt hoàn thành; Part đúng/tổng; sổ từ số từ | Đạt | test SQL |
| Gia hạn, giao lại, nhiều lớp, bắt nhập hạn mới | Đạt (trừ #4) | đọc code, test SQL create_many |
| Excel kết quả: tên, mã, trạng thái, lúc nộp, điểm | Đạt theo code | đọc; chưa mở file |
| Mục tiêu sửa ở bảng và đầu trang học viên | Đạt theo code | đọc, test SQL quyền |
| Học viên không đọc/ghi được `student_goals` | Đạt | schema-invariants, test SQL, grep |
| Bộ lọc đợt 1 giữ URL | Đạt theo code | đọc |
| Kiểm trình duyệt, `verify:all` | Chưa kiểm | ngoài phạm vi lần review này |

**Status:** DONE_WITH_CONCERNS
**Summary:** Không có Critical/High; 1 Medium (lệch nguồn hoạt động), 5 Low. Bảo mật và số liệu bài giao đạt.
**Concerns/Blockers:** nên sửa #1 trước khi commit; `verify:all` và kiểm trình duyệt chưa được reviewer chạy.

## Kiểm lại sau sửa (2026-12-30)

| # | Thay đổi | Kết quả |
|---|---|---|
| 1 | `students_last_activity` đọc thêm `study_checks`; ngày học theo cửa sổ 7x24h | Đạt. Hàm trong DB local trùng migration, grant chỉ postgres, `search_path` rỗng, có index `study_checks(student_id, checked_at)` |
| 2 | Test SQL 57 -> 75 | Đạt, tự chạy 75/75; `class-overview.sql` 36/36 |
| 3 | `docs/deployment.md` | Đạt |
| 4 | Kẹp số từ khi giao lại, hiện số tối đa | Đạt (đọc code): giá trị suy ra lúc render nên đúng cả khi danh sách sổ tải sau |
| 5 | `gcTime: 0` cho detail/progress | Đạt (đọc code). Đổi lại: quay lại trang kết quả sẽ tải lại, chấp nhận được |
| 6 | Tách `progress-cell-parts.tsx` | Đạt, `eslint src/features/teacher` sạch, `tsc -b` đạt |
| 7 | Đề chọn sẵn được cuộn vào tầm nhìn | **Đạt** (sửa lần 2: `relative` trên danh sách, `scrollTop` theo `offsetTop`, không phụ thuộc hiệu ứng phóng). App thật, hơn 150 mục, tải mới và đã có cache, `/classes` và `/admin/classes`: PASS |

### Low (đã sửa): cuộn hụt do hiệu ứng phóng của hộp thoại

Mô tả dưới đây là bản sửa lần 1, giữ để tham chiếu. Bản hiện tại đạt, xem mục 7.

`assignment-target-picker.tsx` tính vị trí bằng `getBoundingClientRect()`. Khi picker mount cùng hộp thoại (danh sách đề đã có trong cache), `DialogFrame` đang `zoom-in-95` nên khoảng cách đo được chỉ bằng 95%, sai số 5% quãng cuộn.
Dựng lại đúng phép tính trong Chromium (khung 176px, hàng 32px, mô phỏng animation, chưa chạy trong app): mục thứ 81 và 100 trong 100 mục nằm ngoài khung nhìn. Khoảng 40 đề trở lên là bắt đầu gặp; mục vẫn được chọn đúng, chỉ không nhìn thấy.
Sửa: thêm `relative` vào div danh sách và dùng `list.scrollTop = row.offsetTop - list.clientHeight / 2` (`offsetTop` không chịu transform; cùng phép dựng: mọi trường hợp đều thấy).

### Ghi chú

- Không thấy hồi quy. Không đo lại thời gian sau khi thêm nhánh `study_checks` (tổng hợp có index).
- AC1-AC7: xác nhận bằng test SQL, đọc code, đọc lại file xlsx đã tải, log `browser.mts` của orchestrator (ALL PASS cả `/classes` và `/admin/classes`) và xem ảnh chụp. Tôi không tự chạy trình duyệt trên app.
- Ở 1280px cột Trạng thái của bảng Tiến độ phải cuộn ngang mới thấy (gợi ý, không chặn).
- `evidence/temper-results.json` và `raw-temper-runs.json` vẫn là của đợt 1: cần ghi lại theo lượt chạy đợt này trước khi qua cổng.

Verdict: SEALED (mục 7 đã đạt). Status: DONE.
