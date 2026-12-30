# Phase 2: Điểm danh và popup

## Context Links

- [plan.md](plan.md), [phase 1](phase-01-lich-co-dinh-va-buoi-hoc.md)
- Khung chung: `src/routes/practice-shell.tsx`; mẫu tự làm mới: `src/features/notifications/use-notifications.ts`

## Overview

Ưu tiên P2. Trạng thái: code xong, đã review 8/10 (0 critical, 0 high; 2 medium đã sửa), chưa deploy. Đến giờ học, giáo viên của lớp thấy popup danh sách học viên. Buổi bỏ lỡ nằm trong "Chưa điểm danh".

## Key Insights

- `/classes` và `/students` của giáo viên cũng nằm trong `practice-shell.tsx`, nên gắn popup một chỗ là đủ.
- Không có ngày vào lớp của từng em. Điểm danh bù cho buổi cũ sẽ kéo cả em mới vào, nên cần cách bỏ một em khỏi buổi.
- Giáo viên có thể đang làm bài full test hoặc đang gõ nhận xét. Popup lấy focus đúng lúc đó sẽ nuốt phím.

## Requirements

- Mỗi em: Có mặt (mặc định) hoặc Nghỉ. Nghỉ bắt buộc chọn lý do; "Khác" bắt buộc ghi chú (≤ 300 ký tự).
- "Không tính em này": không lưu hàng cho em đó ở buổi này. Đây không phải trạng thái thứ ba, chỉ là không có dữ liệu.
- Điểm danh được từ giờ bắt đầu trở đi, sửa lại được, bỏ điểm danh được. Lớp đã kết thúc vẫn sửa được buổi cũ.
- Popup hiện từ giờ bắt đầu tới hết buổi. "Để sau" nhắc lại sau 10 phút, giữ qua F5. Nhiều lớp trùng giờ hiện lần lượt.
- Không hiện popup với: admin, học viên, buổi đã huỷ, đã điểm danh, lớp đã kết thúc, lớp chưa có học viên.
- "Chưa điểm danh": buổi đã bắt đầu, chưa lưu, lớp có học viên, `created_at <= starts_at`.

## Architecture

Migration `20270117090000_class_attendance.sql`:

```
class_attendance
  PK (session_id, student_id)
  session_id → class_sessions ON DELETE RESTRICT   -- xoá lớp không làm mất lịch sử điểm danh
  student_id → students ON DELETE CASCADE
  is_present boolean, absence_reason, absence_note
  absence_reason: sick | busy | school_exam | technical | no_notice | other
  CHECK: có mặt thì không lý do; nghỉ thì có lý do; other thì có ghi chú
  index (student_id)
```

| RPC | Việc |
|---|---|
| `class_attendance(session)` | Buổi, `marked_at`, các em đã lưu và các em đang ở lớp mà chưa có hàng |
| `class_attendance_save(session, entries, expected_marked_at)` | Thay cả danh sách. `marked_at` khác bản đã mở → `attendance_changed`. Em không thuộc lớp và chưa có hàng → `invalid_attendance` |
| `class_attendance_clear(session, expected_marked_at)` | Bỏ điểm danh |
| `attendance_due()` | Chỉ role teacher, chỉ lớp có `teacher_id = auth.uid()`: buổi đang diễn ra và trong 30 phút tới, kèm giờ server |

`class_schedule` (đợt 1) thêm trạng thái điểm danh của từng buổi, số có mặt và số nghỉ. `class_overview` không đổi: danh sách "Chưa điểm danh" đọc từ `class_schedule`.

**Đồng hồ popup** (`use-attendance-due.ts`): gọi `attendance_due()` lúc mở, khi quay lại tab, và mỗi 5 phút. Lệch giờ máy bù bằng giờ server.
Hẹn giờ tới buổi kế tiếp, nên popup hiện đúng giờ mà không phải hỏi server liên tục. "Để sau" lưu ở `localStorage` theo user và buổi, kiểm lại trước khi hiện.

**Khi nào chờ:** đang ở trang làm bài (`/practice/:id/do`, `/dictation/:id/:groupId`), hoặc đang mở hộp thoại khác, hoặc vừa gõ trong ô nhập
(chờ tới 30 giây sau phím cuối; con trỏ chỉ nằm yên trong ô thì không giữ lời nhắc mãi). Hết lý do chờ mà buổi còn diễn ra thì hiện.

### Giao diện

```
Điểm danh: Lớp A
Thứ Ba 05/01, 19:00–21:00                      Có mặt 11 · Nghỉ 1
Nguyễn A           [✓ Có mặt] [ Nghỉ ]
Trần B             [ Có mặt ] [✕ Nghỉ ]
   Lý do: (Ốm) (Bận việc) (Lịch thi ở trường) (Lỗi mạng hoặc thiết bị) (Không báo) (Khác)
   Ghi thêm: [                              ]
Lý do nghỉ sẽ được in trong báo cáo học tập.
                                   [Để sau]  [Lưu điểm danh]
```

- Mỗi em một nhóm hai lựa chọn có icon và chữ, tên em là nhãn nhóm, vùng chạm ≥ 44 px, cách nhau ≥ 8 px.
- Chọn Nghỉ thì mở lý do ngay dưới tên. Lưu khi thiếu lý do: báo cạnh đúng em đó và đưa focus tới.
- Danh sách cuộn bên trong, hai nút cuối luôn thấy. Focus lúc mở nằm ở tiêu đề, không ở nút Lưu. Esc = "Để sau" khi chưa sửa gì; đã sửa thì chỉ đóng bằng nút. Chạm ra ngoài không đóng.
- Đang lưu thì khoá nút; lỗi mạng giữ nguyên lựa chọn; xong thì báo "Đã lưu điểm danh" bằng `role="status"`.
- Trong trang lớp, cùng form này mở từ buổi trên lịch hoặc từ "Chưa điểm danh" ở Tổng quan và Lịch học.

## Related Code Files

- Tạo: migration trên; `supabase/tests/class-attendance.sql`; `scripts/verify-attendance-due.ts`;
  `src/features/attendance/`: `attendance-api.ts`, `attendance-form.tsx`, `attendance-row.tsx`, `absence-reasons.ts`, `attendance-due.ts` (thuần),
  `use-attendance-due.ts`, `attendance-popup.tsx`; `src/features/teacher/schedule/unmarked-sessions.tsx`
- Sửa: `src/routes/practice-shell.tsx` (nạp động, chỉ role teacher, `key` theo user id), `session-dialog.tsx`, `schedule-calendar.tsx`,
  `class-overview-panel.tsx`, câu lỗi xoá lớp trong `use-classes.ts` (`23503` giờ có hai nguyên nhân), ma trận quyền, `package.json`,
  `CLAUDE.md`, `docs/deployment.md`

## Implementation Steps

1. Test SQL, rồi migration.
2. Logic thuần "buổi nào hiện, bao giờ hiện lại" và script kiểm với giờ giả.
3. Form điểm danh dùng chung, nối vào trang lớp trước.
4. Popup, chạy `verify:student-bundle`.
5. Kiểm trình duyệt với buổi bắt đầu sau 1 phút, rồi tài liệu, `verify:all`, review.

## Todo List

- [x] Test SQL và migration (`class-attendance.sql` 82/82 PASS theo review)
- [x] Form và danh sách "Chưa điểm danh"
- [x] Đồng hồ và popup (kịch bản trình duyệt 42/42 PASS theo review)
- [x] Ma trận quyền, tài liệu, `verify:all` (105/105), review

## Success Criteria

- Popup hiện đúng giờ khi tab mở sẵn; không hiện cho admin và học viên; "Để sau" giữ qua F5 và nhắc lại sau 10 phút; hết buổi thì thôi.
- Đang gõ nhận xét báo cáo hoặc làm full test lúc đến giờ: không mất chữ, không mất bài.
- Hai tab cùng lưu: tab sau báo dữ liệu đã đổi, không ghi đè im lặng.
- Em chuyển lớp vẫn còn trong buổi cũ của lớp cũ. Giáo viên mới của em không gọi được buổi của lớp cũ.
- Gói JS của học viên không tăng vì popup (nạp động).

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| App không mở lúc học | Danh sách "Chưa điểm danh" |
| Tab nền bị trình duyệt làm chậm đồng hồ | Kiểm lại ngay khi quay lại tab |
| Lớp có điểm danh không xoá được | Có chủ ý; câu lỗi nói rõ và gợi ý "Kết thúc lớp" |
| Form mở lâu: học viên vào lớp sau khi mở, hoặc buổi bị dời lúc form đang mở | Hạn chế đã biết. Lưu vẫn nhận và em mới thành "Không tính" mà không báo. Có nút "Tải lại danh sách" khi phiếu cũ. Tiêu đề giờ không đổi lúc đang mở |
| Đồng hồ popup không có test tự động trong repo | Hạn chế đã biết. Chỉ kiểm bằng kịch bản trình duyệt 42/42. Hai tab lưu đồng thời chỉ kiểm bằng đọc code |
| Đang gõ mà dừng nghĩ hơn 30 giây khi con trỏ còn trong ô | Giữ ngưỡng 30 giây theo spec. Nếu giáo viên phản ánh focus nhảy thì xem lại |

## Security Considerations

`attendance_due()` không nhận id từ client. Lý do nghỉ không vào log, câu lỗi, `localStorage` hay function học viên. Ghi chú là chữ thuần.

## Next Steps

Đợt 3 đọc `class_attendance` cho báo cáo.
