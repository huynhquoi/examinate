-- Schema khởi tạo — TOEIC test platform
-- Tham chiếu: CLAUDE.md §3 (hằng số TOEIC), §4 (schema)
--
-- Nguyên tắc: những sai sót phá hỏng cả đề phải là ĐIỀU KHÔNG THỂ ở tầng DB,
-- không phải điều validator hy vọng bắt được. Sai 1 số câu hoặc gán sai part là
-- hỏng đề, và loại lỗi đó im lặng — không crash, chỉ chấm sai.

-- ════════════════════════════════════════════════════════════════════════════
-- exams
-- ════════════════════════════════════════════════════════════════════════════
create table exams (
  id                 uuid primary key default gen_random_uuid(),
  title              text        not null,
  created_by         uuid        not null references auth.users (id) on delete restrict,
  is_published       boolean     not null default false,
  -- Hằng số §3. Để DEFAULT chứ không cho importer tự đặt.
  duration_listening integer     not null default 2700 check (duration_listening > 0),
  duration_reading   integer     not null default 4500 check (duration_reading > 0),
  created_at         timestamptz not null default now()
);

comment on table exams is 'Một đề thi TOEIC full test 200 câu.';

-- ════════════════════════════════════════════════════════════════════════════
-- question_groups — MỌI part đều đi qua bảng này, kể cả group 1 câu.
-- Lý do: code render không phải if-else theo từng part. Part 5 chỉ là group 1 câu.
-- ════════════════════════════════════════════════════════════════════════════
create table question_groups (
  id            uuid     primary key default gen_random_uuid(),
  exam_id       uuid     not null references exams (id) on delete cascade,
  part          smallint not null check (part between 1 and 7),
  order_index   integer  not null check (order_index >= 0),

  audio_url     text,
  image_url     text,
  -- Cần cho resume audio ở phase 07: không có duration từng part thì không tính
  -- được "reload xong đang ở part nào". Ghi lúc import, không phải lúc thi.
  audio_duration_seconds integer check (audio_duration_seconds > 0),

  passages      jsonb    not null default '[]'::jsonb,
  -- Chỉ lộ khi GV mở review (CLAUDE.md §8).
  transcript    text,

  unique (exam_id, part, order_index),

  -- Cho phép questions tham chiếu composite → xem bảng questions.
  unique (id, exam_id, part),

  constraint passages_is_array check (jsonb_typeof(passages) = 'array')
);

create index question_groups_exam_part_idx on question_groups (exam_id, part, order_index);

-- ════════════════════════════════════════════════════════════════════════════
-- questions
--
-- `exam_id` và `part` được ĐỰNG LẶP có chủ đích, ràng buộc bằng composite FK về
-- question_groups. Không phải để query nhanh — mà để hai bất biến sau thành
-- điều không thể vi phạm:
--
--   1. UNIQUE (exam_id, question_no) → không thể trùng số câu trong một đề.
--      Không có exam_id ở đây thì ràng buộc này bất khả thi.
--   2. question_no phải khớp part theo bảng §3. Bảng đó BẤT BIẾN nên viết
--      thành CHECK được, không cần trigger.
--
-- Composite FK bảo đảm exam_id/part ở đây luôn khớp group cha — không thể lệch.
-- ════════════════════════════════════════════════════════════════════════════
create table questions (
  id             uuid     primary key default gen_random_uuid(),
  group_id       uuid     not null,
  exam_id        uuid     not null,
  part           smallint not null,

  question_no    smallint not null check (question_no between 1 and 200),
  -- NULL hợp lệ: Part 1 chỉ có ảnh, Part 2 chỉ có dòng "Mark your answer..."
  question_text  text,

  option_a       text,
  option_b       text,
  option_c       text,
  -- NULL với Part 2 (chỉ 3 options) — cưỡng chế bằng CHECK bên dưới.
  option_d       text,

  -- KHÔNG BAO GIỜ gửi 2 cột này về client khi đang thi (NEVER #1).
  correct_answer char(1)  not null check (correct_answer in ('A', 'B', 'C', 'D')),
  explanation    text,

  foreign key (group_id, exam_id, part)
    references question_groups (id, exam_id, part) on delete cascade,

  -- Bất biến 1: số câu không trùng trong cùng một đề.
  unique (exam_id, question_no),

  -- Bất biến 2: số câu phải nằm đúng dải của part (CLAUDE.md §3).
  constraint question_no_matches_part check (
    (part = 1 and question_no between   1 and   6) or
    (part = 2 and question_no between   7 and  31) or
    (part = 3 and question_no between  32 and  70) or
    (part = 4 and question_no between  71 and 100) or
    (part = 5 and question_no between 101 and 130) or
    (part = 6 and question_no between 131 and 146) or
    (part = 7 and question_no between 147 and 200)
  ),

  -- Bất biến 3: Part 2 chỉ có 3 options (§3).
  constraint part2_has_three_options check (
    part <> 2 or (option_d is null and correct_answer in ('A', 'B', 'C'))
  )
);

create index questions_group_idx on questions (group_id);

-- ════════════════════════════════════════════════════════════════════════════
-- students — GV tạo tay. Học sinh KHÔNG có tài khoản Auth.
-- Định danh = hàng ở đây + token trong exam_attempts.
-- ════════════════════════════════════════════════════════════════════════════
create table students (
  id           uuid        primary key default gen_random_uuid(),
  full_name    text        not null check (length(trim(full_name)) > 0),
  student_code text,
  class_label  text,
  created_by   uuid        not null references auth.users (id) on delete restrict,
  created_at   timestamptz not null default now()
);

create index students_created_by_idx on students (created_by);

-- ════════════════════════════════════════════════════════════════════════════
-- exam_attempts
-- ════════════════════════════════════════════════════════════════════════════
create table exam_attempts (
  id         uuid primary key default gen_random_uuid(),
  -- restrict, không cascade: xoá đề mà mất điểm học sinh là không chấp nhận được.
  exam_id    uuid not null references exams (id)    on delete restrict,
  student_id uuid not null references students (id) on delete restrict,

  token      uuid not null unique default gen_random_uuid(),
  status     text not null default 'pending'
             check (status in ('pending', 'in_progress', 'submitted', 'expired')),
  expires_at timestamptz not null,

  -- Deadline mỗi section tính từ đây. Đóng dấu MỘT LẦN, không ghi đè.
  listening_started_at timestamptz,
  reading_started_at   timestamptz,
  submitted_at         timestamptz,

  -- Bù mạng chập chờn. Cap cứng 180s ở tầng DB, không chỉ ở app (NEVER #3).
  stall_credit_seconds integer not null default 0
                       check (stall_credit_seconds between 0 and 180),

  -- GV mở đáp án. Per-attempt, KHÔNG per-exam: cờ trên exams là bẫy — dùng lại
  -- đề cho lớp sau mà quên tắt là lộ đáp án ngay từ câu đầu.
  review_unlocked_at timestamptz,

  raw_listening    smallint check (raw_listening    between 0 and 100),
  raw_reading      smallint check (raw_reading      between 0 and 100),
  scaled_listening smallint check (scaled_listening between 5 and 495),
  scaled_reading   smallint check (scaled_reading   between 5 and 495),
  total_score      smallint check (total_score      between 10 and 990),

  created_at timestamptz not null default now()
);

-- Cron auto-grade quét theo status + mốc thời gian.
create index exam_attempts_status_reading_idx
  on exam_attempts (status, reading_started_at)
  where status = 'in_progress';

create index exam_attempts_exam_idx    on exam_attempts (exam_id);
create index exam_attempts_student_idx on exam_attempts (student_id);

-- ════════════════════════════════════════════════════════════════════════════
-- attempt_answers
-- ════════════════════════════════════════════════════════════════════════════
create table attempt_answers (
  attempt_id  uuid    not null references exam_attempts (id) on delete cascade,
  question_id uuid    not null references questions (id)     on delete cascade,
  selected    char(1) not null check (selected in ('A', 'B', 'C', 'D')),

  -- Client TỰ KHAI. Chỉ để hiển thị, KHÔNG dùng để chấm (NEVER #4).
  answered_at      timestamptz,
  -- Server tự đóng dấu. ĐÂY là mốc dùng để chấm và clamp.
  server_synced_at timestamptz not null default now(),

  -- Ghi lúc chấm. NULL = không tính (sync sau deadline, hoặc chưa chấm).
  is_correct boolean,

  primary key (attempt_id, question_id)
);

comment on column attempt_answers.answered_at is
  'Client tự khai — CHỈ để hiển thị. Chấm điểm dùng server_synced_at (NEVER #4).';

-- ════════════════════════════════════════════════════════════════════════════
-- score_conversion — bảng quy đổi raw → scaled.
-- NEVER #9: TOEIC phi tuyến. KHÔNG tính bằng số_câu_đúng × 5.
-- Bảng này CỐ Ý để rỗng cho tới khi có dữ liệu thật từ sách nguồn.
-- ════════════════════════════════════════════════════════════════════════════
create table score_conversion (
  section     text     not null check (section in ('listening', 'reading')),
  raw_correct smallint not null check (raw_correct between 0 and 100),
  scaled      smallint not null check (scaled between 5 and 495),
  primary key (section, raw_correct)
);

comment on table score_conversion is
  'Quy đổi raw→scaled. Mỗi form đề TOEIC có bảng riêng, không suy ra bằng công thức. '
  'Nạp bằng scripts/import-score-conversion.ts từ CSV do GV cung cấp.';
