-- Thống kê câu sai nhiều nhất, cho GV. Phase 09.
--
-- ─── VÌ SAO CẦN RPC, KHÔNG ĐỌC THẲNG ───────────────────────────────────────
--
-- Câu hỏi "cả lớp sai câu nào nhiều nhất" là thứ có giá trị dạy học thật: nó nói cho
-- GV biết dạy lại phần nào. Nhưng nó cần đọc `questions` và `attempt_answers` — hai
-- bảng deny-all mà `authenticated` KHÔNG có GRANT nào (NEVER #2).
--
-- Nên: SECURITY DEFINER, kiểm quyền sở hữu đề bên trong, và trả về ĐÚNG các con số.
--
-- ─── RÀO ────────────────────────────────────────────────────────────────────
--
--   · Kiểm `exams.created_by = auth.uid()` NGAY DÒNG ĐẦU. Không kiểm thì mọi tài
--     khoản đăng nhập đọc được thống kê của mọi đề — kể cả đề của GV khác.
--   · Output KHÔNG có `correct_answer`, KHÔNG có `question_text`, KHÔNG có
--     `explanation`. Chỉ `question_no`, `part`, và ba con số đếm. Số câu sai không
--     nói ra đáp án là gì, nên nó KHÔNG bị §8 chi phối — GV xem được ngay, không
--     phải chờ mở review.
--   · `set search_path = ''` + tên bảng ghi đủ schema.
--   · CHỈ đếm attempt `submitted`. Attempt đang thi có `is_correct` NULL (chưa chấm),
--     gộp vào là biến "chưa chấm" thành "sai" và thống kê nói dối giữa buổi thi.
--
-- ─── HỆ QUẢ CHO BẤT BIẾN Ở `schema-invariants.sql` ─────────────────────────
--
-- Đây là hàm ĐẦU TIÊN `authenticated` được EXECUTE. Bất biến cũ ("authenticated
-- không EXECUTE được function nào") đổi thành ALLOW-LIST: đúng hàm này, không hàm
-- nào khác. Allow-list vẫn bắt được drift, mà còn nói rõ cái gì được phép.

create or replace function public.exam_question_stats(p_exam_id uuid)
returns table (
  question_no  smallint,
  part         smallint,
  answered     integer,
  wrong        integer,
  graded_total integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned  boolean;
  v_graded integer;
begin
  -- Quyền sở hữu TRƯỚC MỌI THỨ. `auth.uid()` là NULL khi gọi bằng service_role,
  -- nên Edge Function cũng không lách qua đây được — đúng chủ đích: hàm này là của
  -- trang GV, không phải của đường đi học sinh.
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and e.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    -- ASCII thuần: PostgREST không serialize được ky tu ngoai ASCII trong `raise`
    -- (xem HANDOFF §2). Ban dich tieng Viet nam o client.
    raise exception 'exam not found or not yours'
      using errcode = '42501';
  end if;

  select count(*) into v_graded
  from public.exam_attempts a
  where a.exam_id = p_exam_id and a.status = 'submitted';

  return query
  select q.question_no,
         q.part,
         -- Số HS ĐÃ chọn một đáp án cho câu này.
         count(ans.question_id)::integer as answered,
         -- Sai = đã nộp mà KHÔNG đúng: chọn sai, bỏ trống, hoặc bị clamp
         -- (`is_correct` NULL). Cả ba đều là "câu này em ấy không được điểm".
         (v_graded - count(*) filter (where ans.is_correct))::integer as wrong,
         v_graded as graded_total
  from public.questions q
  left join public.attempt_answers ans on ans.question_id = q.id
    and ans.attempt_id in (
      select a.id from public.exam_attempts a
      where a.exam_id = p_exam_id and a.status = 'submitted'
    )
  where q.exam_id = p_exam_id
  group by q.question_no, q.part
  order by wrong desc, q.question_no;
end;
$$;

comment on function public.exam_question_stats(uuid) is
  'Dem so HS sai tung cau, cho GV so huu de. KHONG tra dap an hay noi dung cau hoi.';

revoke all on function public.exam_question_stats(uuid) from public, anon;
grant execute on function public.exam_question_stats(uuid) to authenticated;
