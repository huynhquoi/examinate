# Đợt 2: Số liệu, nháp, chốt và bản in

## Context Links
- [plan.md](plan.md), [đợt 1](phase-01-ngay-lop-va-diem-dau-vao.md), [thiết kế](../reports/brainstorm-261230-1210-bao-cao-hoc-tap.md)
- Số liệu có sẵn: `student_overview`, `student_assignment_list` (migration 20270108), `student_activity_calendar` (20270109), `assignment_outcome` (20270111)
- UI có sẵn: `src/features/teacher/student-detail/score-trend-chart.tsx`, `src/components/ui/chart.tsx`

## Overview
Priority P2. Status: **in-progress**. Đã build và test (SQL 135/135, 29/29; role-matrix, student-bundle, tsc, lint đạt), đang ở PR, chưa merge, chưa deploy. Vế "thử Safari" của AC6: chủ dự án bỏ yêu cầu này 2026-12-30; mới thử WebKit qua WKWebView, chưa thử ứng dụng Safari. Giáo viên mở báo cáo của một em, chọn kỳ và bài đầu ra, viết nhận xét, chốt, rồi in bằng trình duyệt.

## Key Insights
- Khung app là `h-dvh overflow-hidden`, vùng cuộn nằm trong `<main>`. In nguyên như vậy chỉ ra **một** trang. Phải gỡ chiều cao và overflow khi in. Repo chưa có style in nào.
- Biểu đồ co theo khung chứa có thể sai cỡ lúc in. Biểu đồ của báo cáo dùng kích thước cố định và tắt hiệu ứng.
- App có chế độ tối. Tờ báo cáo luôn nền trắng chữ đen, cả trên màn hình.
- `practice_answers` chỉ có câu đã trả lời, nên số câu bỏ trống = số câu trong phạm vi lượt trừ số hàng.
- `assignment_status()` so với `now()`, không dùng được cho kỳ đã qua. Hàm số liệu tự so với mốc của kỳ, nhưng vẫn lấy lúc xong từ `assignment_outcome()`.

## Requirements
**Luồng**
- Vào từ tab mới "Báo cáo" ở chi tiết học viên (danh sách bản nháp và bản đã chốt, nút "Tạo báo cáo"), và từ nút trên mỗi dòng ở bảng Tiến độ của lớp.
- Kỳ mặc định: ngày của lớp; thiếu ngày kết thúc thì lấy hôm nay. Thiếu ngày bắt đầu thì giáo viên phải chọn.
- Em chưa có lớp thì không tạo được, có câu giải thích. Đã có nháp của lớp hiện tại thì mở nháp đó, không tạo thêm.
- Nháp: sửa kỳ, chọn bài đầu ra, viết 6 ô nhận xét, bấm Lưu. Rời trang khi chưa lưu phải xác nhận. Nhận xét đang gõ hiện ngay trên tờ báo cáo kèm dòng "có thay đổi chưa lưu"; số liệu theo kỳ và bài đầu ra chỉ đổi sau khi lưu. In được, có chữ "Bản nháp" ở mọi trang.
- Chốt: có hộp xác nhận; còn thay đổi chưa lưu thì phải lưu trước. Chốt xong chỉ đọc.
- "Tạo bản mới" từ bản đã chốt: nháp mới chép kỳ, bài đầu ra và nhận xét. Bản cũ vẫn mở và in lại được. Xoá được nháp, không xoá được bản đã chốt.

**Nội dung**

| Trang | Nội dung |
|---|---|
| 1. Tổng kết | Tên, mã, lớp, giáo viên, kỳ; mục tiêu, điểm đầu vào, đầu ra, mức tăng; số full test, lượt theo Part, ngày học, bài giao đã xong |
| 2. Tiến bộ | Đường điểm full test kèm đường mục tiêu; cao nhất, trung bình, trung bình 3 bài gần nhất; Nghe/Đọc đầu và cuối khoá khi có đủ; bảng tỷ lệ đúng theo Part kèm câu ghi cách tính |
| 3. Bài giao | Đúng hạn, trễ, chưa xong (còn hạn / quá hạn); bảng bài giao |
| 4. Nhận xét | Chung, điểm mạnh, cần cải thiện, kế hoạch tiếp, mục tiêu tiếp, lời nhắn |

Mỗi phần bắt đầu ở trang mới; nội dung dài thì tràn sang trang sau. Ô nhận xét trống thì không in tiêu đề của ô đó.

**Quy tắc số liệu**
- Em đã chuyển lớp: nháp của lớp cũ chỉ xem và xoá được. Lưu và chốt đều báo `report_class_changed`; giáo viên chép chữ rồi tạo bản mới ở lớp hiện tại.
- Bài giao thuộc kỳ khi `created_at` nằm trong kỳ và bài thuộc lớp của báo cáo. Xong sau kỳ = chưa xong.
- "Quá hạn" so hạn với `least(now(), cuối kỳ)`.
- Bài có đề hoặc sổ đang ẩn: đã xong thì vẫn tính, chưa xong thì bỏ khỏi báo cáo vì em không làm được. `class_progress` bỏ hết bài ẩn, nên hai chỗ có thể khác số.
- Tỷ lệ đúng theo Part = đúng / **đã trả lời** của Thi thử đã nộp trong kỳ, ghi kèm số câu bỏ trống. Kỳ lấy sẵn theo ngày của lớp nên đây là số của cả khoá; tiêu đề bảng ghi rõ khoảng ngày.
- Ngày học tính đủ bốn nguồn: Thi thử đã nộp, Luyện tập, nghe điền từ, ôn từ.
- Mức tăng chỉ có khi đủ điểm đầu vào và đầu ra; được phép âm. Thiếu dữ liệu ghi "Chưa có dữ liệu"; đếm ra 0 thì ghi 0.
- Trung bình 3 bài: có ít hơn 3 bài thì ghi rõ là trung bình của mấy bài.

## Architecture
Migration `20270115090000_learning_reports.sql`.

```sql
create table public.learning_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  period_from date not null, period_to date not null,          -- to >= from, at most 730 days
  final_attempt_id uuid references public.practice_attempts(id) on delete set null,
  comments jsonb not null default '{}',
  status text not null default 'draft',                         -- draft | final
  version integer,                                              -- set on finalise, per (student, class)
  snapshot jsonb,
  created_by uuid references auth.users(id) on delete set null,
  finalized_by uuid references auth.users(id) on delete set null,
  finalized_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((status = 'final') = (snapshot is not null and version is not null and finalized_at is not null))
);
create unique index on public.learning_reports (student_id, class_id) where status = 'draft';
create unique index on public.learning_reports (student_id, class_id, version) where status = 'final';
```

RLS bật, không policy, revoke all khỏi `anon` và `authenticated`. Thêm index cho các FK còn lại.
Bản đã chốt bất biến ở mức hàm: không RPC nào update hay delete hàng `final`. Lớp bị xoá thì bản đã chốt vẫn đọc được từ
`snapshot`; nháp của lớp đó chỉ còn xoá được.

| RPC | Việc |
|---|---|
| `learning_report_data(student, class, from, to, final_attempt)` | **Nội bộ**, không grant cho ai. Trả toàn bộ số liệu, tên, mục tiêu, điểm đầu vào trong một câu `select` |
| `learning_report_list(p_student_id)` | Danh sách, không kèm snapshot |
| `learning_report_create(p_student_id, p_from, p_to, p_copy_from default null)` | Lớp lấy từ hàng `students`, không nhận từ client. Đã có nháp thì trả id nháp đó, không ghi đè. `p_copy_from` phải là báo cáo của cùng em và cùng lớp |
| `learning_report_get(p_report_id)` | Nháp: tính trực tiếp. Đã chốt: chỉ đọc `snapshot` |
| `learning_report_save(p_report_id, p_from, p_to, p_final_attempt_id, p_comments, p_updated_at)` | Chỉ nháp. `updated_at` lệch → `P0001 report_changed`; không còn là nháp → `P0001 report_not_draft`; lớp đã đổi → `22023 report_class_changed` |
| `learning_report_finalize(p_report_id, p_updated_at)` | Khoá hàng `students` rồi hàng báo cáo, tính lại, cấp `version`, ghi `snapshot`, trong một transaction |
| `learning_report_delete_draft(p_report_id)` | Chỉ nháp; không còn nháp → `P0001 report_not_draft` |

- Mã `P0001` thay `40001` để trình duyệt hay proxy không tự thử lại lỗi tuần tự. Các lỗi P0001 được phân biệt theo message.
- Helper nội bộ, không grant cho client: `learning_report_gate`, `learning_report_attempt_ok`, `learning_report_comments_ok`, `learning_report_lock_draft` (khoá `students` trước, rồi báo cáo; dùng cho save và finalize).

- `comments` chỉ nhận 6 khoá cố định, mỗi giá trị là chữ thuần tối đa 2000 ký tự. Khoá lạ hoặc kiểu khác → `22023`.
- `final_attempt_id` phải là full test đã nộp, của đúng em, trong đúng kỳ. Kiểm ở cả `save` lẫn `finalize`. Đổi kỳ làm bài rơi ra ngoài thì form bỏ chọn và báo cho giáo viên.
- `p_updated_at` giữ nguyên chuỗi server trả: qua `Date` của JS sẽ mất phần micro giây và luôn báo lệch.
- `snapshot` có `schema: 1`, để sau này đổi mẫu vẫn đọc được bản cũ.

## Related Code Files
**Tạo**
- `supabase/migrations/20270115090000_learning_reports.sql` (quá dài thì tách hàm số liệu sang `20270115100000_…`)
- `supabase/tests/learning-reports.sql` (quyền, vòng đời) và `learning-report-data.sql` (số liệu, mép ngày)
- `src/features/teacher/reports/`: `report-types.ts`, `report-format.ts`, `use-reports.ts`, `reports-tab.tsx`, `create-report-dialog.tsx`, `report-editor.tsx`, `report-draft-form.ts`, `report-draft-fields.tsx`, `period-fields.tsx`, `confirm-report-dialog.tsx` (thay `finalize-dialog.tsx`), `final-report-view.tsx`, `print-button.tsx`, `report-sheet.tsx`, `report-section.tsx`, `report-summary-page.tsx`, `report-progress-page.tsx`, `report-assignments-page.tsx`, `report-comments-page.tsx`, `report-score-chart.tsx`, `use-print-report.ts`, `report-print.css`
- `src/routes/teacher/student-report.tsx`

**Sửa**
- `src/routes/staff/staff-app.tsx`: `studentRoutes` thêm `:studentId/reports/:reportId`; `src/routes/class-breadcrumbs.ts`
- `src/routes/teacher/student-detail.tsx`, `student-detail-tabs.ts`: tab "Báo cáo"
- Bảng Tiến độ của lớp: nút "Báo cáo" mỗi dòng
- `src/components/app-shell/app-shell-layout.tsx`: class `print:` ẩn đầu trang, menu, breadcrumb, chân trang; bỏ chiều cao và overflow. File này dùng chung với học viên: KHÔNG import gì từ `features/teacher`
- `scripts/verify-role-matrix.ts`, `package.json` (`test:learning-reports`, `test:learning-report-data`, vào `verify:all`)
- `CLAUDE.md`, `docs/deployment.md`

## Implementation Steps
1. Test SQL số liệu trước, có dữ liệu ở đúng 00:00 ngày đầu, 23:59:59 ngày cuối và 00:00 ngày sau kỳ, giờ Việt Nam.
2. `learning_report_data`. Đối chiếu số bài giao với `student_assignment_list` trên cùng dữ liệu.
3. Bảng và các RPC vòng đời, kèm test quyền, test chốt hai lần và test `updated_at` lệch.
4. `verify:role-matrix` cho mọi RPC mới.
5. Tờ báo cáo với dữ liệu thật trên local, rồi style in. In thử ra PDF sớm, trước khi làm form.
6. Form nháp, chốt, tạo bản mới, tab Báo cáo, nút ở bảng Tiến độ.
7. In: đổi `document.title` thành `Bao-cao_<học viên>_<lớp>_v<n>` trước khi gọi `window.print()`, trả lại ở `afterprint`. Trình duyệt lấy title làm tên file gợi ý.
8. Cập nhật tài liệu, chạy `verify:all`, rồi review.

**Style in:** `@page { size: A4; margin: 14mm }`; mỗi phần `break-before: page` trừ phần đầu; hàng bảng, ô số và biểu đồ
`break-inside: avoid`; `thead` lặp lại mỗi trang; nhận xét được phép ngắt giữa đoạn; `print-color-adjust: exact`.

## Todo List
- [x] Test và hàm số liệu (`test:learning-report-data` 29/29)
- [x] Bảng, RPC vòng đời, test quyền (`test:learning-reports` 135/135)
- [x] `verify:role-matrix` (tự chạy lại, đạt)
- [x] Tờ báo cáo 4 phần và style in
- [x] Form nháp, chốt, bản mới, xoá nháp (`confirm-report-dialog.tsx`)
- [x] Tab Báo cáo và nút ở bảng Tiến độ (`reports-tab.tsx`, `class-progress-table.tsx`)
- [x] Kiểm PDF in thật, lưu bằng chứng vào `evidence/` (chỉ dữ liệu bịa). Chromium và WebKit (WKWebView) đạt, có 4 ảnh. Ứng dụng Safari KHÔNG thử: chủ dự án bỏ yêu cầu này 2026-12-30
- [x] CLAUDE.md §4, §8; `docs/deployment.md` mục báo cáo (đã kiểm trong file)
- [x] `verify:all` xanh trên bản cuối (98/98), review xong

## Success Criteria
- Chốt rồi đổi tên em, đổi tên lớp, đổi mục tiêu, nộp thêm bài, xoá bài giao, xoá lớp: `learning_report_get` trả y nguyên.
- Ngay sau khi chốt, số trong `snapshot` bằng số xem trước trên cùng dữ liệu.
- Hai lần chốt cùng lúc ra một bản; lần sau báo lỗi, không tạo thêm version.
- Mép ngày đúng ở cả ba mốc của bước 1; bài xong sau kỳ tính là chưa xong.
- Không lỗi và không hiện `NaN` hay `null` với em: không có bài nào, không full test, không bài giao, chưa có tài khoản, thiếu mục tiêu hoặc điểm đầu vào, chỉ có tổng mà thiếu Nghe/Đọc.
- PDF in thật từ Chrome, kèm một lần thử Safari (chủ dự án bỏ yêu cầu này 2026-12-30): 30 bài giao, nhận xét 2000 ký tự mỗi ô, 20 full test. Không mất nội dung, không cắt ngang hàng, đủ dấu tiếng Việt, đúng nền trắng khi app đang ở chế độ tối.
- Giáo viên B, giáo viên bị khoá, học viên và `anon` bị chặn ở mọi RPC. Em chuyển lớp: giáo viên mới xem được, giáo viên cũ thì không.
- `verify:student-bundle` xanh.

## Risk Assessment
| Rủi ro | Cách tránh |
|---|---|
| Sang trang vỡ bảng, biểu đồ | In PDF thật ngay bước 5, dùng dữ liệu dài |
| Sửa khung app làm hỏng trang khác | Chỉ thêm class `print:`; kiểm lại một trang học viên và một trang quản lý |
| Số khác trang chi tiết học viên (chia cho mọi câu) | In câu ghi cách tính ngay dưới bảng Part |
| Hai người cùng sửa một nháp | `p_updated_at`, báo lỗi và giữ chữ đang gõ |
| Trình duyệt tự thêm ngày và URL vào mép giấy | Ghi hướng dẫn ngắn cạnh nút In: tắt "Đầu trang và chân trang" |
| Form không biết em đã chuyển lớp sau khi lưu bị từ chối | Đã sửa: lưu hoặc chốt lỗi thì tải lại hồ sơ, ô khoá ngay, chữ còn nguyên |
| Safari in sai: hộp thoại, watermark, đầu bảng | Chấp nhận, chưa thử app Safari: chủ dự án bỏ yêu cầu này 2026-12-30 |

## Lệch khỏi plan
- **WebKit không lặp đầu bảng** ở trang sau, vì `thead` thành `display: block`. Plan yêu cầu `thead` lặp lại. Còn lại như một hạn chế đã biết, không mất nội dung.
- **Dấu "Bản nháp"** là nền lặp ở gốc (`html:has(.report-watermark)` trong `@media print`), không phải phần tử `position: fixed` như plan ngầm định. Safari chưa kiểm.
- **In nối tiếp (2027-01-01):** các phần không còn bắt đầu ở trang mới, vì báo cáo ngắn để trống phần lớn mỗi trang. Chỉ giữ tiêu đề đi cùng nội dung và không cắt đôi hàng bảng, hàng ô số, biểu đồ.
- **Mã lỗi** xem bảng RPC. `report_class_changed` là `22023`, không phải `P0001`.

## Security Considerations
- `learning_report_data` không kiểm quyền nên không được grant cho role client nào; test phải chứng minh.
- `student_notes` KHÔNG BAO GIỜ được đọc hay chép vào báo cáo.
- Nhận xét là chữ thuần, dựng bằng React, không bao giờ `dangerouslySetInnerHTML`.
- Báo cáo chỉ có tên đề và số liệu, không có nội dung câu hỏi, đáp án hay từ vựng.
- Repo public: ảnh và PDF trong `evidence/` chỉ dùng tên bịa. `.gitignore` chặn `*.pdf`, nên bằng chứng là ảnh chụp từng trang.

## Tài liệu phải sửa
- `CLAUDE.md` §4: thêm `learning_reports` và các RPC; dòng `student_goals` "học viên KHÔNG thấy" đổi thành "KHÔNG thấy trong app, chỉ có trong báo cáo giáo viên in ra gửi".
- `CLAUDE.md` §8: thêm các RPC `learning_report_*` vào danh sách dùng `can_view_student()`.
- `docs/deployment.md`: mục mới cho migration này.

## Deploy
`db push` trước, Vercel sau. Không có Edge Function, không đụng bucket. Trạng thái: chưa commit, chưa merge, chưa lên remote.

## Next Steps
Sau khi dùng thật một khoá mới xét ZIP cả lớp hoặc cho học viên xem trong app.
