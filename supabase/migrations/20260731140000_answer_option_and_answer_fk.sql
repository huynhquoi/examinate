-- Hai ràng buộc dữ liệu — findings M7, M8 của bản review 01–05.

-- ════════════════════════════════════════════════════════════════════════════
-- M7 — `correct_answer` phải trỏ tới một option CÓ NỘI DUNG
--
-- Trước: Part 5 với `option_d` NULL mà `correct_answer = 'D'` vẫn insert được.
-- Học sinh thấy 3 lựa chọn, đáp án đúng là lựa chọn thứ tư không tồn tại → câu đó
-- KHÔNG AI làm đúng được, và validator đếm/format đều thấy hợp lệ.
--
-- Miễn cho Part 1 và 2 có chủ đích: hai part đó "hầu như không có text trên giấy"
-- (CLAUDE.md §3) — nội dung nằm trong audio, nên importer cố ý không bắt buộc
-- option text. Part 1 vẫn có 4 đáp án dù cả 4 ô đều rỗng.
-- ════════════════════════════════════════════════════════════════════════════
alter table questions add constraint questions_answer_points_to_real_option check (
  part < 3
  or (correct_answer = 'A' and option_a is not null)
  or (correct_answer = 'B' and option_b is not null)
  or (correct_answer = 'C' and option_c is not null)
  or (correct_answer = 'D' and option_d is not null)
);

-- ════════════════════════════════════════════════════════════════════════════
-- M8 — `attempt_answers.question_id` đổi từ CASCADE sang RESTRICT
--
-- Trước: xoá hoặc sửa-bằng-cách-xoá MỘT câu hỏi là xoá luôn đáp án của những
-- attempt ĐÃ CHẤM. Dự án cố ý dùng `restrict` ở tầng exam (`exam_attempts.exam_id`)
-- vì "xoá đề mà mất điểm học sinh là không chấp nhận được" — nhưng tầng question
-- lại để cascade, tức là cùng thiệt hại đó đi qua một cửa khác.
--
-- KHÔNG làm bí đường dọn dẹp: `attempt_id` vẫn CASCADE, nên thứ tự xoá là
-- attempt trước (đáp án đi theo), rồi tới đề. Đó cũng là thứ tự `cleanupAttempt` →
-- `cleanupExam` trong fixture đang làm.
-- ════════════════════════════════════════════════════════════════════════════
alter table attempt_answers drop constraint attempt_answers_question_id_fkey;

alter table attempt_answers
  add constraint attempt_answers_question_id_fkey
  foreign key (question_id) references questions (id) on delete restrict;
