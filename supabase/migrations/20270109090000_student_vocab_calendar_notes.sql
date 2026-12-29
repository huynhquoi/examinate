-- NULL means graded before this column existed; never guessed.
alter table public.vocab_review_events
  add column rating smallint check (rating between 1 and 4);

create table public.student_notes (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  author_id  uuid default auth.uid() references auth.users (id) on delete set null,
  content    text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_notes_content_length
    check (char_length(btrim(content, E' \t\r\n')) >= 1 and char_length(content) <= 2000)
);

create index student_notes_student_idx on public.student_notes (student_id, created_at desc);
create index student_notes_author_idx on public.student_notes (author_id);

comment on table public.student_notes is
  'Ghi chu cua giao vien/admin ve hoc vien. Doc: can_view_student(); sua/xoa: chi nguoi viet. Hoc vien khong thay.';

create function public.touch_student_note()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.touch_student_note() from public, anon, authenticated, service_role;

-- Only on content: deleting the author's account nulls author_id and must not look like an edit.
create trigger touch_student_note
  before update of content on public.student_notes
  for each row execute function public.touch_student_note();

alter table public.student_notes enable row level security;
revoke all on public.student_notes from anon, authenticated;
grant select, delete, insert (student_id, content), update (content) on public.student_notes to authenticated;
grant select, insert, update, delete on public.student_notes to service_role;

create policy "Nguoi xem duoc hoc vien thi doc duoc ghi chu" on public.student_notes
  for select to authenticated
  using (public.can_view_student(student_id));
create policy "Nguoi xem duoc hoc vien thi them ghi chu cua minh" on public.student_notes
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_view_student(student_id));
create policy "Chi nguoi viet sua ghi chu" on public.student_notes
  for update to authenticated
  using (author_id = (select auth.uid()) and public.can_view_student(student_id))
  with check (author_id = (select auth.uid()) and public.can_view_student(student_id));
create policy "Chi nguoi viet xoa ghi chu" on public.student_notes
  for delete to authenticated
  using (author_id = (select auth.uid()) and public.can_view_student(student_id));

create function public.student_vocab_overview(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Saigon')::date;
begin
  if public.can_view_student(p_student_id) is not true then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;

  return (public.vocab_stats(p_student_id) - 'reviewsPerDay') || (
    -- Overdue cards count as today, so every card falls on exactly one day.
    with due as (
      select greatest((c.due_at at time zone 'Asia/Saigon')::date, v_today) as day, count(*) as n
        from public.vocab_cards c
       where c.student_id = p_student_id
         and c.due_at < (v_today + 7)::timestamp at time zone 'Asia/Saigon'
       group by 1
    ), graded as (
      select ve.rating, count(*) as n
        from public.vocab_review_events ve
       where ve.student_id = p_student_id and ve.rating is not null
       group by 1
    )
    select jsonb_build_object(
      'due_days', (
        select jsonb_agg(jsonb_build_object('day', v_today + g, 'count', coalesce(due.n, 0)) order by g)
          from generate_series(0, 6) g
          left join due on due.day = v_today + g),
      'ratings', (
        select jsonb_agg(coalesce(graded.n, 0) order by r)
          from generate_series(1, 4) r
          left join graded on graded.rating = r))
  );
end;
$$;

create function public.student_activity_calendar(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := (now() at time zone 'Asia/Saigon')::date - 83;
  v_since timestamptz := v_first::timestamp at time zone 'Asia/Saigon';
begin
  if public.can_view_student(p_student_id) is not true then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;

  return (
    -- Counted like admin_learning_activity: a study session or a vocab day is one piece of work, not one per click.
    with work as (
      select (pa.submitted_at at time zone 'Asia/Saigon')::date as day, 'exam' as kind, count(*) as n
        from public.practice_attempts pa
       where pa.student_id = p_student_id and pa.submitted_at >= v_since
       group by 1
      union all
      select (sc.checked_at at time zone 'Asia/Saigon')::date, 'study', count(distinct sc.session_id)
        from public.study_checks sc
       where sc.student_id = p_student_id and sc.checked_at >= v_since
       group by 1
      union all
      select (da.submitted_at at time zone 'Asia/Saigon')::date, 'dictation', count(*)
        from public.dictation_attempts da
       where da.student_id = p_student_id and da.submitted_at >= v_since
       group by 1
      union all
      select (ve.reviewed_at at time zone 'Asia/Saigon')::date, 'vocab', 1
        from public.vocab_review_events ve
       where ve.student_id = p_student_id and ve.reviewed_at >= v_since
       group by 1
    ), per_day as (
      select v_first + g as day,
             coalesce(sum(w.n) filter (where w.kind = 'exam'), 0) as exam,
             coalesce(sum(w.n) filter (where w.kind = 'study'), 0) as study,
             coalesce(sum(w.n) filter (where w.kind = 'dictation'), 0) as dictation,
             coalesce(sum(w.n) filter (where w.kind = 'vocab'), 0) as vocab
        from generate_series(0, 83) g
        left join work w on w.day = v_first + g
       group by 1
    )
    select jsonb_build_object(
      'days', (
        select jsonb_agg(jsonb_build_object(
                 'day', d.day, 'exam', d.exam, 'study', d.study, 'dictation', d.dictation, 'vocab', d.vocab)
                 order by d.day)
          from per_day d),
      'streak', public.student_home_progress(p_student_id) -> 'streak')
  );
end;
$$;

create function public.student_notes_list(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.can_view_student(p_student_id) is not true then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', n.id,
             'content', n.content,
             'author_name', case when n.author_id is null then 'Tài khoản đã xoá'
                                 else coalesce(author.full_name, u.email::text) end,
             'is_mine', coalesce(n.author_id = (select auth.uid()), false),
             'created_at', n.created_at,
             'updated_at', n.updated_at) order by n.created_at desc, n.id), '[]'::jsonb)
      from public.student_notes n
      left join auth.users u on u.id = n.author_id
      left join public.students author on author.user_id = n.author_id
     where n.student_id = p_student_id
  );
end;
$$;

revoke all on function public.student_vocab_overview(uuid) from public, anon, authenticated, service_role;
revoke all on function public.student_activity_calendar(uuid) from public, anon, authenticated, service_role;
revoke all on function public.student_notes_list(uuid) from public, anon, authenticated, service_role;
grant execute on function public.student_vocab_overview(uuid) to authenticated;
grant execute on function public.student_activity_calendar(uuid) to authenticated;
grant execute on function public.student_notes_list(uuid) to authenticated;
