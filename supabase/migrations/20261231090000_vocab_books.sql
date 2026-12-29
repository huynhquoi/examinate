-- Shared read-only vocabulary books (deny-all, service_role only) and book-sourced cards.

create table public.vocab_books (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  is_hidden  boolean not null default false,
  word_count integer not null default 0 check (word_count >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index vocab_books_name_key on public.vocab_books (lower(btrim(name)));
create index vocab_books_created_by_idx on public.vocab_books (created_by);

create table public.vocab_book_words (
  id           uuid primary key default gen_random_uuid(),
  book_id      uuid not null references public.vocab_books (id) on delete cascade,
  position     integer not null check (position >= 1),
  word         text not null check (char_length(btrim(word)) between 1 and 60),
  -- Same expression as vocab_cards_student_word_key: this is how a word finds its card.
  word_key     text not null generated always as (lower(btrim(word))) stored,
  pos          text check (char_length(pos) <= 500),
  level        text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  ipa_us       text check (char_length(ipa_us) <= 500),
  ipa_uk       text check (char_length(ipa_uk) <= 500),
  meaning      text not null check (char_length(meaning) between 1 and 300),
  example      text check (char_length(example) <= 500),
  example_vi   text check (char_length(example_vi) <= 500),
  collocations text check (char_length(collocations) <= 500),
  synonyms     text check (char_length(synonyms) <= 500),
  antonyms     text check (char_length(antonyms) <= 500),
  family       text check (char_length(family) <= 500),
  tip          text check (char_length(tip) <= 500),
  tests_count  integer check (tests_count >= 1),
  tests        text check (char_length(tests) <= 500),
  part         smallint check (part between 1 and 7),
  question_no  smallint check (question_no between 1 and 200),
  constraint vocab_book_words_book_word_key unique (book_id, word_key)
);

create index vocab_book_words_position_idx on public.vocab_book_words (book_id, position);
create index vocab_book_words_word_key_idx on public.vocab_book_words (word_key);

alter table public.vocab_cards drop constraint vocab_cards_source_kind_check;
alter table public.vocab_cards add constraint vocab_cards_source_kind_check
  check (source_kind in ('practice', 'dictation', 'manual', 'book'));
alter table public.vocab_cards add constraint vocab_cards_book_has_no_source check (
  source_kind <> 'book' or (deck_id is null and exam_id is null and group_id is null and question_id is null));

-- The cap covers self-added cards only; book cards are bounded by the books themselves.
create or replace function public.vocab_enforce_card_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.students where id = new.student_id for no key update;
  if (select count(*) from public.vocab_cards
       where student_id = new.student_id and source_kind <> 'book') >= tg_argv[0]::integer then
    raise exception 'VOCAB_CAP_REACHED: student has reached % rows', tg_argv[0] using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger vocab_cards_student_cap on public.vocab_cards;
create trigger vocab_cards_student_cap
  before insert on public.vocab_cards
  for each row when (new.source_kind <> 'book')
  execute function public.vocab_enforce_card_cap('1000');
create trigger vocab_cards_student_cap_on_adopt
  before update of source_kind on public.vocab_cards
  for each row when (old.source_kind = 'book' and new.source_kind <> 'book')
  execute function public.vocab_enforce_card_cap('1000');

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
     and c.source_kind <> 'book'
   group by c.deck_id;
$$;

-- Import payload as typed rows: blank becomes null, position is the array order.
create or replace function public.vocab_book_payload(p_words jsonb)
returns setof public.vocab_book_words
language sql
stable
set search_path = ''
as $$
  select null::uuid, null::uuid, e.ord::integer, btrim(x.word), lower(btrim(x.word)),
         nullif(btrim(x.pos), ''), nullif(btrim(x.level), ''),
         nullif(btrim(x.ipa_us), ''), nullif(btrim(x.ipa_uk), ''), btrim(x.meaning),
         nullif(btrim(x.example), ''), nullif(btrim(x.example_vi), ''),
         nullif(btrim(x.collocations), ''), nullif(btrim(x.synonyms), ''),
         nullif(btrim(x.antonyms), ''), nullif(btrim(x.family), ''), nullif(btrim(x.tip), ''),
         x.tests_count, nullif(btrim(x.tests), ''), x.part, x.question_no
    from jsonb_array_elements(p_words) with ordinality as e(item, ord)
   cross join lateral jsonb_to_record(e.item) as x(
     word text, pos text, level text, ipa_us text, ipa_uk text, meaning text, example text,
     example_vi text, collocations text, synonyms text, antonyms text, family text, tip text,
     tests_count integer, tests text, part smallint, question_no smallint);
$$;

-- Position is ignored: one word added on top would otherwise report the whole book as changed.
create or replace function public.vocab_book_word_changed(a public.vocab_book_words, b public.vocab_book_words)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (a.word, a.pos, a.level, a.ipa_us, a.ipa_uk, a.meaning, a.example, a.example_vi, a.collocations,
          a.synonyms, a.antonyms, a.family, a.tip, a.tests_count, a.tests, a.part, a.question_no)
         is distinct from
         (b.word, b.pos, b.level, b.ipa_us, b.ipa_uk, b.meaning, b.example, b.example_vi, b.collocations,
          b.synonyms, b.antonyms, b.family, b.tip, b.tests_count, b.tests, b.part, b.question_no);
$$;

create or replace function public.vocab_book_diff(p_name text, p_words jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with book as (
    select b.id, b.updated_at, b.word_count from public.vocab_books b where lower(btrim(b.name)) = lower(btrim(p_name))
  ), compared as (
    select case when o.id is null then 'added'
                when n.word_key is null then 'removed'
                when public.vocab_book_word_changed(o, n) then 'changed'
                else 'unchanged' end as kind,
           coalesce(n.word, o.word) as word,
           coalesce(n.position, o.position) as ord
      from public.vocab_book_payload(p_words) n
      full join (select w.* from public.vocab_book_words w join book on book.id = w.book_id) o
        on o.word_key = n.word_key
  ), ranked as (
    select kind, word, ord, row_number() over (partition by kind order by ord) as rn from compared
  )
  select jsonb_build_object(
    'bookId', (select id from book),
    'bookUpdatedAt', (select updated_at from book),
    'currentCount', coalesce((select word_count from book), 0),
    'added', count(*) filter (where kind = 'added'),
    'changed', count(*) filter (where kind = 'changed'),
    'removed', count(*) filter (where kind = 'removed'),
    'unchanged', count(*) filter (where kind = 'unchanged'),
    'samples', jsonb_build_object(
      'added', coalesce(jsonb_agg(word order by ord) filter (where kind = 'added' and rn <= 20), '[]'),
      'changed', coalesce(jsonb_agg(word order by ord) filter (where kind = 'changed' and rn <= 20), '[]'),
      'removed', coalesce(jsonb_agg(word order by ord) filter (where kind = 'removed' and rn <= 20), '[]')))
    from ranked;
$$;

-- Creates or updates the book with this name in one transaction; student cards are never touched.
create or replace function public.vocab_book_apply(p_name text, p_words jsonb, p_user_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_diff jsonb;
  v_book uuid;
  v_written integer;
begin
  if nullif(btrim(p_name), '') is null or jsonb_typeof(p_words) is distinct from 'array'
     or jsonb_array_length(p_words) = 0 then
    raise exception 'BOOK_BAD_PAYLOAD: need a name and a non-empty words array' using errcode = '22023';
  end if;
  -- ON CONFLICT alone misses a duplicate when its first copy equals the stored row.
  if exists (select 1 from public.vocab_book_payload(p_words) n group by n.word_key having count(*) > 1) then
    raise exception 'BOOK_DUPLICATE_WORD: a word is listed twice' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vocab_book:' || lower(btrim(p_name)), 0));

  v_diff := public.vocab_book_diff(p_name, p_words);
  v_book := (v_diff ->> 'bookId')::uuid;
  if v_book is null then
    insert into public.vocab_books (name, created_by) values (btrim(p_name), p_user_id) returning id into v_book;
  end if;

  delete from public.vocab_book_words w
   where w.book_id = v_book
     and not exists (select 1 from public.vocab_book_payload(p_words) n where n.word_key = w.word_key);

  insert into public.vocab_book_words as w (
    book_id, position, word, pos, level, ipa_us, ipa_uk, meaning, example, example_vi, collocations,
    synonyms, antonyms, family, tip, tests_count, tests, part, question_no)
  select v_book, n.position, n.word, n.pos, n.level, n.ipa_us, n.ipa_uk, n.meaning, n.example, n.example_vi,
         n.collocations, n.synonyms, n.antonyms, n.family, n.tip, n.tests_count, n.tests, n.part, n.question_no
    from public.vocab_book_payload(p_words) n
  on conflict (book_id, word_key) do update
     set position = excluded.position, word = excluded.word, pos = excluded.pos, level = excluded.level,
         ipa_us = excluded.ipa_us, ipa_uk = excluded.ipa_uk, meaning = excluded.meaning,
         example = excluded.example, example_vi = excluded.example_vi, collocations = excluded.collocations,
         synonyms = excluded.synonyms, antonyms = excluded.antonyms, family = excluded.family,
         tip = excluded.tip, tests_count = excluded.tests_count, tests = excluded.tests,
         part = excluded.part, question_no = excluded.question_no
   where w.position <> excluded.position or public.vocab_book_word_changed(w, excluded);
  get diagnostics v_written = row_count;

  update public.vocab_books b
     set word_count = jsonb_array_length(p_words), updated_at = clock_timestamp()
   where b.id = v_book
     and v_written + (v_diff ->> 'removed')::integer > 0;

  return v_diff || jsonb_build_object('bookId', v_book, 'created', v_diff ->> 'bookId' is null);
end;
$$;

-- Learnt = the student's card for that word has been rated at least once, whichever book it came from.
create or replace function public.vocab_book_list(p_student_id uuid)
returns table (id uuid, name text, word_count integer, learned_count integer, due_count integer)
language sql
stable
set search_path = ''
as $$
  with learned as materialized (
    select lower(btrim(c.word)) as word_key, c.due_at <= now() as due
      from public.vocab_cards c
     where c.student_id = p_student_id and c.reps > 0
  ), progress as (
    select w.book_id, count(*)::integer as learned_count, (count(*) filter (where l.due))::integer as due_count
      from learned l
      join public.vocab_book_words w on w.word_key = l.word_key
     group by w.book_id
  )
  select b.id, b.name, b.word_count, coalesce(p.learned_count, 0), coalesce(p.due_count, 0)
    from public.vocab_books b
    left join progress p on p.book_id = b.id
   where not b.is_hidden
   order by b.name;
$$;

-- Callers filter, order and page this through PostgREST; a hidden book returns no rows.
create or replace function public.vocab_book_words_for(p_student_id uuid, p_book_id uuid)
returns table (
  id uuid, "position" integer, word text, pos text, level text, ipa_us text, ipa_uk text, meaning text,
  example text, example_vi text, collocations text, synonyms text, antonyms text, family text, tip text,
  tests_count integer, tests text, part smallint, question_no smallint, learned boolean, due boolean)
language sql
stable
set search_path = ''
as $$
  select w.id, w.position, w.word, w.pos, w.level, w.ipa_us, w.ipa_uk, w.meaning, w.example, w.example_vi,
         w.collocations, w.synonyms, w.antonyms, w.family, w.tip, w.tests_count, w.tests, w.part, w.question_no,
         coalesce(c.reps > 0, false), coalesce(c.reps > 0 and c.due_at <= now(), false)
    from public.vocab_books b
    join public.vocab_book_words w on w.book_id = b.id
    left join public.vocab_cards c on c.student_id = p_student_id and lower(btrim(c.word)) = w.word_key
   where b.id = p_book_id and not b.is_hidden;
$$;

create or replace function public.vocab_book_due(p_student_id uuid, p_book_id uuid)
returns setof public.vocab_cards
language sql
stable
set search_path = ''
as $$
  select c.*
    from public.vocab_books b
    join public.vocab_book_words w on w.book_id = b.id
    join public.vocab_cards c on c.student_id = p_student_id and lower(btrim(c.word)) = w.word_key
   where b.id = p_book_id and not b.is_hidden and c.reps > 0 and c.due_at <= now();
$$;

alter table public.vocab_books enable row level security;
alter table public.vocab_book_words enable row level security;
revoke all on public.vocab_books, public.vocab_book_words from public, anon, authenticated;
grant select, insert, update, delete on public.vocab_books, public.vocab_book_words to service_role;

revoke all on function
  public.vocab_enforce_card_cap(),
  public.vocab_book_payload(jsonb),
  public.vocab_book_word_changed(public.vocab_book_words, public.vocab_book_words),
  public.vocab_book_diff(text, jsonb),
  public.vocab_book_apply(text, jsonb, uuid),
  public.vocab_book_list(uuid),
  public.vocab_book_words_for(uuid, uuid),
  public.vocab_book_due(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.vocab_book_payload(jsonb),
  public.vocab_book_word_changed(public.vocab_book_words, public.vocab_book_words),
  public.vocab_book_diff(text, jsonb),
  public.vocab_book_apply(text, jsonb, uuid),
  public.vocab_book_list(uuid),
  public.vocab_book_words_for(uuid, uuid),
  public.vocab_book_due(uuid, uuid)
  to service_role;
