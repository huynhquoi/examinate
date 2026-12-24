-- Tiến độ luyện nghe điền từ theo ĐỀ cho một học viên: số đoạn đã làm / tổng đoạn + đoạn kế tiếp chưa làm.
-- Một round-trip cho cả trang danh sách. KHÔNG trả transcript/dictation_template.
-- "Đoạn" = group Part 1-4 có transcript, đúng tập mà dictation-start liệt kê.

create or replace function public.dictation_exam_progress(
  p_student_id uuid,
  p_exam_ids   uuid[]
)
returns table (
  exam_id       uuid,
  done_count    integer,
  total_count   integer,
  next_group_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  with groups as (
    select
      g.id as group_id,
      g.exam_id,
      g.part,
      g.order_index,
      exists (
        select 1 from public.dictation_attempts a
        where a.student_id = p_student_id and a.group_id = g.id
      ) as is_done
    from public.question_groups g
    join public.exams e on e.id = g.exam_id
    where e.is_disabled = false
      and g.exam_id = any (coalesce(p_exam_ids, '{}'::uuid[]))
      and g.part between 1 and 4
      and g.transcript is not null
  )
  select
    gr.exam_id,
    (count(*) filter (where gr.is_done))::integer as done_count,
    count(*)::integer as total_count,
    (array_agg(gr.group_id order by gr.part, gr.order_index) filter (where not gr.is_done))[1] as next_group_id
  from groups gr
  group by gr.exam_id;
$$;

comment on function public.dictation_exam_progress(uuid, uuid[]) is
  'Tien do nghe dien tu theo de cua mot hoc vien (done/total/doan ke tiep). Bo qua de is_disabled. KHONG tra transcript.';

revoke all on function public.dictation_exam_progress(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.dictation_exam_progress(uuid, uuid[]) to service_role;
