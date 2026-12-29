# Kiểm thử: chi tiết học viên (đợt B)

Phạm vi: code chưa commit. Migration `supabase/migrations/20270108090000_student_detail.sql`, test `supabase/tests/student-detail.sql`, UI `src/features/teacher/student-detail/`.

## Kết quả chạy

- `runall.mts` (verify:all tách làn): **85 lệnh, 0 lỗi**. Không cần chạy lại lệnh nào.
- `test:student-detail`: 86/86 PASS. Chạy lại lần 2: 86/86, ổn định.
- `test:schema`: 37 PASS
- `verify:role-matrix`: 220 PASS
- `verify:breadcrumbs`: 121 PASS
- `npm run build` (có tsc): exit 0
- `npx eslint src scripts`: exit 0
- Tổng số dòng PASS trong các log: 3695. Lệnh chậm nhất: `verify:delete-exam` 16,5 s; build 11,9 s.
- Cây làm việc không đổi (ngoài file báo cáo của reviewer). Không còn dữ liệu test sót trong DB (`sdt-*@test.local` = 0).

## Mutation test (test có thật sự assert không)

Mỗi mutant sửa một bản sao migration, chạy cùng test trong một transaction, rồi rollback. Script: file tạm, không đưa vào repo.

- Control (không đổi): 86/86 PASS.
- **Bị bắt (12/15):** bỏ gate quyền ở cả 3 hàm (5 ca fail mỗi hàm); ngưỡng "Sai lặp lại" 2→3; đảo trend; bỏ lọc `is_disabled` ở bài giao; inner join làm mất câu trống; bỏ offset; bỏ tie-break `last_answer`; bỏ lọc câu luôn đúng; trend 20→2; Luyện tập đếm vào `submitted`.
- **Lọt (3/15):**
  - M5: bỏ `last_at` khỏi ORDER BY của CTE `page`. Không đổi kết quả hiển thị vì output sắp lại ở lớp ngoài, và test paging (offset 3, limit 2) tình cờ cho cùng một tập. Code thật đúng, nhưng test không khoá thứ tự slice.
  - M13: bỏ `dictation_attempts` khỏi `last_activity_at`. Fixture không có dòng dictation nào.
  - M15: bỏ trần 100 dòng nhãn. Không test cận trên.

## Lỗ hổng test (gap)

1. Hoạt động cuối từ Nghe điền từ chưa có fixture (M13 lọt).
2. Trần 100 của `p_limit` chưa test (M15 lọt).
3. Trần 20 của xu hướng mới test ở mức 2 và 5 lượt; chưa test biên 20/21 lượt.
4. Phân trang với nhãn trùng thời điểm chưa khoá thứ tự slice (M5 lọt). Nên thêm: nối mọi trang size 1 và size 2 phải bằng đúng danh sách đầy đủ, không trùng.
5. Ngưỡng 20 câu ("Chưa đủ dữ liệu") nằm ở UI (`MIN_ANSWERED` = 20 trong `src/features/teacher/stats/stats-schema.ts`, dùng ở `overview-tiles.tsx`). SQL chỉ trả số đếm. Chưa thấy test nào khoá ngưỡng này. Tile "Tỷ lệ đúng" cộng toàn bộ Part, còn phase file ghi "theo Part": cần làm rõ ý định.
6. Ba ca chưa chạy được: (a) phân trang size 1 và 2 phủ đủ 9 nhãn; (b) biên trần 20 xu hướng với 20 lượt thêm; (c) `p_student_id` null (GV bị 42501, admin nhận null), học viên tài khoản khoá gọi hàm trên học viên khác. Lệnh bị chặn là một heredoc SQL ghi vào DB local trong BEGIN…ROLLBACK. Không thử lại bằng cách khác. Có thể chạy lại nếu bạn duyệt.

## Điểm cần xem (không phải lỗi test)

- `student_profile_header` trả `email` của học viên và `teacher_name` có fallback sang email giáo viên. Phase file không liệt kê email trong đầu trang. Test (dòng 135, 181) khoá hành vi này. Cần xác nhận có chủ đích không.
- Phase file còn "Chưa làm" và toàn bộ todo chưa tick, dù code đã có. Lệch tài liệu, nhỏ.

## Đã làm đúng

- Mọi hàm đều gọi `can_view_student` trước; test vòng lặp tự phát hiện hàm mới (`_calls`, ≥ 8 hàm).
- Luyện tập không lọt vào điểm, %, nhãn (s1 có `study_answers` sai, s3 chỉ có Luyện tập).
- Chuyển lớp: giáo viên cũ mất quyền ngay; bài giao chỉ còn của lớp mới.
- Bài giao: xong lâu, trễ, quá hạn, ẩn, chưa làm đều có mặt; thứ tự đúng.
- anon và service_role không có quyền EXECUTE.

## Status

**DONE_WITH_CONCERNS**

## Summary

85/85 lệnh local xanh; test SQL 86/86 (hai lần). Mutation: 12/15 bị bắt, 3 lọt (M5, M13, M15). Một lô kiểm thêm chưa chạy được.

## Concerns

- Ba lỗ test (M13, M15, M5) và thiếu test ngưỡng 20 ở UI.
- Email trong đầu trang học viên: vượt spec.
- Không sửa file nào trong src/, supabase/, scripts/. Không commit, không stash, không db:reset, không deploy. Vite 5173 và supabase functions không do tôi khởi động, vẫn chạy.

## Câu hỏi chưa giải quyết

- Có duyệt chạy lại lô probe bị chặn (phân trang, biên 20 lượt, null id/khoá) không?
- Email học viên và tên/email giáo viên trong đầu trang có đúng ý định sản phẩm không?
- Ngưỡng 20 câu tính theo tổng hay theo từng Part?
