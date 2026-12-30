# Tester report: đợt 4, phân tích học tập lớp

Ngày: 2026-12-30. Nhánh: feat/phan-tich-hoc-tap (chưa commit). Plan: plans/261229-2146-quan-ly-lop-hoc-va-thong-bao/phase-04-phan-tich-hoc-tap.md

## 1. Kết quả suite

- Lệnh: `node scratchpad/run.cjs scratchpad/suite4.json`
- Kết quả: 97/97 lệnh exit 0. Không lỗi, không retry.
- Thời gian suite: khoảng 147 s (tính từ timestamp runner).
- Các mục chính:
  - test:class-analytics: 59/59 PASS
  - verify:class-question-detail: PASS
  - test:class-stats: 52/52 PASS
  - test:class-results: 75/75 PASS
  - verify:role-matrix: PASS (không timeout lần này)
  - npx tsc -b: sạch
  - lint: 0 error, 6 warning. Warning có sẵn ở file ngoài diff (breadcrumb-label-context.tsx, ui/badge.tsx, ui/button.tsx).
  - build: OK, chỉ có cảnh báo chunk > 500 kB
  - verify:student-bundle: PASS
- Flaky: không thấy lần này. Một lần timeout cũ của verify:vocab-books-fn và verify:role-matrix không tái hiện.

## 2. Performance (perf-analytics.sql, một transaction, kết thúc ROLLBACK)

Dữ liệu seed: 1 GV, 1 lớp, 1 đề (7 group, 200 câu), 60 học viên, 1800 lượt Thi thử đã nộp, 360 000 đáp án. Số đo là bản hợp lệ cuối cùng (hai lần chạy đầu sai số liệu, đã bỏ).

- 40 lần gọi, trung bình 129 ms, max 264 ms. Không hàm nào vượt 1.5 s, nên không cần EXPLAIN hay fix.
- Top chậm nhất (ms):

| Hàm | Mode | Thời gian |
|---|---|---|
| practice_wrong_rate | latest, all-time | 264 |
| practice_wrong_rate | first, all-time | 242 |
| practice_stats_overview | first, all-time | 240 |
| class_part_matrix | first, all-time | 237 |
| class_student_part | first, all-time | 236 |
| practice_question_choices | first, all-time | 235 |
| class_question_wrong_students | first, all-time | 232 |

- Mode all, all-time: khoảng 120–215 ms. Lọc 30 ngày: khoảng 75–95 ms.
- class_score_trend (week, month): khoảng 3 ms.
- Hạn chế: chạy trên Docker local, không phải prod. work_mem mặc định. Chỉ một đề.
- ROLLBACK đã kiểm: 0 dòng còn lại (classes, exams, attempts, answers, học viên và user perf đều 0).

## 3. Khoảng trống test (chỉ liệt kê, chưa viết)

> Cập nhật sau báo cáo: mục 1, 2, 3 và phần ký media của mục 4 đã có test. Còn lại chưa viết.

Ưu tiên cao:
1. Không có test từ chối GV không thuộc lớp cho practice_stats_overview(class) và practice_wrong_rate(class). Danh sách want_denied thiếu hai hàm này.
2. Nhánh is_staff_student (loại GV/admin khỏi class_stat_attempts, class_part_matrix, class_student_part) chưa được test. Fixture "GV A tự làm" có class_id null nên không chạm nhánh này.
3. practice_question_choices với câu Part 2 (q7): nhánh chose_d null chưa được test. Verify script chỉ kiểm 403 cho q7.
4. Edge function class-question-detail: chưa có test `since` hợp lệ cho kết quả hẹp hơn (200). Chưa khẳng định dương tính việc ký audio_path/image_path, chỉ kiểm không lộ key thô.

Ưu tiên vừa:
5. practice_wrong_rate: chưa kiểm clamp limit (>100) và mặc định p_min_answered=10.
6. Lớp đã kết thúc (ended_at set) trong class-question-detail: chưa test.
7. GV bị disable trong class-question-detail: chưa có trong verify script.
8. Trend theo tháng: ranh giới tháng theo múi giờ VN chưa được khẳng định (chỉ có ranh giới tuần).
9. UI thuần: accuracy-level.ts (ngưỡng 80/65/50, dim khi dưới 10 câu) không có unit test. use-class-analytics.ts và class-score-trend.tsx không có test trỏ tới trong scripts/ hay package.json.

## 4. Status / Summary / Concerns

**Status:** PASS có điều kiện. Suite 97/97 xanh, perf trong ngưỡng, không sửa file repo, không commit, không để lại dữ liệu.

**Summary:** Toàn bộ suite đợt 4 xanh. Hàm chậm nhất 264 ms ở quy mô 360k đáp án trên local. Khoảng trống chính nằm ở kiểm tra từ chối truy cập theo lớp cho hai RPC thống kê, nhánh is_staff_student và câu Part 2 trong practice_question_choices.

**Concerns:**
- Số perf đo trên local, chưa đại diện prod.
- Lint còn 6 warning có sẵn (ngoài diff). Không chặn.

## Câu hỏi chưa giải quyết

- Setup Part 2 q7 trong verify-class-question-detail có chủ đích không có đáp án không? Hiện 403 vẫn đúng nên chưa rõ.
- Có cần chạy perf trên dữ liệu prod-like (nhiều đề, work_mem prod) trước khi phát hành không?
