-- Chuẩn hoá audio: 4 file THEO PART, không phải theo group.
--
-- VẤN ĐỀ ĐANG SỬA:
--   CLAUDE.md §6 cắt audio thành 4 file theo part (Part 1/2/3/4) và phát liền
--   mạch. Nhưng §4 đặt `audio_url` trên `question_groups` — sai độ mịn:
--     · 6 group Part 1 đều trỏ cùng part1.mp3 → lặp 6 lần
--     · 13 group Part 3 lặp 13 lần
--     · tổng 54 group Listening lặp cho 4 file
--   Lặp thì mở đường cho KHÔNG NHẤT QUÁN: hai group cùng part mang audio_url
--   hoặc duration khác nhau, và không ràng buộc nào chặn được.
--
--   Phase 07 cần đúng 4 duration để tính "reload xong đang ở part nào". Đọc bằng
--   cách DISTINCT trên 54 group là dựa vào một bất biến không được cưỡng chế.
--
-- CÁCH SỬA: bảng riêng, PK (exam_id, part) → mỗi part đúng một hàng, không thể lặch.
--
-- `image_url` GIỮ NGUYÊN trên question_groups: nó thật sự theo từng group
-- (Part 1 mỗi câu một ảnh, Part 7 mỗi passage một ảnh).

create table exam_audio_parts (
  exam_id          uuid     not null references exams (id) on delete cascade,
  -- Chỉ Listening có audio (CLAUDE.md §3).
  part             smallint not null check (part between 1 and 4),
  audio_url        text     not null,
  -- Bắt buộc, không nullable: thiếu duration thì phase 07 không resume được.
  duration_seconds integer  not null check (duration_seconds > 0),
  primary key (exam_id, part)
);

comment on table exam_audio_parts is
  'Audio Listening, 4 hàng mỗi đề (Part 1-4). Trích duration bằng ffprobe lúc import — '
  'phase 07 cần nó để tính offset khi resume.';

alter table exam_audio_parts enable row level security;

-- Không policy: chỉ Edge Function (service_role) đọc, để sinh signed URL.
--
-- PHẢI revoke CẢ service_role. Supabase cấp sẵn TRUNCATE cho cả ba role trên
-- bảng mới, và `grant select,insert,update,delete` KHÔNG thu hồi nó. Đây là lần
-- thứ hai lỗi này xảy ra trong dự án — drift-check trong test:schema bắt được cả
-- hai lần. Bảng mới nào cũng phải theo đúng khuôn này.
revoke all on exam_audio_parts from anon, authenticated, service_role;
grant select, insert, update, delete on exam_audio_parts to service_role;

-- Bỏ 2 cột đã sai độ mịn khỏi question_groups.
alter table question_groups drop column audio_url;
alter table question_groups drop column audio_duration_seconds;
