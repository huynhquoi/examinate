# Phase 1: Lịch cố định, buổi học và lịch tháng

## Context Links

- [plan.md](plan.md), [thiết kế](../reports/brainstorm-261230-1447-lich-hoc-va-diem-danh.md)
- Mẫu RPC: `supabase/migrations/20270114090000_class_dates_entry_scores.sql`
- Mẫu lưới bàn phím: `src/features/teacher/student-detail/activity-calendar.tsx`, `calendar-weeks.ts`

## Overview

Ưu tiên P2. Trạng thái: done, chưa deploy remote. Lớp có lịch cố định và số buổi dự kiến; app sinh buổi, tính ngày kết thúc, hiện lịch tháng, cho dời, huỷ, thêm buổi.

## Key Insights

- N buổi hữu hạn nên sinh hết một lần, không cần job định kỳ.
- `classes.ends_on` đang được tiêu đề lớp và hộp tạo báo cáo đọc. Server ghi vào chính cột này thì các chỗ đó không phải sửa.
- Buổi đã dời vẫn chiếm ngày gốc. Không bỏ qua ngày gốc khi sinh lại thì buổi cũ hiện lại.
- Lớp đang học dở: lưu lịch lần đầu sinh cả buổi đã qua, để số buổi và ngày kết thúc đúng. Các buổi này có `created_at > starts_at` nên đợt 2 không nhắc điểm danh.

## Requirements

- Form lịch: ngày bắt đầu, số buổi 1–200 (gợi ý 36–40), ít nhất một thứ, mỗi thứ có giờ và thời lượng 15–480 phút riêng.
- Xem trước số buổi và ngày kết thúc trước khi lưu, lấy từ server.
- Dời và huỷ bắt buộc có lý do; "Khác" bắt buộc có ghi chú (≤ 300 ký tự). Thêm buổi: ghi chú tuỳ chọn.
- Lớp có lịch thì mục "Ngày học" không sửa tay được nữa; lớp không có lịch giữ nguyên như hiện nay.
- Lớp đã kết thúc: xem được lịch, không đổi được (`class_ended`).

## Architecture

Migration `20270116090000_class_schedule.sql`:

```
classes            + planned_sessions smallint null, check 1..200   -- NULL = chưa đặt lịch
class_schedule_slots  PK (class_id cascade, weekday 1..7 theo ISO), starts_at time, duration_minutes 15..480
class_sessions
  id, class_id (cascade), source: schedule | added, status: scheduled | cancelled
  original_starts_at, starts_at timestamptz, duration_minutes
  change_reason, change_note, changed_by (set null), changed_at   -- dời hoặc huỷ
  marked_at, marked_by (set null)                                 -- đợt 2 ghi
  created_at
  unique (class_id, starts_at) where status = 'scheduled'
  change_reason: teacher_busy | holiday | class_request | technical | other
```

"Còn nguyên" = `source = 'schedule'`, `scheduled`, `changed_at` và `marked_at` NULL, `starts_at > now()`.

Hàm nội bộ (không role client nào gọi được):

- `class_sessions_plan(class, starts_on, planned, slots)` (stable): trả các buổi cố định cần có.
  1. `kept` = buổi chưa huỷ và không còn nguyên. `need = planned - kept`; âm thì lỗi `planned_below_held`.
  2. Duyệt ngày từ `starts_on` (lần đầu) hoặc từ hiện tại (đã có buổi), ghép với `slots`.
  3. Bỏ ngày trùng ngày gốc của một buổi `schedule` đang giữ (kể cả đã huỷ) và giờ trùng buổi đang giữ. Lấy `need` buổi đầu.
- `class_sessions_replan(class)`: xoá buổi còn nguyên không có trong kết quả, chèn buổi thiếu, **giữ id buổi đã khớp**,
  rồi ghi `ends_on` = ngày Việt Nam của buổi chưa huỷ muộn nhất.

RPC cho `authenticated`:

| RPC | Việc |
|---|---|
| `class_schedule(class)` | Ngày bắt đầu, N, lịch từng thứ, mọi buổi, số đếm, giờ server. Một lần gọi, đổi tháng không gọi lại |
| `class_schedule_preview(class, starts_on, planned, slots)` | Số buổi, ngày kết thúc. Không ghi |
| `class_schedule_set(class, starts_on, planned, slots)` | Lưu và sinh lại. Đã có buổi qua thì không đổi được `starts_on` (`schedule_started`) |
| `class_schedule_clear(class)` | Xoá lịch để làm lại. Có buổi đã điểm danh thì chặn (`schedule_has_attendance`) |
| `class_session_move(session, date, time, duration, reason, note)` | Chặn: đã điểm danh, đã huỷ, trước ngày bắt đầu, trùng giờ (`session_time_taken`) |
| `class_session_cancel(session, reason, note)` | Chặn: đã điểm danh, đã huỷ |
| `class_session_add(class, date, time, duration, note)` | Cho cả ngày đã qua. N tăng 1 khi không còn buổi để bỏ |

`class_set_dates`: thêm lỗi `class_has_schedule` khi `planned_sessions` khác NULL.

### Giao diện

Tab "Lịch học" (`?tab=schedule`) sau "Tổng quan", theo màu và component sẵn có của app.

```
36 buổi dự kiến · Đã qua 12 · Còn 24 · Dự kiến kết thúc 28/03/2027
T3, T5, T7 lúc 19:00                       [Sửa lịch] [Thêm buổi]

‹  Tháng 1, 2027  ›  [Hôm nay]
T2     T3        T4     T5        T6     T7        CN
              …      [19:00 ✓]        [19:00 ↷ Đã dời]
```

- **Lịch tháng:** tuần bắt đầu thứ Hai. Mỗi buổi là một nút có giờ, icon lucide và chữ trạng thái, không chỉ dùng màu:
  Sắp tới, Đã qua, Đã dời, Đã huỷ (gạch ngang), Buổi thêm; đợt 2 thêm Đã điểm danh, Chưa điểm danh. Hôm nay có viền và chữ.
- **Buổi đã dời** hiện ở ngày mới; hộp chi tiết ghi ngày gốc và lý do.
- **Điện thoại (dưới `sm`):** ô ngày chỉ có chấm, bên dưới là danh sách buổi trong tháng có đủ chữ. Không cuộn ngang.
- **Bàn phím:** `role="grid"`, một ô trong thứ tự Tab, mũi tên, Home, End; Enter mở buổi trong ngày. Vùng chạm ≥ 44 px.
- **Bấm một buổi:** `DialogFrame` có ngày giờ, trạng thái, lý do, nút Dời và Huỷ. Dời/Huỷ là bước trong cùng hộp, lý do là chip `radiogroup`.
  Trước khi huỷ ghi rõ "App sẽ thêm một buổi bù ở cuối khoá".
- **Form lịch:** mỗi thứ một hàng, bật thì hiện giờ và thời lượng (mặc định chép từ hàng vừa bật). Cuối form: "36 buổi, dự kiến kết thúc 28/03/2027",
  gọi lại sau 300 ms khi ngừng nhập, `aria-live="polite"`. Đang sửa lịch cũ thì ghi "Chỉ đổi các buổi sắp tới còn nguyên".
- **Chưa có lịch:** một câu giải thích và nút "Đặt lịch học". **Đang tải:** khung giữ đúng chiều cao. **Lỗi:** cạnh ô nhập, bản nháp còn nguyên.
- Chuyển động 150–200 ms, tắt khi `prefers-reduced-motion`.

## Related Code Files

- Tạo: migration trên; `supabase/tests/class-schedule.sql`; `scripts/verify-schedule-month.ts`;
  `src/features/teacher/schedule/`: `schedule-month.ts` (thuần), `use-class-schedule.ts`, `class-schedule-panel.tsx`, `schedule-calendar.tsx`,
  `schedule-session-list.tsx`, `schedule-form-dialog.tsx`, `session-dialog.tsx`, `add-session-dialog.tsx`, `session-change-reasons.ts`
- Sửa: `src/routes/teacher/class-detail.tsx`, `src/features/teacher/classes/class-settings-menu.tsx`, `class-dates-dialog.tsx`,
  `src/features/teacher/use-classes.ts` (đọc `planned_sessions`), `supabase/tests/schema-invariants.sql`, `scripts/verify-role-matrix.ts`,
  `package.json`, `CLAUDE.md` §4 và §8, `docs/deployment.md`

## Implementation Steps

1. Viết test SQL trước cho bảng quy tắc đếm buổi trong plan.md.
2. Migration: bảng, hàm nội bộ, RPC, `revoke`/`grant`, sửa `class_set_dates`. Áp vào DB local, KHÔNG `db:reset`.
3. Logic lưới tháng thuần và script kiểm. Hook, rồi lịch tháng, form, các hộp thoại.
4. Nối tab, chuyển mục "Ngày học" sang tab Lịch học khi lớp có lịch. Mọi thao tác ghi làm mới `ROSTER_KEY`.
5. Thêm script vào `verify:all` và `verify:all:remote`, cập nhật tài liệu, kiểm trên trình duyệt, review.

## Todo List

- [x] Test SQL và migration
- [x] Lưới tháng và script kiểm
- [x] Tab, form lịch, dời, huỷ, thêm
- [x] "Ngày học" theo lịch
- [x] Lịch chung ở trang Lớp học: thẻ "Lịch dạy hôm nay", kiểu xem "Lịch" (người dùng yêu cầu thêm 2026-12-30)
- [x] Ma trận quyền, tài liệu, `verify:all`, review

## Success Criteria

- Test SQL qua: đúng N buổi, dời không tạo lại buổi ở ngày gốc, huỷ thêm một buổi bù, thêm bỏ một buổi, id buổi không đổi giữ nguyên,
  lưu lại cùng lịch không đổi gì, hai phiên lưu cùng lúc không trùng, thiếu lý do bị chặn, sai quyền trả `42501`.
- Buổi 00:30 và 23:30 nằm đúng ngày Việt Nam khi máy ở múi giờ khác.
- Lịch chung: `class_sessions_calendar(from, to)` chỉ trả buổi của lớp người gọi quản lý, tối đa 62 ngày; thẻ hôm nay ghi giờ, tên lớp,
  trạng thái và số lớp, số buổi, không đếm buổi đã huỷ; admin thấy thêm tên giáo viên.
- Lịch dùng được chỉ bằng bàn phím; 375 px không cuộn ngang; đạt tương phản ở cả sáng và tối.

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| Nhập sai ngày bắt đầu khi lớp đã có buổi qua | `class_schedule_clear` rồi đặt lại |
| Web cũ gọi `class_set_dates` cho lớp có lịch | Chỉ gặp giữa `db push` và Vercel, báo lỗi chung, không hỏng dữ liệu |
| Xem trước khác kết quả lưu | Cùng một hàm SQL |

## Security Considerations

RLS deny-all cả hai bảng; hàm nội bộ `revoke` khỏi mọi role client. `planned_sessions` không cho client ghi thẳng. Lý do hiện dạng chữ thuần.

## Next Steps

Đợt 2 dùng `class_sessions.marked_at` và ô buổi học trong lịch.
