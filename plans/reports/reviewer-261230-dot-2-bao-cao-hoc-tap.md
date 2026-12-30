# Review đợt 2: báo cáo học tập (nhánh feat/bao-cao-hoc-tap, chưa commit)

**Điểm: 8/10. Critical: 0. Important: 3. Minor: 6.** Không sửa code dự án, không stash, không commit.

Đã chạy: `tsc -b --noEmit` đạt; eslint `features/teacher/reports` + `student-report.tsx` sạch; đọc ACL, RLS trong DB local; hai phép thử ngắn (SQL `begin … rollback`, query-core với file tạm ngoài repo); xem 3 ảnh bản in. KHÔNG chạy `verify:*`/`test:*` (bộ kiểm đang được agent khác chạy).

## Important

### I1. "Tải bản mới nhất" thất bại vẫn đè mất chữ đang gõ
`src/routes/teacher/student-report.tsx:53`, `src/features/teacher/reports/report-editor.tsx:29-37`
- `query.refetch()` không throw; khi lỗi vẫn trả `data` cũ (đã chứng minh với `@tanstack/query-core` của repo: `isError=true`, `data` còn nguyên). Vì vậy `fresh === undefined` không bao giờ bắt được lỗi.
- Kịch bản: lưu lỗi (mất mạng, hoặc nháp đã bị người khác xoá) → bấm Tải bản mới nhất → đồng ý bỏ chữ → tải lại hỏng → form quay về bản CŨ, chữ đã gõ mất, thông báo lỗi bị reset.
- Sửa: `reload={async () => { const r = await query.refetch(); return r.isError ? undefined : r.data }}`.

### I2. `verify:all:remote` thiếu hai bộ test mới, tài liệu nói có
`package.json:85`, `docs/deployment.md:865`
- Đã chứng minh: `test:learning-reports:remote` và `test:learning-report-data:remote` chỉ được khai báo, không nằm trong `verify:all:remote`. Triển khai theo runbook sẽ tưởng đã kiểm quyền báo cáo trên prod.
- Sửa: thêm hai script vào chuỗi `verify:all:remote`.

### I3. Em đã rời lớp, nháp của lớp cũ vẫn sửa và CHỐT được
`supabase/migrations/20270115090000_learning_reports.sql:181-207` (`lock_draft`), `reports-tab.tsx:36`
- Đã chứng minh (rollback): giáo viên A tạo nháp → em chuyển sang lớp của B → B lưu nhận xét và chốt được; bản chốt mang tên lớp A và tên giáo viên A, nội dung do B viết, bài giao của lớp A.
- `lock_draft` chỉ kiểm `r.class_id is null`; danh sách vẫn hiện "Viết tiếp", không báo đây là nháp lớp cũ. Không test nào phủ.
- Plan không nói rõ trường hợp này (chỉ nói quyền XEM đi theo lớp mới, và "Tạo bản mới" chỉ cho lớp hiện tại). Người gọi xác nhận ý định; nếu không chủ ý: trong `lock_draft`, sau khi khoá hàng `students`, từ chối khi `students.class_id is distinct from r.class_id` (nháp chỉ còn xem/xoá), UI ghi rõ, thêm test.

## Minor

1. `20270115100000_learning_report_data.sql:76-78`: tên giáo viên rơi về email đăng nhập khi không có hàng `students`; email sẽ in trên giấy gửi học viên và đóng băng trong snapshot. Fallback đã chứng minh (rollback). Khả năng thấp: mọi đường tạo GV/admin trong tài liệu đều tạo hàng `students`. Sửa: bỏ nhánh `auth.users`, để UI hiện "Chưa có dữ liệu".
2. `report-print.css:156`: `@page` không scope được; sau khi mở một báo cáo, CSS của chunk lazy còn lại nên lề A4 14mm áp cho mọi lần in khác trong phiên. Suy luận, ảnh hưởng nhỏ.
3. `report-print.css:208-209`: watermark `position: fixed` lặp mỗi trang ở Chrome; Safari có thể chỉ in ở trang đầu. Chưa thử. Plan yêu cầu "Bản nháp" mọi trang.
4. `use-reports.ts:99`: chốt thành công nhưng tải lại hỏng thì màn vẫn là nháp, bấm lần nữa báo `report_not_draft`. Suy luận; không mất dữ liệu.
5. `..._data.sql:24` và `:85`: `full_count` đếm cả lượt full có `total_score` NULL, còn biểu đồ, trung bình thì không; DB cho phép trạng thái này. Suy luận, gần như không xảy ra.
6. Thiếu test: nháp lớp cũ (I3), bài giao `vocab_book` trong số liệu báo cáo, chốt đồng thời thật, mép ngày của nguồn ôn từ/nghe chép.

## Đã kiểm, đạt
- Quyền: 6 RPC chỉ grant `authenticated`, đều qua `learning_report_gate`; 5 hàm nội bộ chỉ owner; bảng bật RLS, không role client hay `service_role` nào có quyền. (đọc DB)
- Bất biến: không RPC nào sửa/xoá bản final; bản final đọc từ snapshot. Xoá học viên thì cascade xoá cả bản đã chốt (theo plan; câu "không xoá được" trong tài liệu chỉ đúng qua RPC).
- Khoá và version: khoá `students` trước, rồi `FOR UPDATE` báo cáo; version = max+1 dưới khoá đó; có unique index chặn trùng.
- Kết quả bài giao dùng chính `assignment_outcome()`; việc xong sau kỳ tính là chưa xong.
- Ngày theo Asia/Saigon (cùng offset Ho_Chi_Minh), mép nửa mở.
- Đề ẩn: lượt đã nộp vẫn tính; bài giao đề ẩn chỉ giữ khi đã xong.
- Code báo cáo chỉ được import từ route staff; thay đổi app shell chỉ thêm class `print:`.

## Tiêu chí nghiệm thu
| AC | Kết quả | Cách kiểm / còn thiếu |
|----|---------|----------------------|
| 1 snapshot bất biến | Đạt theo đọc code | `get` chỉ đọc snapshot; có test SQL, tôi không chạy |
| 2 snapshot = xem trước | Đạt theo đọc code | cùng một hàm; test tôi không chạy |
| 3 chốt đồng thời | Suy luận đạt | khoá hàng + kiểm status; chỉ có test tuần tự, chưa thử hai phiên |
| 4 mép ngày | Đạt theo đọc code | test phủ lượt nộp; chưa phủ mọi nguồn ngày học |
| 5 không NaN/null | Đạt | đọc UI; ảnh em chưa có bài hiện "Chưa có dữ liệu" |
| 6 PDF Chrome | Đạt một phần | ảnh 8 trang: 30 bài giao, 20 full test, ô dài tới "HẾT Ô", đủ dấu, nền trắng, không cắt ngang hàng, nháp có watermark. Chế độ tối không xác minh được từ ảnh; **Safari chưa thử** |
| 7 chặn quyền, chuyển lớp | Đạt, kèm I3 | ACL + đọc code; phép thử chuyển lớp xác nhận quyền đi theo lớp mới |
| 8 verify:student-bundle | Chưa xác minh cho đợt 2 | import chỉ từ route staff; `temper-results.json` không có hai bộ test báo cáo nên có vẻ là lượt chạy của đợt 1 |

## Câu hỏi còn lại
- I3 có chủ ý không?

## Review lại

**Điểm: 9/10. Critical: 0. Important mới: 0. Minor mới: 3. Kết luận: SEALED**, với điều kiện hai bộ test báo cáo và `verify:role-matrix` xanh trên bản file mới nhất (đang do agent khác chạy; tôi không chạy DB hay test). `tsc -b --noEmit` và eslint phần báo cáo đạt.

### Các phát hiện cũ

| Mục | Kết quả | Ghi chú |
|---|---|---|
| I1 tải lại hỏng đè chữ | Đã xử lý | `student-report.tsx:54-58` trả `undefined` khi `result.isError`, form giữ nguyên chữ |
| I2 `verify:all:remote` thiếu test | Đã xử lý | cả hai `test:*:remote` đã nằm trong chuỗi |
| I3 nháp lớp cũ chốt được | Đã xử lý | `lock_draft` khoá `students` trước, so `class_id` nên tuần tự hoá được với chuyển lớp; bị gỡ khỏi lớp (NULL) cũng chặn. Test SQL phủ lưu, chốt, xoá. UI chỉ đọc |
| M1 tên giáo viên rơi về email | Đã xử lý | chỉ lấy `students.full_name`, có test. Còn lại: hàng được migration `20261226090000` backfill có thể mang phần trước `@` của email làm tên; kiểm tên giáo viên cũ trên prod |
| M2 `@page` không scope | Giữ nguyên, đồng ý | app không có luồng in nào khác |
| M3 watermark Safari | Giữ nguyên, chưa chứng minh | tiêu chí "thử Safari" của plan vẫn chưa đạt; runbook đã thêm bước smoke. Nếu Safari chỉ in watermark trang đầu thì phải sửa |
| M4 chốt xong tải lại hỏng | Đã xử lý | có thông báo riêng và nút Tải bản mới nhất |
| M5 full test điểm NULL | Giữ nguyên, đồng ý | gần như không xảy ra |
| M6 thiếu test | Một phần | đã có test nháp lớp cũ; chưa có chốt đồng thời hai phiên (suy luận đạt nhờ khoá hàng) |

### Hai lựa chọn thiết kế

- Nháp lớp cũ chỉ xem/xoá: ổn. Chỉ mục một nháp theo (em, lớp) nên nháp cũ không chặn nháp lớp mới; em quay lại lớp cũ thì viết tiếp được. Quyền xem vẫn đi theo `can_view_student()`.
- `P0001` thay `40001`: ổn. Client phân biệt theo message, test đã kiểm cả message. Plan `phase-02…md:81` còn ghi `40001`, nên sửa cho khớp.

### Phát hiện mới (minor, không chặn)

1. `src/routes/teacher/student-report.tsx:53` + `report-editor.tsx:54-71`: `oldClass` dựa vào cache `student_profile_header`. Nếu em chuyển lớp khi form đang có chữ chưa lưu rồi profile tải lại (focus cửa sổ), Lưu, In, Chốt đều khoá, còn dòng trạng thái vẫn bảo "Lưu nháp để… in hoặc chốt". Chữ vẫn chép được (textarea `readOnly`). Sửa: khi `oldClass` thì ẩn câu đó, nhắc chép chữ.
2. `use-reports.ts:18`: server trả `report_class_changed` nhưng profile không được tải lại, form vẫn sửa được cho tới lần focus sau; thông báo không nhắc chép chữ như `report_changed`, bấm Tải bản mới nhất và đồng ý là mất chữ. Sửa: thêm câu "chép lại phần cần giữ" và invalidate query profile.
3. Báo cáo tester (`tester-261230-dot-2…`, 13:39) cũ hơn lần sửa cuối của migration số liệu và hai file test (13:41-13:42): số 130/29 PASS chưa chắc ứng với code hiện tại. Cần lượt chạy đang diễn ra xác nhận trước khi commit.

### Câu hỏi còn lại

Không.

## Kết luận cuối đợt 2

Điểm 8/10, 0 lỗi nghiêm trọng, quyết định **BLOCKED** (chờ một thao tác tay, không phải chờ sửa code). Chi tiết: `plans/261230-1217-bao-cao-hoc-tap/evidence/inspection-verdict.json`.

- AC1-AC5, AC7, AC8 đạt. Tự chạy lại: hai bộ test SQL (135, 32), role-matrix, student-bundle, lint, tsc, script đồng thời 10/10.
- AC6 chưa đủ: thử WebKit qua WKWebView bắt được hai lỗi thật và đã sửa, nhưng không phải ứng dụng Safari. Cần in một lần từ Safari, xem: dấu nháp ở mọi trang, không hàng bị cắt, không mất nội dung.
- CSS in mới: `html:has(.report-watermark)` nằm trong `@media print`, chỉ khớp báo cáo nháp; không thấy tác dụng phụ trên màn hình hay trang khác. Firefox chưa thử.
- Còn nhỏ, không chặn: WebKit không lặp đầu bảng ở trang sau (do `thead` thành `display: block`), trái ghi chú style in của kế hoạch; em trống có một hàng giãn dòng hơn sau ngắt trang; sau `report_class_changed` hồ sơ chưa được tải lại nên form còn sửa được; phase-02 còn ghi `40001`.

## Sau khi chủ dự án bỏ yêu cầu thử Safari

9/10, 0 lỗi nghiêm trọng, SEALED. Phần thử ứng dụng Safari của AC6 là ĐƯỢC BỎ (2026-12-30), không phải đã kiểm.

- Cách ghi ở `study-context.json`, plan và phase: trung thực, đều nói app Safari chưa thử.
- `use-reports.ts`: `refreshProfile()` chỉ tải lại hồ sơ, không đụng query báo cáo; chữ đang gõ còn nguyên, ô khoá ngay. Chạy lại phần `rest` của kịch bản trình duyệt: 7/7.
- Giáo viên mất quyền xem em đó (em sang lớp người khác): tải lại hồ sơ bị từ chối, dữ liệu cũ giữ nguyên nên ô không khoá; server vẫn chặn lưu, chữ còn, có báo lỗi. Đọc code, chưa chạy thử. Không chặn.
- Còn nhỏ: WebKit không lặp đầu bảng. Sau deploy nên in thử một lần từ Safari (đã có trong `docs/deployment.md`).
