# Phase 3: Thời gian học tập trong báo cáo

## Context Links

- [plan.md](plan.md), [phase 2](phase-02-diem-danh-va-popup.md), [plan báo cáo](../261230-1217-bao-cao-hoc-tap/plan.md)
- `supabase/migrations/20270115100000_learning_report_data.sql`, `src/features/teacher/reports/`

## Overview

Ưu tiên P2, code xong, đã review (chưa deploy). Báo cáo có thêm mục cho biết em đi học đủ không, nghỉ buổi nào, vì sao. Chỉ bắt đầu khi PR #23 đã merge.

## Key Insights

- Báo cáo đã chốt giữ JSON mãi mãi, nên khoá mới phải được phép vắng mặt.
- Mục Nhận xét đang mang số 4. Báo cáo cũ không có mục mới thì phải giữ số 4.

## Requirements

- Trong kỳ và trong lớp của báo cáo: số buổi đã điểm danh em này, có mặt, nghỉ, danh sách buổi nghỉ kèm lý do và ghi chú.
- Buổi đã huỷ không tính. Buổi chưa điểm danh ghi riêng, không tính là nghỉ. Em vào lớp giữa chừng chỉ tính từ buổi có hàng của em,
  kể cả buổi chưa điểm danh; em chưa có hàng nào trong lớp thì ghi mọi buổi chưa điểm danh của kỳ.
- Lớp không có buổi nào trong kỳ thì ẩn cả mục.

## Architecture

Migration `20270118090000_learning_report_attendance.sql`: `create or replace` hàm `learning_report_data`, chỉ thêm khoá:

```
attendance: null | {
  marked, present, absent, unmarked,
  absences: [{ starts_at, reason, note }]      -- sắp theo ngày; reason là mã, web dịch ra chữ
}
```

`unmarked` dùng đúng quy tắc "Chưa điểm danh" của đợt 2. Kỳ là `[đầu ngày from, đầu ngày to + 1)` giờ Việt Nam. Giữ nguyên `schema: 1`.

**Bản in:** mục "4. Thời gian học tập", Nhận xét thành mục 5; không có `attendance` thì Nhận xét vẫn là mục 4.

```
4. Thời gian học tập
Có mặt 34/36 buổi đã điểm danh        Nghỉ 2 buổi
Ngày                     Lý do
Thứ Năm 14/01, 19:00     Ốm
Thứ Ba 02/02, 19:00      Khác: về quê
1 buổi chưa được điểm danh nên chưa tính ở trên.
```

Không nghỉ buổi nào thì một câu "Đi học đủ 36/36 buổi đã điểm danh", không có bảng.

## Related Code Files

- Tạo: migration trên; `src/features/teacher/reports/report-attendance-section.tsx`
- Sửa: `report-types.ts` (`attendance?`), `report-sheet.tsx`, `report-comments-page.tsx`, `supabase/tests/learning-report-data.sql`,
  `CLAUDE.md`, `docs/deployment.md`
- Dùng lại: `src/features/attendance/absence-reasons.ts`. Mã lạ hiện "Khác"; KHÔNG xoá nhãn của mã đã dùng.

## Implementation Steps

1. Thêm ca kiểm vào `learning-report-data.sql`, rồi migration (chép bản hàm mới nhất, chỉ thêm khoá).
2. Kiểu dữ liệu, mục mới, đánh số.
3. In thử bằng trình duyệt: có nghỉ, không nghỉ, 20 buổi nghỉ, bản đã chốt cũ.
4. Tài liệu, `verify:all`, review.

## Todo List

- [x] Test và migration
- [x] Mục trong bản in và trên màn hình
- [x] In thử bốn trường hợp
- [x] Tài liệu, `verify:all`, review

## Success Criteria

- Số trong báo cáo khớp dữ liệu điểm danh, gồm biên đầu và cuối kỳ, em chuyển lớp, buổi huỷ, buổi chưa điểm danh.
- Chốt rồi sửa điểm danh: bản đã chốt không đổi. Bản chốt trước đợt này in như cũ.
- Bảng dài không bị cắt ngang hàng, tiếng Việt đúng.

## Risk Assessment

| Rủi ro | Cách xử lý |
|---|---|
| Chép thiếu phần cũ của hàm khi thay | Test số liệu báo cáo hiện có phải qua, không sửa ca cũ |
| Phụ huynh đọc được lý do riêng tư | Ô nhập ở đợt 2 đã báo trước là sẽ in |

## Security Considerations

`learning_report_data` vẫn không cấp cho role client nào. Không thêm ghi chú học viên, nội dung đề hay từ vựng.

## Next Steps

Không có.
