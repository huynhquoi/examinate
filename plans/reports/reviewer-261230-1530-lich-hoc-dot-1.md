# Review đợt 1: lịch học của lớp (chưa commit, nhánh feat/lich-hoc-cua-lop)

**Điểm: 8/10.** Không có lỗi nghiêm trọng. Không thấy lỗ phân quyền. 1 lỗi mức trung bình, còn lại nhẹ.

Đường dẫn viết tắt: `M090` = `supabase/migrations/20270116090000_class_schedule.sql`, `M100` = `...100000_class_schedule_rpc.sql`, `M110` = `...110000_class_session_rpc.sql`, `S/` = `src/features/teacher/schedule/`.

## Trung bình

### 1. Sửa lịch của khoá chưa có buổi nào qua thì sinh ra buổi trong quá khứ
`M090:90-110`. Lọc `t.at > now()` dựa vào `v_started` (đã có buổi qua), trong khi phase-01 ghi "từ hiện tại (đã có buổi)".

Tái hiện (DB local, BEGIN … ROLLBACK):
- Đặt lịch `starts_on` = hôm qua, 3 buổi, thứ của ngày mai: 31/12, 07/01, 14/01.
- Đổi sang thứ của hôm qua: ra **29/12 (past=true)**, 05/01, 12/01.

Hậu quả: có một buổi "đã qua" chưa từng dạy, `starts_on` bị khoá (`schedule_started`), đợt 2 có thể coi là buổi cần điểm danh. Chỉ sửa được bằng huỷ buổi đó hoặc xoá lịch. Cửa sổ hẹp: từ ngày khai giảng tới buổi đầu tiên.

Sửa gợi ý: chỉ sinh buổi quá khứ khi lớp chưa có buổi nào, hoặc khi `starts_on` đổi. Tức là khi `v_total > 0 and p_starts_on = classes.starts_on` thì `v_from = greatest(p_starts_on, hôm nay)` và `t.at > now()`. Thêm test SQL cho ca này.

## Nhẹ

### 2. Thông báo sai khi dời hoặc thêm buổi trước ngày bắt đầu
`S/use-class-schedule.ts:9`. `class_session_move` và `class_session_add` cũng trả `before_class_start` (đã tái hiện với move). Người dùng đọc "Đã có buổi được dời hoặc thêm trước ngày bắt đầu này" trong hộp Dời hay Thêm, không hiểu là ngày mình chọn sai.
Sửa: dùng câu trung tính, ví dụ "Buổi học không được trước ngày bắt đầu khoá (hoặc đã có buổi trước ngày bắt đầu mới)", hoặc đặt câu riêng theo `action.type`.

### 3. Lý do "Khác" chỉ gồm xuống dòng vẫn được nhận
`M100:59`. `btrim` chỉ cắt dấu cách. Tái hiện: `class_session_cancel(id,'other',E'\n\n')` thành công, `note` dài 2 ký tự toàn xuống dòng. `required` của textarea cũng cho qua, nên làm được từ giao diện.
Sửa: kiểm `coalesce(p_note,'') !~ '\S'` và lưu bản đã trim cả `\r\n\t`.

### 4. Tài liệu có hai câu không đúng
- `CLAUDE.md:201` vẫn ghi `starts_on, ends_on` "chỉ RPC class_set_dates ghi". Giờ `class_schedule_set` và các RPC buổi học cũng ghi (qua `class_sessions_replan`).
- `docs/deployment.md:895` ghi web cũ "báo lỗi chung". Thực tế web cũ map mã `22023` thành "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.", tức là báo **sai lý do** (xem `ERRORS` cũ trong `use-set-class-dates.ts`). Không hỏng dữ liệu. Chỉ cần sửa câu trong tài liệu (cả bảng rủi ro của phase-01).

### 5. Câu trong hộp Thêm buổi không luôn đúng
`S/add-session-dialog.tsx:44`: "một buổi ở cuối khoá sẽ được bỏ bớt". Khi không còn buổi tương lai còn nguyên thì số buổi dự kiến tăng 1. Thêm vế "nếu còn buổi để bớt".

### 6. Cận ngày của web và server lệch nhau
`S/schedule-limits.ts:2` cho từ 2000, server từ 2020 (`class_schedule_check`, `class_session_time`). Nhập 2019 nhận `invalid_schedule` chung chung (đã tái hiện). Đặt `DAY_MIN = '2020-01-01'`.

### 7. Hộp chi tiết giữ bản chụp buổi học cũ
`S/class-schedule-panel.tsx:117`. `opened.session` không cập nhật sau refetch. Tab khác đã dời buổi thì tab này vẫn hiện giờ cũ, bấm Dời sẽ ghi đè không cảnh báo. Gặp `session_cancelled` thì hộp vẫn hiện nút. Sửa: lưu `id`, lấy buổi từ `schedule.sessions`. (Đọc code, chưa chạy trên trình duyệt.)

### 8. Bàn phím trong ô có nhiều buổi
`S/schedule-calendar.tsx:50`. Enter đưa focus vào nút buổi đầu; tại đó phím mũi tên và Escape không làm gì, chỉ Shift+Tab quay lại ô. Nên cho Escape trả focus về ô. (Đọc code.)

## Đã kiểm, không thấy lỗi

- **Phân quyền:** mọi RPC ghi và đọc đều qua `class_schedule_gate` (`app_role` + `can_manage_class` + hàng có thật) trước khi kiểm dữ liệu; buổi không tồn tại và buổi của lớp khác cùng `42501`. Hàm nội bộ `revoke` khỏi mọi role client. `classes` chỉ cho `authenticated` INSERT/UPDATE cột `name`, SELECT có `planned_sessions`.
- **Đồng thời:** phiên thứ hai gọi `class_schedule_set` cùng lớp bị chặn ở `for update` khi phiên đầu chưa kết thúc (tái hiện với `lock_timeout=1s`, cả hai rollback). Sau khoá, mỗi câu lệnh trong plpgsql lấy snapshot mới, kể cả hàm `stable` gọi bên trong. `class_set_dates` kiểm lại `planned_sessions is null` sau khi chờ khoá.
- **Đếm buổi và ngày kết thúc:** xem trước và lưu dùng chung `class_sessions_plan`; dời, huỷ, thêm đều replan.
- **Múi giờ:** ghép `date + time` bằng `Asia/Saigon`; lưới tháng tính theo UTC trên chuỗi ngày.
- **Client:** mọi thao tác ghi làm mới `ROSTER_KEY`; bản nháp còn khi lỗi và khi qua lại bước Xoá lịch; focus sau dialog có phương án dự phòng.
- **Web cũ với DB mới:** chạy được, trừ thông báo ở mục 4.

## Chưa kiểm

- Không chạy `verify:all`, build, typecheck, bộ test SQL hay `verify:role-matrix` (đang có lượt chạy song song).
- Không mở trình duyệt: 375 px, sáng/tối, tương phản, focus, screen reader, `prefers-reduced-motion`.
- Đồng thời mới kiểm phần chặn khoá. Chưa kiểm hai phiên **commit thật** (cần ghi dữ liệu), chưa kiểm move/add/cancel song song.
- Không kiểm remote; đợt 2 và 3 ngoài phạm vi.

## Câu hỏi còn mở

- Mục 1: có chủ ý cho bổ sung buổi quá khứ khi khoá chưa có buổi nào qua không? Spec hiện ghi ngược lại.

## 2026-12-30: xem lại đợt 1 và lịch chung

Kết luận: SEALED, 8/10, không còn lỗi Critical/High. Còn 5 điểm Low, chưa sửa.

### Phát hiện (đều Low)

1. `src/features/teacher/schedule/schedule-calendar.tsx:80-83`: lịch chung (không có `onOpen`) không `preventDefault` phím Space, nên Space trên ô ngày cuộn trang (đo được `main.scrollTop` 1331 -> 1480 ở 375 px). Sửa: gọi `preventDefault()` trước khi `return`.
2. Cùng chỗ, dòng 85: ở 375 px, Enter trên ô có từ 2 buổi không làm gì vì chip bị ẩn. Vẫn mở được bằng Tab xuống danh sách bên dưới.
3. Mục 7 cũ (`class-schedule-panel.tsx`, hộp buổi giữ bản chụp lúc mở): tự đánh giá Low. Cần hai tab hoặc hai người, chỉ là dữ liệu theo dõi, ngày gốc vẫn giữ; lần dời sau đè ngày và lý do của lần trước mà không báo.
4. `class_session_move/cancel` trên buổi vừa bị một lần "Sửa lịch" đồng thời thay mất trả 42501, client hiện "Lớp không tồn tại hoặc không phải lớp của bạn." (`use-class-schedule.ts`, `toError`). Câu báo sai nguyên nhân; không mất dữ liệu.
5. `today-sessions-card.tsx:15`: số đếm lấy từ `query.data` chưa lọc theo danh sách lớp, còn danh sách bỏ lớp chưa biết. Lớp vừa tạo ở nơi khác có thể làm số và danh sách lệch tới lần tải lại.

### Mục cũ

1-6 và 8 đã sửa trong code hiện tại. 7 để nguyên (mục 3 ở trên).

### Đã kiểm

- `test:class-schedule` 167/167, `test:class-dates`, `verify:role-matrix`, `verify:schedule-month` (cả TZ New York và Kiritimati).
- Đua commit thật trên DB tạm (chỉ schema, đã xoá): set/set, set/cancel, add/add, move/move đều xếp hàng, không trùng buổi, planned = số buổi còn. Lưu lại cùng lịch giữ nguyên id.
- Chromium với backend giả (không ghi DB): 375 và 1280, sáng/tối, tương phản chữ >= 4.5, bàn phím trên lịch và 4 hộp thoại, múi giờ khác, tài khoản admin thấy tên giáo viên. Chưa đo tương phản viền focus và chấm màu; chưa thử screen reader, Safari.
- Dải tab trang chi tiết lớp cuộn ngang trong chính nó ở 375 px; trang không cuộn ngang.
