# Đợt 4 — Phân tích học tập

**Priority:** P2 · **Status:** code xong trên nhánh feat/phan-tich-hoc-tap, chưa commit, chưa PR, chưa merge, chưa deploy ·
Liên quan: [plan.md](plan.md), [đợt 1](phase-01-danh-sach-lop-tong-quan-hoc-vien.md)

## Yêu cầu

- Tab Thống kê đổi tên thành Phân tích học tập, có bộ chọn Tất cả lượt (mặc định)/Lần đầu/Gần nhất.
- Xu hướng điểm theo tuần/tháng (Tổng, Nghe, Đọc) kèm số em tham gia mỗi mốc.
- Ma trận học viên × Part, bấm ô xem chi tiết.
- Câu hỏi cần chữa bài: số em và số lượt; bấm vào xem đủ đáp án, giải thích, đoạn văn, audio, em nào sai.
- Bảng theo đề thay biểu đồ cột.

## Thiết kế

### Dữ liệu — migration `20270113090000_class_learning_analytics.sql`

| Hàm | Việc |
|---|---|
| `class_stat_answers(class, since, exam, mode)` | Nội bộ: câu trả lời của các lượt trong `class_stat_attempts`, lọc theo mode |
| `practice_stats_overview`, `practice_wrong_rate`, `practice_question_choices` | Thêm `p_mode default 'all'`; `practice_wrong_rate` thêm số em sai/số em trả lời |
| `class_score_trend(class, bucket, since)` | Mỗi mốc: trung bình Tổng/Nghe/Đọc, số em, số lượt |
| `class_part_matrix(class, since, mode)` | Mỗi em × Part: số câu đã trả lời, số đúng |
| `class_student_part(class, student, part, since, mode)` | Chi tiết ô: đúng, sai, bỏ trống, số lượt, nhãn các câu sai |
| `class_question_wrong_students(class, exam, question_no, since, mode)` | Em trả lời sai một câu, kèm lựa chọn sai (thêm sau thiết kế, cho danh sách em ở chi tiết câu) |

- **Lần đầu/Gần nhất tính theo từng em × từng câu**, trong khoảng thời gian đang chọn. Chọn theo lượt sẽ làm mất dữ liệu
  khi một em vừa làm full test vừa luyện Part của cùng đề. Số lượt nộp và xu hướng điểm không theo mode; giao diện ghi rõ.
- **Mẫu số là số câu đã trả lời**, như bảng Part hiện tại, ghi "chỉ tính câu đã trả lời". Trang chi tiết học viên tính cả
  câu bỏ trống nên số có thể khác; chú thích ở đầu ma trận.
- Bộ chọn chế độ chỉ hiện khi đã chọn một lớp; không chọn lớp thì luôn tính mọi lượt. Ngưỡng mặc định: 10 lượt ở Tất cả,
  3 em ở Lần đầu/Gần nhất (sau review: một em chỉ có một câu trả lời mỗi câu nên 10 em hầu như không bao giờ đủ với lớp nhỏ).
- Xu hướng chỉ tính full test. Mỗi em góp một điểm trung bình cho mỗi mốc, nên em làm nhiều không kéo lệch cả lớp.
  Mốc theo giờ Việt Nam; mốc không ai thi để trống, không vẽ 0.
- Thêm tham số thì drop chữ ký cũ rồi tạo lại có default, để web cũ gọi vẫn chạy và không có hai bản trùng tên.

### Edge Function mới — `class-question-detail`

Đây là **cổng thứ năm** được đọc đáp án, giải thích và transcript. Thứ tự kiểm:

1. `requireRole(['admin', 'teacher'])` trước khi đọc body.
2. `can_manage_class` gọi bằng JWT của người dùng; lớp phải có thật.
3. Câu đó phải có ít nhất một lượt Thi thử đã nộp của học viên trong lớp; admin thêm luật đề do mình tạo như thống kê.
4. Sai bất kỳ điều nào → cùng một lỗi 403, không lộ câu có tồn tại hay không.

Trả nhóm câu của câu đó, đáp án, giải thích, transcript, media đã ký, phân bố A/B/C/D và danh sách em trả lời sai. Chỉ ký media
của nhóm đó. Không kiểm `is_disabled`: đây là xem lại bài đã nộp. Không ghi nội dung đề hay tên em vào log.

### Giao diện

- Màu ma trận: Tốt từ 80, Khá 65–79, Cần củng cố 50–64, Cần hỗ trợ dưới 50, "—" khi chưa có. Luôn kèm số.
- Chi tiết ô và chi tiết câu mở bằng `sheet`; câu dùng lại phần hiển thị của trang xem lại, xếp MỘT cột trong sheet
  (prop `stacked`), vì sheet chỉ rộng nửa màn ở desktop và hai cột sẽ bóp đề Part 6/7.
- Trang `/admin/practice` dùng chung panel: giữ hành vi cũ khi không chọn lớp; xu hướng, ma trận và chi tiết câu chỉ hiện khi
  đã chọn một lớp.

## File

**Tạo:** migration trên; `supabase/functions/class-question-detail/index.ts`; `supabase/tests/class-learning-analytics.sql`;
`scripts/verify-class-question-detail.ts`; trong `src/features/teacher/stats/`: `class-score-trend.tsx`,
`part-matrix.tsx`, `part-cell-sheet.tsx`, `question-detail-sheet.tsx`, `attempt-mode-select.tsx`, `accuracy-level.ts`.

**Sửa:** `practice-stats-panel.tsx`, `wrong-rate-table.tsx`, `exam-stats-table.tsx`, hook thống kê, `class-detail.tsx`,
`verify-role-matrix.ts`, `schema-invariants.sql`, `package.json`, danh sách function trong `docs/deployment.md`, `CLAUDE.md` §4
và §8. **Xóa** nếu không còn ai dùng: biểu đồ cột lượt làm theo đề.

## Todo

- [x] Migration và test SQL: ba mode, full test chồng luyện Part, quyền chéo, tổng ma trận khớp bảng Part (`test:class-analytics` 67/67)
- [x] Function và test: giáo viên lớp khác, học viên, câu lớp chưa làm, đề đang ẩn (`verify:class-question-detail`; thêm HS chuyển lớp, body sai, chưa đăng nhập)
- [x] Xu hướng điểm, ma trận và chi tiết ô (trình duyệt; ma trận khớp bảng Part)
- [x] Câu hỏi cần chữa bài và chi tiết câu (có Part 2 nghe: transcript, audio và ảnh đã ký)
- [x] Kiểm `/admin/practice` không đổi; kiểm trên trình duyệt; `verify:all`; tài liệu: XONG (suite local 97/97, tài liệu deployment.md và CLAUDE.md §8). Review lần 1 8/10, mọi finding đã sửa; review lại 9/10, không còn lỗi chặn, hai góp ý nhỏ (đơn vị "học viên" ở chi tiết câu, câu cảnh báo deploy) đã sửa sau đó
- [ ] Commit, PR, merge, deploy theo mục Deploy của plan.md (chưa làm)

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Function mới làm lộ đề cho giáo viên không liên quan | Điều kiện 2 và 3 ở trên, mỗi điều kiện có test riêng |
| Tỷ lệ từ vài câu gây hiểu nhầm | Ô hiện số câu khi rê hoặc bấm; dưới 10 câu thì làm mờ |
| Truy vấn theo câu trả lời chậm khi lớp đông | Đo local (60 em, 360k đáp án, một đề): trung bình 129 ms, max 264 ms, chưa đo prod-like; giới hạn theo khoảng thời gian đang chọn |
