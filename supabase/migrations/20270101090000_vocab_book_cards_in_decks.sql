-- Lets a student file shared-book words into their own decks; those cards stay read-only 'book' cards.

alter table public.vocab_cards drop constraint vocab_cards_book_has_no_source;
alter table public.vocab_cards add constraint vocab_cards_book_has_no_source check (
  source_kind <> 'book' or (exam_id is null and group_id is null and question_id is null));

-- An unlearnt book card exists only because of its deck: without one it would be due forever, listed nowhere.
create or replace function public.vocab_drop_unfiled_book_card()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.vocab_cards
   where id = new.id and source_kind = 'book' and deck_id is null and reps = 0;
  return null;
end;
$$;

create trigger vocab_cards_drop_unfiled_book_card
  after update of deck_id on public.vocab_cards
  for each row when (new.source_kind = 'book' and new.deck_id is null and new.reps = 0)
  execute function public.vocab_drop_unfiled_book_card();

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
     and (c.source_kind <> 'book' or c.deck_id is not null)
   group by c.deck_id;
$$;

-- One word = one card: a word that already has a card only moves deck, keeping its content and schedule.
create or replace function public.vocab_book_add_to_deck(p_student_id uuid, p_deck_id uuid, p_word_ids uuid[])
returns integer
language sql
set search_path = ''
as $$
  with filed as (
    insert into public.vocab_cards (student_id, deck_id, source_kind, word, meaning, context_sentence)
    select distinct on (w.word_key) p_student_id, p_deck_id, 'book', w.word, w.meaning, left(w.example, 300)
      from public.vocab_book_words w
      join public.vocab_books b on b.id = w.book_id
     where w.id = any (p_word_ids) and not b.is_hidden
     order by w.word_key, b.name desc
    on conflict (student_id, lower(btrim(word))) do update
       set deck_id = excluded.deck_id, updated_at = now()
    returning 1
  )
  select count(*)::integer from filed;
$$;

drop function public.vocab_book_words_for(uuid, uuid);
create function public.vocab_book_words_for(p_student_id uuid, p_book_id uuid)
returns table (
  id uuid, "position" integer, word text, pos text, level text, ipa_us text, ipa_uk text, meaning text,
  example text, example_vi text, collocations text, synonyms text, antonyms text, family text, tip text,
  tests_count integer, tests text, part smallint, question_no smallint, learned boolean, due boolean, deck_id uuid)
language sql
stable
set search_path = ''
as $$
  select w.id, w.position, w.word, w.pos, w.level, w.ipa_us, w.ipa_uk, w.meaning, w.example, w.example_vi,
         w.collocations, w.synonyms, w.antonyms, w.family, w.tip, w.tests_count, w.tests, w.part, w.question_no,
         coalesce(c.reps > 0, false), coalesce(c.reps > 0 and c.due_at <= now(), false), c.deck_id
    from public.vocab_books b
    join public.vocab_book_words w on w.book_id = b.id
    left join public.vocab_cards c on c.student_id = p_student_id and lower(btrim(c.word)) = w.word_key
   where b.id = p_book_id and not b.is_hidden;
$$;

revoke all on function
  public.vocab_drop_unfiled_book_card(),
  public.vocab_book_add_to_deck(uuid, uuid, uuid[]),
  public.vocab_book_words_for(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.vocab_book_add_to_deck(uuid, uuid, uuid[]),
  public.vocab_book_words_for(uuid, uuid)
  to service_role;
