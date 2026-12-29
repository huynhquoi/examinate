create table public.teacher_question_notes (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  exam_id     uuid not null references public.exams (id) on delete cascade,
  part        smallint not null,
  question_no smallint not null,
  content     jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, question_id),
  constraint teacher_question_notes_content_object check (jsonb_typeof(content) = 'object'),
  constraint teacher_question_notes_content_size check (octet_length(content::text) <= 20000)
);

create index teacher_question_notes_exam_idx on public.teacher_question_notes (user_id, exam_id, question_no);
create index teacher_question_notes_question_idx on public.teacher_question_notes (question_id);
create index teacher_question_notes_exam_fk_idx on public.teacher_question_notes (exam_id);

comment on table public.teacher_question_notes is
  'So ghi chu rieng cua giao vien/admin, moi cau mot hang. Client doc ghi thang qua RLS; exam_id/part/question_no do trigger dien.';

-- Clients cannot read questions, so the position columns are filled here and client values are ignored.
create function public.fill_teacher_question_note()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.question_id := old.question_id;
  end if;

  select q.exam_id, q.part, q.question_no
    into new.exam_id, new.part, new.question_no
    from public.questions q
   where q.id = new.question_id;
  if not found then
    raise exception 'question % not found', new.question_id using errcode = '23503';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.fill_teacher_question_note() from public, anon, authenticated, service_role;

create trigger fill_teacher_question_note
  before insert or update on public.teacher_question_notes
  for each row execute function public.fill_teacher_question_note();

alter table public.teacher_question_notes enable row level security;
revoke all on public.teacher_question_notes from anon, authenticated;
grant select, insert, update, delete on public.teacher_question_notes to authenticated;
grant select, insert, update, delete on public.teacher_question_notes to service_role;

create policy "Giao vien va admin quan ly ghi chu cua minh" on public.teacher_question_notes
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.app_role()) in ('admin', 'teacher'))
  with check (user_id = (select auth.uid()) and (select public.app_role()) in ('admin', 'teacher'));
