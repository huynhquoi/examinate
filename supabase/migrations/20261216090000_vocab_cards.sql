-- Student vocabulary notebook: named decks + cards with an inline FSRS-6 schedule (deny-all, service_role only).

create table public.vocab_decks (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  -- Target of the composite FK below: a card can only point at a deck of the same student.
  constraint vocab_decks_id_student_key unique (id, student_id)
);

create unique index vocab_decks_student_name_key on public.vocab_decks (student_id, lower(btrim(name)));

create table public.vocab_cards (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students (id) on delete cascade,
  deck_id          uuid,
  word             text not null check (char_length(btrim(word)) between 1 and 60),
  meaning          text check (meaning is null or char_length(meaning) between 1 and 300),
  context_sentence text check (context_sentence is null or char_length(context_sentence) between 1 and 300),
  source_kind      text not null check (source_kind in ('practice', 'dictation', 'manual')),
  exam_id          uuid references public.exams (id) on delete set null,
  group_id         uuid references public.question_groups (id) on delete set null,
  question_id      uuid references public.questions (id) on delete set null,
  -- FSRS-6 card state; defaults equal ts-fsrs@6.0.1 newCard() so a fresh row is a new card.
  due_at           timestamptz not null default now(),
  stability        double precision not null default 0,
  difficulty       double precision not null default 0,
  state            smallint not null default 0 check (state between 0 and 3),
  schedule_status  text not null default 'new',
  last_review_at   timestamptz,
  reps             integer not null default 0 check (reps >= 0),
  lapses           integer not null default 0 check (lapses >= 0),
  scheduled_days   integer not null default 0 check (scheduled_days >= 0),
  learning_step    smallint not null default 0 check (learning_step >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- Column list (deck_id) is required: a plain SET NULL would also null the NOT NULL student_id (PG >= 15).
  constraint vocab_cards_deck_fk foreign key (deck_id, student_id)
    references public.vocab_decks (id, student_id) on delete set null (deck_id),
  -- No "practice/dictation must have exam_id" CHECK: ON DELETE SET NULL of exams would violate it.
  constraint vocab_cards_manual_has_no_source check (
    source_kind <> 'manual' or (exam_id is null and group_id is null and question_id is null))
);

create unique index vocab_cards_student_word_key on public.vocab_cards (student_id, lower(btrim(word)));
create index vocab_cards_student_due_idx on public.vocab_cards (student_id, due_at);
create index vocab_cards_student_deck_idx on public.vocab_cards (student_id, deck_id);
-- Keep delete-exam (cascading ~250 groups/questions) from seq-scanning cards once per deleted row.
create index vocab_cards_exam_idx on public.vocab_cards (exam_id) where exam_id is not null;
create index vocab_cards_group_idx on public.vocab_cards (group_id) where group_id is not null;
create index vocab_cards_question_idx on public.vocab_cards (question_id) where question_id is not null;

-- Per-student row cap shared by both tables; TG_ARGV = (cap, error code prefix).
create or replace function public.vocab_enforce_student_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Serialize inserts per student; FOR NO KEY UPDATE does not conflict with FK checks (FOR KEY SHARE).
  perform 1 from public.students where id = new.student_id for no key update;
  execute format('select count(*) from public.%I where student_id = $1', tg_table_name)
    into v_count using new.student_id;
  if v_count >= tg_argv[0]::integer then
    raise exception '%: student has reached % rows', tg_argv[1], tg_argv[0] using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger vocab_cards_student_cap
  before insert on public.vocab_cards
  for each row execute function public.vocab_enforce_student_cap('1000', 'VOCAB_CAP_REACHED');

create trigger vocab_decks_student_cap
  before insert on public.vocab_decks
  for each row execute function public.vocab_enforce_student_cap('50', 'VOCAB_DECK_CAP_REACHED');

-- Card and due counts per deck in one statement (deck_id null = uncategorized).
create or replace function public.vocab_deck_summary(p_student_id uuid)
returns table (deck_id uuid, card_count integer, due_count integer)
language sql
stable
set search_path = ''
as $$
  select c.deck_id,
         count(*)::integer,
         (count(*) filter (where c.due_at <= now()))::integer
    from public.vocab_cards c
   where c.student_id = p_student_id
   group by c.deck_id;
$$;

alter table public.vocab_decks enable row level security;
alter table public.vocab_cards enable row level security;
grant select, insert, update, delete on public.vocab_decks, public.vocab_cards to service_role;

revoke all on function public.vocab_enforce_student_cap() from public, anon, authenticated;
revoke all on function public.vocab_deck_summary(uuid) from public, anon, authenticated;
grant execute on function public.vocab_deck_summary(uuid) to service_role;
