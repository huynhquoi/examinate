-- Local dev fixtures only; never run against production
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
  -- Auth token columns must be empty strings, not NULL, or gotrue returns 500 on login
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

-- The seed runs after migrations, so the user_roles backfill never sees these users
insert into profiles (user_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'admin')
on conflict (user_id) do nothing;

insert into students (id, full_name, created_by, user_id) values
  ('00000000-0000-4000-8000-000000000091', 'Quản trị 1', '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001')
on conflict do nothing;

insert into classes (id, name, teacher_id) values
  ('00000000-0000-4000-8000-000000000095', 'TOEIC-01', '00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into students (id, full_name, student_code, class_id, created_by) values
  ('00000000-0000-4000-8000-000000000011', 'Nguyễn Văn A', 'HS001', '00000000-0000-4000-8000-000000000095',
   '00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into exams (id, title, created_by) values
  ('00000000-0000-4000-8000-000000000021', '[DEV] Đề mẫu 3 câu Part 5',
   '00000000-0000-4000-8000-000000000001')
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

insert into profiles (user_id, role) values
  ('00000000-0000-4000-8000-000000000002', 'admin')
on conflict (user_id) do nothing;

insert into students (id, full_name, created_by, user_id) values
  ('00000000-0000-4000-8000-000000000092', 'Quản trị 2', '00000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into classes (id, name, teacher_id) values
  ('00000000-0000-4000-8000-000000000096', 'TOEIC-TEST', '00000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;

insert into students (id, full_name, student_code, class_id, created_by) values
  ('00000000-0000-4000-8000-000000000012', 'Phạm Thị D', 'HS101', '00000000-0000-4000-8000-000000000096',
   '00000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;

insert into exams (id, title, created_by) values
  ('00000000-0000-4000-8000-000000000022', '[TEST] Đề mẫu 2 câu Part 5',
   '00000000-0000-4000-8000-000000000002')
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
