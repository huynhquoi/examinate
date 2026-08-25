-- Thống kê luyện tập cho GV, gộp THEO ĐỀ và THEO GV. Phase 01 của
-- plans/260820-2236-luyen-tap-dashboard-lich-su.
--
-- ─── VÌ SAO 4 HÀM MỚI, KHÔNG MỞ RỘNG `practice_weak_questions` ─────────────
--
-- `practice_weak_questions(p_student_id, p_exam_id default null)` gộp THEO HỌC SINH:
-- gate của nó là `students.created_by = auth.uid()`. Cách "DRY" thoạt trông đúng —
-- cho `p_student_id` nhận NULL để gộp mọi HS của một đề — đòi `drop + recreate` (đổi
-- chữ ký), và đổi gate từ `students.created_by` sang `exams.created_by` cho một tham
-- số NULL nghĩa là HAI LUẬT QUYỀN trong MỘT hàm — đúng loại chỗ mà lần sửa sau sẽ
-- nhìn sai (gate nào áp dụng khi nào?). Hướng gộp khác nhau (per-student vs
-- per-exam-all-students) nên không có lợi DRY thật để đánh đổi.
--
-- Hàm này đang được `src/routes/teacher/student-practice.tsx` gọi thật — sửa chữ ký/
-- gate của nó là vỡ trang đó. → 2 hàm MỚI gộp theo đề (`practice_exam_summary`,
-- `practice_exam_weak_questions`) + 2 hàm MỚI gộp toàn hệ thống theo GV
-- (`practice_dashboard_overview`, `practice_top_wrong_questions`). Không sửa, không
-- xoá `practice_weak_questions`.
--
-- ─── HAI LOẠI GATE KHÁC NHAU TRONG FILE NÀY ─────────────────────────────────
--
--   · 2 hàm theo-đề (`p_exam_id` tham số): gate là kiểm ownership rồi RAISE 42501
--     nếu không phải đề của GV gọi — giống hệt `exam_question_stats`.
--   · 2 hàm toàn-hệ-thống (không tham số đề): KHÔNG có gì để raise — gate là mệnh đề
--     `where e.created_by = (select auth.uid())` NẰM TRONG chính truy vấn. GV khác
--     nhận về 0 hàng, không phải lỗi. Thêm MỘT dòng chặn đầu hàm
--     `if auth.uid() is null then raise ...` làm lưới an toàn phụ: gate thật vẫn là
--     mệnh đề WHERE (một lần sửa JOIN sau này lỡ làm rơi mệnh đề đó sẽ không có gì
--     raise — hàm âm thầm trả dữ liệu GV khác), assert chỉ bắt ca `service_role`/JWT
--     rỗng gọi nhầm.
--
-- ─── `avg_raw_percent` PHẢI CÓ TRỌNG SỐ ─────────────────────────────────────
--
-- `total_score` chỉ có ở `scope='full'` (CHECK `practice_scaled_only_for_full`).
-- Trả HAI con số: `avg_total_score` (chỉ lượt full đã nộp, NULL nếu chưa có) và
-- `avg_raw_percent` (mọi lượt đã nộp, KHÔNG phân biệt scope) — cái sau phải là
-- `sum(raw_correct)/sum(raw_total)` CÓ TRỌNG SỐ theo tổng số câu, KHÔNG PHẢI
-- `avg()` của tỷ lệ từng lượt: 1 lượt full-test 40% trộn với 10 lượt Part 1 (6 câu,
-- dễ, 90%) mà lấy trung bình-của-tỷ-lệ cho hai loại lượt TRỌNG SỐ NGANG NHAU — ra
-- ~85%, một con số ảo không phản ánh năng lực thật.
--
-- ─── GỘP `top_wrong_questions` PHẢI CÓ `exam_id` ────────────────────────────
--
-- `question_no` cố định theo cấu trúc TOEIC (CLAUDE.md §3: Part 5 luôn 101-130 ở
-- MỌI đề). Gộp theo `(question_no, part)` xuyên nhiều đề sẽ trộn "câu 101 đề A" với
-- "câu 101 đề B" thành một con số vô nghĩa. Group by phải có `exam_id`.
--
-- ─── Mọi `raise` là ASCII thuần ─────────────────────────────────────────────
--
-- PostgREST không serialize được ký tự ngoài ASCII trong `raise exception`. Client
-- dịch sang tiếng Việt.
--
-- ─── HỆ QUẢ CHO `schema-invariants.sql` ─────────────────────────────────────
--
-- Allow-list `authenticated` EXECUTE phải thêm 4 tên hàm này, kèm 4 khối đối chứng
-- grant — xem `supabase/tests/schema-invariants.sql`.

-- ════════════════════════════════════════════════════════════════════════════
-- practice_exam_summary(p_exam_id) — 1 hàng thống kê tổng của MỘT đề, cho GV sở hữu
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_exam_summary(p_exam_id uuid)
returns table (
  total_attempts     integer,
  submitted_attempts integer,
  distinct_students  integer,
  full_attempts      integer,
  avg_total_score    numeric,
  avg_raw_percent    numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and e.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'exam not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select
    count(*)::integer as total_attempts,
    count(*) filter (where pa.submitted_at is not null)::integer as submitted_attempts,
    count(distinct pa.student_id)::integer as distinct_students,
    count(*) filter (where pa.scope = 'full' and pa.submitted_at is not null)::integer
      as full_attempts,
    avg(pa.total_score) filter (where pa.scope = 'full' and pa.submitted_at is not null)
      as avg_total_score,
    -- Trọng số theo tổng số câu — KHÔNG avg() của tỷ lệ từng lượt (xem chú thích đầu file).
    (sum(pa.raw_correct) filter (where pa.submitted_at is not null))::numeric
      / nullif(sum(pa.raw_total) filter (where pa.submitted_at is not null), 0)
      as avg_raw_percent
  from public.practice_attempts pa
  where pa.exam_id = p_exam_id;
end;
$$;

comment on function public.practice_exam_summary(uuid) is
  'Thong ke tong hop luot luyen tap cua MOT de, cho GV so huu de. Khong tra dap an.';

revoke all on function public.practice_exam_summary(uuid) from public, anon;
grant execute on function public.practice_exam_summary(uuid) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_exam_weak_questions(p_exam_id) — cau sai nhieu nhat cua MOT de, gop
-- MOI HOC SINH. Cung hinh dang output voi practice_weak_questions (dieu kien de
-- dung lai PracticeWeakQuestionsTable o Phase 03).
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_exam_weak_questions(p_exam_id uuid)
returns table (
  question_no    smallint,
  part           smallint,
  times_answered integer,
  times_wrong    integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and e.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'exam not found or not yours'
      using errcode = '42501';
  end if;

  -- CHI dem tren luot da nop. Output KHONG co question_text/correct_answer/
  -- explanation — so lan sai khong noi ra dap an la gi.
  return query
  select q.question_no, q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  where att.exam_id = p_exam_id
    and att.submitted_at is not null
  group by q.question_no, q.part
  order by times_wrong desc, q.question_no;
end;
$$;

comment on function public.practice_exam_weak_questions(uuid) is
  'Dem so lan sai tung cau trong MOT de, gop moi HS, cho GV so huu de. Khong tra dap an.';

revoke all on function public.practice_exam_weak_questions(uuid) from public, anon;
grant execute on function public.practice_exam_weak_questions(uuid) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_dashboard_overview() — 1 hang/de cua GV goi ham. Khong co p_exam_id
-- nen khong co gi de raise 42501 — gate la menh de WHERE trong chinh truy van.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_dashboard_overview()
returns table (
  exam_id            uuid,
  exam_title         text,
  practice_enabled   boolean,
  total_attempts     integer,
  submitted_attempts integer,
  distinct_students  integer,
  avg_total_score    numeric
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Luoi an toan phu: gate that van la `where e.created_by = (select auth.uid())`
  -- ben duoi. Assert nay khong thay the menh de WHERE (van phai giu), nhung chan
  -- duoc ca service_role/JWT rong goi nham, va la tin hieu dau tien neu boi canh
  -- goi ham sai han.
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Left join de de chua ai luyen van hien voi so 0 — GV can thay "da bat ma chua
  -- ai luyen" la thong tin that, khong phai rac bi loc mat.
  return query
  select e.id as exam_id,
         e.title as exam_title,
         e.practice_enabled,
         count(pa.id)::integer as total_attempts,
         count(pa.id) filter (where pa.submitted_at is not null)::integer
           as submitted_attempts,
         count(distinct pa.student_id)::integer as distinct_students,
         avg(pa.total_score) filter (where pa.scope = 'full' and pa.submitted_at is not null)
           as avg_total_score
  from public.exams e
  left join public.practice_attempts pa on pa.exam_id = e.id
  where e.created_by = (select auth.uid())
  group by e.id, e.title, e.practice_enabled
  order by e.created_at desc;
end;
$$;

comment on function public.practice_dashboard_overview() is
  'Danh sach de cua GV goi ham kem thong ke luyen tap. 0 hang neu de khong phai cua GV nay.';

revoke all on function public.practice_dashboard_overview() from public, anon;
grant execute on function public.practice_dashboard_overview() to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_top_wrong_questions(p_limit) — cau sai nhieu nhat XUYEN MOI de cua GV
-- goi ham. Group by BAT BUOC co exam_id (xem chu thich dau file).
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.practice_top_wrong_questions(p_limit integer default 10)
returns table (
  exam_id        uuid,
  exam_title     text,
  question_no    smallint,
  part           smallint,
  times_answered integer,
  times_wrong    integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Clamp phia server — khong tin so client gui.
  v_limit := least(greatest(p_limit, 1), 100);

  return query
  select att.exam_id,
         e.title as exam_title,
         q.question_no,
         q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  join public.exams e on e.id = att.exam_id
  where e.created_by = (select auth.uid())
    and att.submitted_at is not null
  -- Gop thieu exam_id la tron "cau 101 de A" voi "cau 101 de B" (question_no co
  -- dinh theo cau truc TOEIC, lap lai o MOI de).
  group by att.exam_id, e.title, q.question_no, q.part
  order by times_wrong desc, e.title, q.question_no
  limit v_limit;
end;
$$;

comment on function public.practice_top_wrong_questions(integer) is
  'Cau sai nhieu nhat xuyen moi de cua GV goi ham, gioi han p_limit (clamp 1-100).';

revoke all on function public.practice_top_wrong_questions(integer) from public, anon;
grant execute on function public.practice_top_wrong_questions(integer) to authenticated;
