# Kiểm thử tính năng báo cáo học tập (đợt 2)

Nhánh `feat/bao-cao-hoc-tap`, thay đổi chưa commit. Chạy trên DB local. Không sửa source, test hay migration. Không chạy lệnh `:remote`, không `db:reset`.

## Kết quả tổng

- `npm run verify:all` (runner từng bước, exit code thật): **98/98 bước pass**, exit 0. Thời gian cộng dồn ~204 s.
- `raw-p2.json` (98 bản ghi, toàn exit 0) nằm ở thư mục scratch, không xoá.
- Lần lỗi đầu tiên: **không có**. `verify:vocab-books-fn` pass ngay lần đầu (6,1 s), không cần chạy lại. Không Edge Function nào từ chối kết nối.
- `npm run lint`: exit 0, 0 lỗi, 6 cảnh báo (`react-refresh/only-export-components` ở `breadcrumb-label-context.tsx` (4), `ui/badge.tsx`, `ui/button.tsx`).
- `npm run build`: exit 0, build xong trong 4,7 s. Chỉ có cảnh báo chunk > 500 kB (`staff-app`, `index`, `exceljs`, `teacher-notebook`). Không phải lỗi.
- Chạy lại một lần hai suite báo cáo (kiểm tra flaky): cả hai pass lại.

## Số liệu test báo cáo

| Suite | Kết quả | Lần 1 | Chạy lại |
|---|---|---|---|
| `test:learning-reports` (`supabase/tests/learning-reports.sql`) | 130/130 PASS | exit 0 | exit 0 |
| `test:learning-report-data` (`supabase/tests/learning-report-data.sql`) | 29/29 PASS | exit 0 | exit 0 |

Cả hai chạy trong `begin ... rollback`, không để lại dữ liệu. Log có assertion thật (`PASS` từng dòng), không phải suite rỗng.

## Đánh giá tiêu chí

| Tiêu chí | Trạng thái | Ghi chú |
|---|---|---|
| Bản chốt không đổi sau đổi tên, đổi mục tiêu, bài nộp mới, xoá bài giao, xoá lớp | Có assertion | Một assertion gộp chạy SAU tất cả các thay đổi. Không tách từng thay đổi, nên khi lỗi không biết thay đổi nào gây ra |
| Bản chốt bằng số xem trước | Có | So `data` của bản chốt với bản nháp ngay trước khi chốt. Chỉ so `data`, không so `comments` |
| Chốt hai lần | Có | Lần hai trả P0001. Migration raise `report_not_draft` trước check `updated_at`, nên đúng lý do. Test chỉ so SQLSTATE, không so message |
| Biên ngày | Có | `learning-report-data.sql`: 23:59:59.999999 vào, 00:00 ngày sau ra, 00:00 ngày đầu vào, bài giao tạo lúc 23:59:59.999999 vào, 00:00 ra, lượt học 00:30 vào |
| Danh sách rỗng | Một phần | Có học viên không có số liệu (hs 2) và kỳ một ngày không có bài giao. Không assert `learning_report_list` trả `[]` khi học viên chưa có báo cáo |
| Giáo viên B, giáo viên bị khoá, học viên, anon bị chặn | Có | 7 RPC × từng vai trò, cùng mã 42501 cho báo cáo thật và báo cáo giả. Có thêm kiểm JWT rỗng |
| Học viên đổi lớp | Có | Giáo viên cũ mất quyền, giáo viên mới đọc được bản cũ, nháp mới theo lớp mới, số bản đếm riêng từng lớp, chặn chép từ lớp khác |
| Quyền bảng và hàm nội bộ | Có | Bảng và 5 hàm `learning_report_*` không gọi được từ anon/authenticated |

## Lỗ hổng coverage (không có assertion thật)

1. **Race khi chốt hoặc tạo nháp đồng thời.** Migration có `for update` trong `learning_report_lock_draft` và có khoá khi tạo nháp, nhưng không test nào mở hai session song song. Chỉ có test tuần tự. Đây là chỗ rủi ro nhất.
2. **Message lỗi không được assert.** Các ca `report_not_draft` và `report_changed` đều là P0001. Nếu hai lỗi đổi thứ tự hoặc đổi mã, test vẫn pass.
3. **Bản chốt không đổi: không tách từng thay đổi.** Một assertion gộp. Nên tách để biết đúng thay đổi nào làm lệch.
4. **Số liệu xem trước so với bản chốt: chỉ `data`.** `comments`, `final_attempt_id` và `finalized_at` không được so trong cùng assertion.
5. **Danh sách rỗng.** Chưa có assert `learning_report_list` trả `[]` cho học viên chưa có báo cáo, và chưa có ca lớp không có học viên.
6. **Phụ thuộc đồng hồ.** Một số assertion dùng `now()` (tuần "dừng ở hôm nay", kỳ tương lai, khớp `student_assignment_list`). Không đóng băng thời gian. Rủi ro thấp (đã chạy lại pass), nhưng có thể lệch gần nửa đêm giờ Sài Gòn.
7. **Data test chạy dưới superuser (không set role).** Không kiểm quyền ở đó, nhưng quyền đã được kiểm ở `learning-reports.sql`, nên đây không phải lỗ hổng thật.

## Đề xuất (ưu tiên)

1. Thêm một test đồng thời: hai session cùng chốt một nháp, đúng một thành công, một trả lỗi. Cùng với tạo nháp kép.
2. Assert message: `report_not_draft` cho chốt lần hai, `report_changed` cho mốc cũ.
3. Tách assertion bản chốt không đổi theo từng thay đổi.
4. So toàn bộ bản chốt với bản xem trước, không chỉ `data`.
5. Thêm assert danh sách rỗng và lớp không có học viên.
6. Đóng băng thời gian bằng ngày cố định, hoặc chuyển các assertion dùng `now()` sang ngày mốc.

## Ghi chú

- Đây là chạy trên local. Không kiểm tra remote.
- Không có test UI/e2e riêng cho trang báo cáo. Chỉ có `verify:student-bundle` (đã pass) và các script verify ở `verify:all`.

**Status:** DONE_WITH_CONCERNS
**Summary:** verify:all 98/98 pass (exit 0), lint 0 lỗi, build pass, hai suite báo cáo 159/159 pass và pass khi chạy lại. Không có lỗi nào. Có lỗ hổng coverage ở race đồng thời, message lỗi và danh sách rỗng.
**Concerns/Blockers:** Chưa có test đồng thời cho chốt/tạo nháp. Assert lỗi chỉ theo SQLSTATE.

## Lần chạy cuối (sau khi sửa theo review)

Chạy trên mã cuối, còn chưa commit, branch `feat/bao-cao-hoc-tap`. Không reset DB, không chạy lệnh remote.

| Bước | Lệnh | Exit | Kết quả |
|------|------|------|---------|
| Lint | `npm run -s lint` | 0 | 0 lỗi, 6 cảnh báo có sẵn (react-refresh ở `breadcrumb-label-context.tsx`, `badge.tsx`, `button.tsx`). Không phải code mới |
| Build | `npm run -s build` | 0 | Build xong trong 4,59s. Chỉ có cảnh báo chunk lớn (>500 kB), có sẵn |
| Verify tổng | `verify:all` (chạy qua script song song) | 0 | 98/98 bước pass, không bước nào fail |
| Báo cáo học tập (quyền, vòng đời) | `test:learning-reports` | 0 | 135/135 phép thử pass |
| Báo cáo học tập (số liệu) | `test:learning-report-data` | 0 | 32/32 phép thử pass |
| Sổ từ dùng chung | `verify:vocab-books-fn` | 0 | Pass ngay lần chạy đầu, không phải chạy lại |

Tổng hai suite báo cáo: 167/167 pass. Lần chạy trước ghi 159, con số đó đã cũ.

Cấu hình: `verify:all:remote` có đủ `test:learning-reports:remote` và `test:learning-report-data:remote`. Hai script này đều tồn tại trong `package.json` và trỏ đúng `run-sql-tests.sh remote`. Không chạy remote lần này.

Đối chiếu bốn quy tắc mới với SQL test:

| Quy tắc | Test | Kết luận |
|---------|------|----------|
| Nháp của lớp cũ đọc và xoá được; lưu và chốt cho 22023 `report_class_changed` | `learning-reports.sql` dòng 211, 212–213, 219 | Có assert, kèm kiểm message |
| P0001 phân biệt được message | `report_changed` (dòng 145–148), `report_not_draft` (dòng 162–165, 171), `report_class_gone` (dòng 230–231) | Có assert message. Lỗ hổng: dòng 172 (xoá bản đã chốt) chỉ kiểm P0001, không kiểm message |
| Xem trước = bản chốt, kể cả nhận xét | `learning-reports.sql` dòng 167–169 so `data`, `comments`, `final_attempt_id`, `status`, `version` | Có assert |
| `teacher_name` null khi GV chưa có tên, không bao giờ là email | `learning-report-data.sql` dòng 116 (null khi chưa có tên), 117 (không có `@` trong cả báo cáo), 119 (lấy tên từ hồ sơ) | Có assert |

So với lần review trước, hai lỗ hổng đã được đóng: message lỗi được assert và bản chốt được so với xem trước gồm cả nhận xét.

Lỗ hổng còn lại:
1. Race đồng thời khi chốt hoặc tạo nháp: vẫn chưa có test song song. Chỉ có test tuần tự.
2. Dòng 172 (xoá bản đã chốt) chưa assert message `report_not_draft` hoặc lỗi tương đương.
3. Danh sách rỗng (`learning_report_list` cho học viên chưa có báo cáo) vẫn chưa assert.
4. Một số assert dùng `now()`, có thể lệch gần nửa đêm giờ Sài Gòn.

**Status:** DONE_WITH_CONCERNS
**Summary:** Mã cuối: lint 0, build 0, verify:all 98/98 (exit 0), learning-reports 135/135, learning-report-data 32/32. Bốn quy tắc mới đều có assert. Còn lỗ hổng race, message ở dòng 172 và danh sách rỗng.
**Concerns/Blockers:** Chưa có test đồng thời cho chốt và tạo nháp. Dòng 172 chỉ kiểm SQLSTATE.

## Câu hỏi chưa giải quyết

- Có cần đưa test race vào `verify:all` không, hay để riêng vì cần hai kết nối song song?
- Tên báo cáo được yêu cầu là `tester-261230-dot-2-bao-cao-hoc-tap.md` (có chữ "dot"). Đã ghi đúng tên đó, không đổi.
