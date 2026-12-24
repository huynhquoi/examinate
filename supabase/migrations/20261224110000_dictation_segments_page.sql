-- Trang "Theo Part" của /dictation: đoạn nghe Part 1-4 có audio của mọi đề đang hiện,
-- kèm tiến độ của MỘT học viên, phân trang trong một round-trip.
-- KHÔNG có cột transcript/dictation_template trong kết quả (transcript chỉ là điều kiện lọc).

create or replace function public.dictation_segments_page(
  p_student_id        uuid,
  p_part              smallint,
  p_unattempted_only  boolean,
  p_limit             integer,
  p_offset            integer
)
returns table (
  group_id               uuid,
  exam_id                uuid,
  exam_title             text,
  part                   smallint,
  seq                    integer,
  audio_duration_seconds integer,
  attempt_count          integer,
  best_correct           integer,
  best_total             integer,
  total_count            bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with eligible as (
    select
      g.id as group_id,
      g.exam_id,
      e.title as exam_title,
      e.created_at as exam_created_at,
      g.part,
      g.audio_url,
      g.audio_duration_seconds,
      -- Counted before the audio filter so it matches the "Câu n" labels of the by-exam picker.
      (row_number() over (partition by g.exam_id, g.part order by g.order_index))::integer as seq
    from public.question_groups g
    join public.exams e on e.id = g.exam_id
    where e.is_disabled = false
      and g.part between 1 and 4
      and g.transcript is not null
  ),
  attempts_agg as (
    select a.group_id, count(*)::integer as attempt_count
    from public.dictation_attempts a
    where a.student_id = p_student_id
    group by a.group_id
  ),
  best as (
    select distinct on (a.group_id) a.group_id, a.correct_count, a.blanks_total
    from public.dictation_attempts a
    where a.student_id = p_student_id
    order by a.group_id, a.correct_count desc, a.submitted_at desc
  ),
  merged as (
    select
      el.group_id, el.exam_id, el.exam_title, el.exam_created_at, el.part, el.seq,
      el.audio_duration_seconds,
      coalesce(ag.attempt_count, 0) as attempt_count,
      b.correct_count as best_correct,
      b.blanks_total as best_total
    from eligible el
    left join attempts_agg ag on ag.group_id = el.group_id
    left join best b on b.group_id = el.group_id
    where el.audio_url is not null
      and (p_part is null or el.part = p_part)
  ),
  filtered as (
    select * from merged m
    where (not coalesce(p_unattempted_only, false)) or m.attempt_count = 0
  )
  select
    f.group_id, f.exam_id, f.exam_title, f.part, f.seq, f.audio_duration_seconds,
    f.attempt_count, f.best_correct, f.best_total,
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.exam_created_at desc, f.exam_id, f.part, f.seq
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.dictation_segments_page(uuid, smallint, boolean, integer, integer) is
  'Danh sach doan nghe Part 1-4 co audio cua de dang hien + tien do tot nhat cua mot hoc vien. KHONG tra transcript.';

revoke all on function public.dictation_segments_page(uuid, smallint, boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.dictation_segments_page(uuid, smallint, boolean, integer, integer)
  to service_role;
