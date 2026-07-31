-- Dev fixtures — chạy tự động sau mỗi `npm run db:reset`.
--
-- CHỈ DÀNH CHO LOCAL. Mật khẩu và token dưới đây là hằng số cố định để dev/test
-- lặp lại được; chúng KHÔNG BAO GIỜ tồn tại trên project remote (seed.sql không
-- chạy trong `supabase db push`).
--
-- Mục đích: sau `db reset` là có ngay một attempt để mở thử, không phải bấm tay
-- qua trang GV (trang đó thuộc phase 08, chưa có).
--
-- CỐ Ý KHÔNG seed `score_conversion`: mỗi form đề TOEIC có bảng quy đổi riêng
-- (NEVER #9). Seed số bịa vào đây thì phiên sau sẽ có người test chấm điểm và
-- tưởng kết quả đúng. Nạp bằng:
--     npx tsx scripts/import-score-conversion.ts exam-source/score-conversion.csv

-- ── Tài khoản GV ────────────────────────────────────────────────────────────
-- Đăng ký tự do đã tắt (config.toml), nên tài khoản phải chèn trực tiếp.
-- Đăng nhập local: gv@examinate.local / examinate-dev
-- (còn một tài khoản test nữa ở cuối file: test@gmail.com / 123456)
--
-- CÁC CỘT TOKEN PHẢI LÀ CHUỖI RỖNG, KHÔNG ĐƯỢC NULL.
-- Postgres cho phép NULL ở những cột này, nhưng gotrue (Go) scan chúng vào
-- `string` không-nullable — gặp NULL là trả 500 "Database error querying schema"
-- ở MỌI lần đăng nhập. Đã kiểm: bỏ 8 cột dưới đây ra là login vỡ ngay.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token,
  email_change, email_change_token_current, email_change_token_new,
  email_change_confirm_status,
  phone_change, phone_change_token, reauthentication_token
) values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'gv@examinate.local',
  extensions.crypt('examinate-dev', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{}'::jsonb,
  '', '',
  '', '', '',
  0,
  '', '', ''
) on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, created_at, updated_at
) values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  'email',
  '{"sub":"00000000-0000-4000-8000-000000000001","email":"gv@examinate.local","email_verified":true}'::jsonb,
  now(), now()
) on conflict (provider_id, provider) do nothing;

-- ── Học sinh ────────────────────────────────────────────────────────────────
insert into students (id, full_name, student_code, class_label, created_by) values
  ('00000000-0000-4000-8000-000000000011', 'Nguyễn Văn A', 'HS001', 'TOEIC-01',
   '00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

-- ── Đề mẫu: 3 câu Part 5 ────────────────────────────────────────────────────
-- Đủ để thử luồng start-attempt → chọn đáp án → sync → submit.
-- KHÔNG phải đề thật: đề thật vào bằng importer ở phase 03.
insert into exams (id, title, created_by, is_published) values
  ('00000000-0000-4000-8000-000000000021', '[DEV] Đề mẫu 3 câu Part 5',
   '00000000-0000-4000-8000-000000000001', true)
on conflict (id) do nothing;

insert into question_groups (id, exam_id, part, order_index) values
  ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000021', 5, 0),
  ('00000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000021', 5, 1),
  ('00000000-0000-4000-8000-000000000033', '00000000-0000-4000-8000-000000000021', 5, 2)
on conflict (id) do nothing;

insert into questions
  (group_id, exam_id, part, question_no, question_text,
   option_a, option_b, option_c, option_d, correct_answer, explanation)
values
  ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000021', 5, 101,
   'The report ______ by the committee last Friday.',
   'reviewed', 'was reviewed', 'reviewing', 'has reviewed', 'B',
   'Bị động quá khứ: chủ ngữ "report" nhận hành động.'),
  ('00000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000021', 5, 102,
   'Please submit the form ______ Friday.',
   'until', 'by', 'since', 'during', 'B',
   '"by" chỉ hạn cuối; "until" chỉ khoảng thời gian liên tục.'),
  ('00000000-0000-4000-8000-000000000033', '00000000-0000-4000-8000-000000000021', 5, 103,
   'The manager was ______ pleased with the results.',
   'high', 'highly', 'height', 'heighten', 'B',
   'Trạng từ "highly" bổ nghĩa cho tính từ "pleased".')
on conflict (exam_id, question_no) do nothing;

-- ── Attempt với token CỐ ĐỊNH ───────────────────────────────────────────────
-- Mở thử: http://127.0.0.1:5173/t/00000000-0000-4000-8000-0000000000ff
insert into exam_attempts (id, exam_id, student_id, token, status, expires_at) values
  ('00000000-0000-4000-8000-000000000041',
   '00000000-0000-4000-8000-000000000021',
   '00000000-0000-4000-8000-000000000011',
   '00000000-0000-4000-8000-0000000000ff',
   'pending',
   now() + interval '30 days')
on conflict (id) do nothing;

-- ════════════════════════════════════════════════════════════════════════════
-- Tài khoản GV THỨ HAI — để bấm thử trang GV cho nhanh.
--     test@gmail.com / 123456
--
-- Có bộ dữ liệu RIÊNG (đề + học sinh + attempt) chứ không dùng chung với
-- gv@examinate.local. Lý do: RLS lọc theo `created_by = auth.uid()` (§4), nên tài
-- khoản không có đề của mình thì đăng nhập vào chỉ thấy danh sách rỗng — trông như
-- app hỏng. Kèm luôn cái lợi phụ: đăng nhập chéo hai tài khoản là thấy ngay cách
-- ly giữa hai GV bằng mắt, không cần chạy test.
--
-- CHỈ LOCAL. `seed.sql` không chạy trong `supabase db push` — mật khẩu 6 số này
-- không bao giờ tồn tại trên remote. Nếu có ngày cần tài khoản thật trên remote
-- thì chèn tay với mật khẩu thật, KHÔNG copy khối này lên.
-- ════════════════════════════════════════════════════════════════════════════
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token,
  email_change, email_change_token_current, email_change_token_new,
  email_change_confirm_status,
  phone_change, phone_change_token, reauthentication_token
) values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'test@gmail.com',
  extensions.crypt('123456', extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{}'::jsonb,
  '', '',
  '', '', '',
  0,
  '', '', ''
) on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, created_at, updated_at
) values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000002',
  'email',
  '{"sub":"00000000-0000-4000-8000-000000000002","email":"test@gmail.com","email_verified":true}'::jsonb,
  now(), now()
) on conflict (provider_id, provider) do nothing;

insert into students (id, full_name, student_code, class_label, created_by) values
  ('00000000-0000-4000-8000-000000000012', 'Phạm Thị D', 'HS101', 'TOEIC-TEST',
   '00000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;

insert into exams (id, title, created_by, is_published) values
  ('00000000-0000-4000-8000-000000000022', '[TEST] Đề mẫu 2 câu Part 5',
   '00000000-0000-4000-8000-000000000002', true)
on conflict (id) do nothing;

insert into question_groups (id, exam_id, part, order_index) values
  ('00000000-0000-4000-8000-000000000034', '00000000-0000-4000-8000-000000000022', 5, 0),
  ('00000000-0000-4000-8000-000000000035', '00000000-0000-4000-8000-000000000022', 5, 1)
on conflict (id) do nothing;

insert into questions
  (group_id, exam_id, part, question_no, question_text,
   option_a, option_b, option_c, option_d, correct_answer, explanation)
values
  ('00000000-0000-4000-8000-000000000034', '00000000-0000-4000-8000-000000000022', 5, 101,
   'All employees ______ attend the safety briefing.',
   'must', 'musts', 'musting', 'to must', 'A',
   'Động từ khiếm khuyết đứng trước động từ nguyên mẫu, không chia.'),
  ('00000000-0000-4000-8000-000000000035', '00000000-0000-4000-8000-000000000022', 5, 102,
   'The shipment arrived ______ than expected.',
   'early', 'earlier', 'earliest', 'earliness', 'B',
   'So sánh hơn vì có "than".')
on conflict (exam_id, question_no) do nothing;

-- Mở thử: http://127.0.0.1:5173/t/00000000-0000-4000-8000-0000000000fe
insert into exam_attempts (id, exam_id, student_id, token, status, expires_at) values
  ('00000000-0000-4000-8000-000000000042',
   '00000000-0000-4000-8000-000000000022',
   '00000000-0000-4000-8000-000000000012',
   '00000000-0000-4000-8000-0000000000fe',
   'pending',
   now() + interval '30 days')
on conflict (id) do nothing;
