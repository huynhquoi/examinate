-- Trang GV "hoạt động của một học sinh" (phase 05 của
-- plans/260923-1557-chuyen-app-sang-luyen-tap/phase-05-trang-hoc-vien-gv.md).
--
-- ─── VÌ SAO DROP `practice_history(uuid)`, KHÔNG PHẢI THÊM THAM SỐ PHÂN TRANG ──
--
-- Hàm cũ trả MỌI lượt của một em qua PostgREST (`max_rows = 1000`, config.toml) —
-- một em luyện tập nhiều tháng dễ vượt mốc đó, và PostgREST CẮT IM LẶNG (đúng lỗi
-- prod 2026-09-23 mà `practice_hub_exam_parts` từng gặp, xem migration
-- `20260925090000`). `create or replace` giữ nguyên chữ ký cũ sẽ để lại một hàm
-- không-phân-trang mà không ai còn gọi — hai đường đọc cùng dữ liệu, một đường
-- có bug hàng-cắt, là rủi ro thừa. Drop hẳn, thay bằng
-- `practice_history_page(p_student_id, p_exam_id, p_limit, p_offset)` trả kèm
-- `total_count` (window function, cùng khuôn `practice_hub_page`).
--
-- ─── VÌ SAO `practice_student_exams` LÀ HÀM RIÊNG, KHÔNG SUY TỪ TRANG LỊCH SỬ ──
--
-- Bộ lọc "đề" (dropdown ở trên bảng lịch sử) cần DANH SÁCH ĐỀ em ấy đã luyện — nếu
-- suy từ `history.data` của trang HIỆN TẠI (chỉ 20 hàng) thì trang 2 trở đi mất
-- dần các đề chỉ xuất hiện ở trang 1. Một RPC riêng, không phân trang (≤ vài chục
-- đề một em thực tế luyện), luôn đúng bất kể đang xem trang lịch sử nào.
--
-- ─── VÌ SAO `dictation_history_page` LÀ HÀM MỚI, KHÔNG PHẢI MỞ RỘNG RPC KHÁC ────
--
-- `dictation_attempts` là bảng riêng (CLAUDE.md §4, "vòng đời khác thì bảng
-- khác") — không có RPC luyện tập nào đọc bảng này để mở rộng thêm cho GV.
--
-- Cả ba hàm cùng gate `students.created_by = auth.uid()` — y hệt `practice_history`/
-- `practice_weak_questions` cũ.

-- ════════════════════════════════════════════════════════════════════════════
-- practice_history_page — thay hẳn practice_history(uuid), phân trang + lọc đề
-- ════════════════════════════════════════════════════════════════════════════
drop function public.practice_history(uuid);

create function public.practice_history_page(
  p_student_id uuid,
  p_exam_id    uuid,
  p_limit      integer,
  p_offset     integer
)
returns table (
  attempt_id       uuid,
  exam_id          uuid,
  exam_title       text,
  scope            text,
  parts            integer[],
  started_at       timestamptz,
  submitted_at     timestamptz,
  raw_correct      integer,
  raw_total        integer,
  total_score      smallint,
  duration_seconds integer,
  total_count      bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.students s
     where s.id = p_student_id and s.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select pa.id, pa.exam_id, e.title, pa.scope, pa.parts,
         pa.started_at, pa.submitted_at, pa.raw_correct, pa.raw_total, pa.total_score,
         pa.duration_seconds,
         count(*) over ()::bigint as total_count
  from public.practice_attempts pa
  join public.exams e on e.id = pa.exam_id
  where pa.student_id = p_student_id
    and (p_exam_id is null or pa.exam_id = p_exam_id)
  order by pa.submitted_at desc nulls last, pa.started_at desc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

comment on function public.practice_history_page(uuid, uuid, integer, integer) is
  'Lich su luyen tap PHAN TRANG cua mot HS, cho GV so huu HS do. Thay practice_history(uuid) '
  '(khong phan trang, bi cat im lang o max_rows=1000). Khong tra dap an hay noi dung cau.';

revoke all on function public.practice_history_page(uuid, uuid, integer, integer) from public, anon;
grant execute on function public.practice_history_page(uuid, uuid, integer, integer) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- practice_student_exams — danh sách đề MỘT HS đã luyện (distinct), cho bộ lọc
-- ════════════════════════════════════════════════════════════════════════════
create function public.practice_student_exams(p_student_id uuid)
returns table (
  exam_id    uuid,
  exam_title text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.students s
     where s.id = p_student_id and s.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select distinct pa.exam_id, e.title
  from public.practice_attempts pa
  join public.exams e on e.id = pa.exam_id
  where pa.student_id = p_student_id
  order by e.title;
end;
$$;

comment on function public.practice_student_exams(uuid) is
  'Danh sach DISTINCT de mot HS da luyen tap, cho GV so huu HS do. Dung cho bo loc de o trang lich su.';

revoke all on function public.practice_student_exams(uuid) from public, anon;
grant execute on function public.practice_student_exams(uuid) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- dictation_history_page — lich su luyen nghe dien tu PHAN TRANG cua mot HS
-- ════════════════════════════════════════════════════════════════════════════
create function public.dictation_history_page(
  p_student_id uuid,
  p_limit      integer,
  p_offset     integer
)
returns table (
  attempt_id       uuid,
  exam_id          uuid,
  exam_title       text,
  part             smallint,
  order_index      integer,
  correct_count    integer,
  blanks_total     integer,
  duration_seconds integer,
  submitted_at     timestamptz,
  total_count      bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.students s
     where s.id = p_student_id and s.created_by = (select auth.uid())
  ) into v_owned;

  if not v_owned then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select da.id, da.exam_id, e.title, g.part, g.order_index,
         da.correct_count, da.blanks_total, da.duration_seconds, da.submitted_at,
         count(*) over ()::bigint as total_count
  from public.dictation_attempts da
  join public.exams e on e.id = da.exam_id
  join public.question_groups g on g.id = da.group_id
  where da.student_id = p_student_id
  order by da.submitted_at desc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

comment on function public.dictation_history_page(uuid, integer, integer) is
  'Lich su luyen nghe dien tu PHAN TRANG cua mot HS, cho GV so huu HS do. Khong tra transcript/marked_text.';

revoke all on function public.dictation_history_page(uuid, integer, integer) from public, anon;
grant execute on function public.dictation_history_page(uuid, integer, integer) to authenticated;
