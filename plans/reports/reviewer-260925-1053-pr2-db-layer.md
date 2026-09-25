# Adversarial DB-layer review — PR #2 (feat/practice-pivot)

Diff base `a3d6fbb` → HEAD `daf9c8a`. Scope: 5 migrations + changed `supabase/tests/*.sql`,
`supabase/seed.sql`, `supabase/config.toml`. Read-only review, no DB commands executed
(local stack is shared across reviewer sessions — see reviewer memory).

## Summary

The gỡ-chế-độ-thi + practice-pivot DB layer is solid. Migration ordering (cron unschedule →
trigger/function drop → child-before-parent table drop → flag backfill → function
refactor-in-place → old column drop) is correct and verified — every function that referenced
`is_published`/`practice_enabled`/the dropped tables was either dropped or rewritten **within
the same migration**, before the columns disappeared. No dangling references to dropped
functions/tables/columns found anywhere in `supabase/functions` or `src`. The `is_disabled`
backfill (`is_disabled = not practice_enabled`) does not expose any previously-hidden exam —
verified the logic by hand, no security regression there. RLS/GRANT posture on the three new
tables (`tags`, `exam_tags`, `dictation_attempts`) follows the established deny-all-unless-
explicit-grant pattern, consistent with the default-privileges lock in
`20260731090000_lock_default_privileges.sql`. SQL test suites are not vacuous — every file uses
SQLSTATE-checked `want_error`, and `dictation-attempts.sql` / `teacher-student-activity.sql`
include self-check "PROBE" assertions proving the harness itself catches failures.

Two real gaps found, both Medium/Low, neither currently exploitable given the actual call
graph (only `service_role` Edge Functions write to the affected tables, and those Edge
Functions validate correctly) — but both are DB-level invariants the schema doesn't itself
enforce, which is worth fixing so a *future* bug in a different write path can't silently
corrupt data.

## Findings

### Medium — `dictation_attempts` has no composite FK tying `group_id` to `exam_id`
**File:** `supabase/migrations/20260927090000_dictation_attempts.sql:44-67`

The table has `exam_id references exams(id) on delete restrict` and
`group_id references question_groups(id) on delete cascade` as two independent FKs, but
nothing enforces that the referenced `question_groups` row's own `exam_id` actually equals
`dictation_attempts.exam_id`. Nothing in the schema stops a row where `group_id` belongs to
a *different* exam than `exam_id` says.

Today this is safe only because `dictation-submit/index.ts` does the cross-check itself
(`select ... from question_groups where id = groupId and exam_id = examId`) before insert —
verified by reading the function. But it's the only writer that does this; the DB itself has
no opinion. A bug in a future admin script, a manual `service_role` fix, or a second write path
added later (all of which would still pass every existing CHECK/RLS test in
`dictation-attempts.sql`) could insert a mismatched row. `dictation_history_page`
(`20260928090000_teacher_student_activity.sql:171-183`) joins `question_groups g on g.id =
da.group_id` and returns `g.part`/`g.order_index` alongside `da.exam_id`/`e.title` — a
mismatched row would show the teacher a wrong Part/order badge next to the exam title (data
integrity bug in the GV UI, not an answer/transcript leak — the page's own test confirms it
doesn't return `marked_text`/`answers`).

**Fix:** add a unique constraint on `question_groups (id, exam_id)` (trivially satisfiable
since `id` is already PK) and a composite FK from `dictation_attempts (group_id, exam_id)` to
it:
```sql
alter table question_groups add constraint question_groups_id_exam_uniq unique (id, exam_id);
alter table dictation_attempts
  add constraint dictation_attempts_group_exam_fk
  foreign key (group_id, exam_id) references question_groups (id, exam_id);
```
Confidence: High (verified by reading the full migration and the test file — no such
constraint exists, and the only enforcement is application-level in one Edge Function).

### Low — `practice_hub_page` doesn't clamp `p_limit` against ≤ 0
**File:** `supabase/migrations/20260925090000_exam_tags_and_hub_page.sql:181-182`

```sql
limit least(coalesce(p_limit, 20), 50)
offset greatest(coalesce(p_offset, 0), 0);
```
`p_offset` is floored at 0 via `greatest`, but `p_limit` only has an upper clamp
(`least(...,50)`) — a negative `p_limit` (e.g. `-5`) reaches Postgres unclamped and raises a
raw `LIMIT must not be negative` error instead of failing gracefully. Currently unreachable:
the only caller, `practice-hub/index.ts:108-114`, always passes the hardcoded constant
`PAGE_SIZE = 20`, never a user-supplied value, and the function is `revoke all ... grant
execute ... to service_role` only (verified — no `authenticated`/`anon` grant), so nothing
outside that one Edge Function can call it. Still, cheap defense-in-depth:
`greatest(least(coalesce(p_limit, 20), 50), 1)`. Confidence: High on the code reading, the
"currently unreachable" framing follows from the grant + caller check I did.

### Low — `duration_seconds` CHECK is scope-flat, not scope-scoped
**File:** `supabase/migrations/20260926090000_practice_duration.sql:38-39`

`check (duration_seconds between 0 and 10800)` applies the same ceiling to both `scope='full'`
(documented cap 7200s) and `scope='part'` (documented cap 10800s). The 7200 cap for full tests
is enforced only inside `grade_practice_attempt`'s `least(...)` expression
(`20260926090000...sql:266-273`), not by a DB constraint — mirroring how
`self_timer_seconds between 60 and 10800` (pre-existing, `20260805180000`) was already scope-
flat before this PR. Not a regression this PR introduces, and not reachable by any writer other
than the vetted RPC today (service_role only), but worth naming: the schema's own guarantee is
looser than the documented invariant (CLAUDE.md §3, full test = 7200 fixed). A
`practice_duration_scope_cap` CHECK referencing `scope` would close it if this table ever gets
a second writer.

### Informational — `tags` table is genuinely global, any `authenticated` can read/insert into it
**File:** `supabase/migrations/20260925090000_exam_tags_and_hub_page.sql:68-69`

`create policy "GV doc/them tag" on public.tags for all to authenticated using (true) with
check (true);` combined with `grant select, insert on public.tags to authenticated` (no
update/delete grant) means any teacher account can see and add to every other teacher's tag
namespace, but cannot modify or delete existing tags (grant doesn't include those verbs, so the
`for all` policy is moot for UPDATE/DELETE regardless of `using(true)`). This is explicitly the
documented design ("Tag toàn cục, không created_by — một GV", CLAUDE.md §1: single-teacher
app; the second GV account in tests/seed is dev-only). Not flagging as a bug — the project's
own threat model is one teacher — but noting it in case that assumption is ever revisited, since
`exam_tags` (the assignment table) correctly *does* scope by `created_by` while `tags` itself
does not.

## Verified OK (no issues)

- **Migration ordering / dependency safety**: cron unschedule → trigger+function drop →
  remaining thi-mode functions drop → child-before-parent table drop
  (`attempt_answers → exam_attempts → exam_links`) → `is_disabled` add+backfill → in-place
  function rewrites (`edit_exam_group`, `practice_start_attempt`, `practice_dashboard_overview`)
  → old column drop. All functions referencing `is_published`/`practice_enabled` were rewritten
  or dropped in the same transaction, before the columns vanished — confirmed by grepping every
  occurrence of both column names across `supabase/migrations/*.sql`.
- **No dangling references**: grepped `supabase/functions` and `src` for every dropped
  function/table name (`grade_expired_attempts`, `join_exam_link`, `exam_attempts`,
  `attempt_answers`, `exam_links`, `is_published`, `practice_enabled`) — all hits are historical
  comments, zero live calls. `dev-skip-listening`/`start-attempt`/`sync-answers`/`submit-attempt`/
  `start-listening`/`report-stall`/`get-result`/`join-exam` function directories are fully
  removed (not just their `config.toml` entries), so nothing defaults to an unexpected
  `verify_jwt` state.
- **`is_disabled` backfill correctness**: `update exams set is_disabled = not practice_enabled`
  — an exam that was `practice_enabled=false` (regardless of `is_published`) becomes
  `is_disabled=true` (stays hidden); nothing that was hidden from students before becomes
  visible after. No security regression.
- **RLS/GRANT on new tables** (`tags`, `exam_tags`, `dictation_attempts`): all three
  `enable row level security`; `dictation_attempts` has zero policies (deny-all, same posture
  as `practice_attempts`/`practice_answers`) and only `service_role` is granted anything;
  `exam_tags` policy correctly scopes by `exists (... exams e where e.id = exam_id and
  e.created_by = auth.uid())` on both `USING` and `WITH CHECK` — tested both directions in
  `exam-tags-and-hub-page.sql` (A can't insert/delete on B's exam_tags; B's delete on A's rows
  matches 0 rows under RLS, verified by reset-role recount, not by trusting "no error").
  `schema-invariants.sql` allow-lists were updated correctly (8 tables checked for deny-all, 8
  functions on the `authenticated` EXECUTE allow-list, both with negative "anon gets nothing"
  and positive "grant is actually visible" counter-assertions).
- **`SECURITY DEFINER` hardening**: every new/modified function in scope
  (`edit_exam_group`, `practice_start_attempt`, `practice_hub_page`, `grade_practice_attempt`,
  `practice_history_page`, `practice_student_exams`, `dictation_history_page`,
  `practice_dashboard_overview`) sets `search_path = ''` and has an explicit
  `revoke all ... from public, anon, authenticated` before its one explicit grant. Given
  `alter default privileges ... revoke all on functions from anon, authenticated, service_role`
  is already locked repo-wide, there's no path for an ungranted role to get EXECUTE by
  omission.
- **`practice_hub_page` ILIKE escaping**: backslash escaped before `%`/`_`
  (`replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')`), correct order (double-escaping
  the literal backslash first avoids re-escaping the escape characters just inserted) —
  verified against the literal/decoy test pairs (`A%B` vs `AxyzB`, `C_D` vs `CqD`) in
  `exam-tags-and-hub-page.sql:214-239`, both directions tested (matches the literal, does not
  match the wildcard-expanded decoy).
- **`is_disabled` gate on new attempts (NEVER #8)**: `practice_start_attempt` checks
  `not found or v_exam.is_disabled` before any insert — both migrations in scope (`...090000`
  and `...duration`) keep this gate identical, and `practice-mode.sql` tests it (B1/B2) plus the
  "independent of `is_published`" case (B3) that no longer applies post-pivot (correctly
  updated, not just deleted).
- **`started_at` immutability on resume (phase 03)**: the `ON CONFLICT ... DO UPDATE` clause in
  the new `practice_start_attempt` no longer touches `started_at` (only
  `self_timer_seconds`/nothing), unlike the pre-pivot version which reset it to `now()` on every
  resume. Verified directly in the migration diff and via test B9/B10 (backdate `started_at`,
  call `start` again, assert the id is reused **and** `started_at` is unchanged).
- **`duration_seconds` clamp**: triple-`least` of client value, actual `now() - started_at`
  elapsed time, and scope cap — thoroughly tested (C6: negative→0, C7: over-cap-with-large-
  elapsed→cap, C8: elapsed-smaller-than-both→elapsed, C9: idempotent resubmit keeps the first
  computed value). This is exactly the four-way clamp matrix that needs testing and all four
  branches are covered.
- **NEVER #9 (score_conversion) preserved**: missing `score_conversion` row still `raise
  exception SCORE_TABLE_MISSING` rather than defaulting to NULL/0; `scaled_listening/
  scaled_reading/total_score` still gated to `scope='full'` only via the pre-existing
  `practice_scaled_only_for_full` CHECK (unchanged by this PR, confirmed still present).
- **Concurrency**: `grade_practice_attempt` still opens with `select ... for update`, so a
  double-submit race is serialized — second caller unblocks after the first commits and its
  `select into` reads the post-commit row (`submitted_at is not null`), returning the cached
  idempotent result rather than re-grading. Not changed by this PR but re-verified it still
  holds with the new `p_duration_seconds` parameter threaded through.
- **CHECK constraints vs. existing prod data**: `duration_seconds` added nullable (no default,
  no NOT NULL), so in-progress rows get `NULL` (passes CHECK — Postgres treats NULL as
  constraint-satisfied) and only submitted rows get backfilled via the `UPDATE ... WHERE
  submitted_at IS NOT NULL` — no migration-abort risk on existing data. `dictation_attempts` is
  a brand-new table, nothing to violate.
- **Test suites are not vacuous**: `dictation-attempts.sql` and `teacher-student-activity.sql`
  both end with a PROBE self-check (`want(false, 'PROBE-want')` /
  `want_error($$select 1$$, 'PROBE-error', ...)` asserted to actually register as FAIL) proving
  the harness itself would catch a real failure — a pattern worth keeping.

## Unverified / out of live-execution scope

- Did not run any SQL against the local stack (shared across concurrent reviewer sessions —
  per my own standing memory for this repo). All findings are from static reading of the
  migrations, the Edge Functions that call them, and the test files.
- Did not check whether `practice_history_page`/`practice_student_exams`/`dictation_history_page`
  are called by the teacher frontend with attacker-influenceable `p_limit`/`p_offset` beyond a
  quick grep of the four call sites (`use-practice-stats.ts`, `use-student-activity.ts`,
  `student-dictation-tab.tsx`, `student-practice-tab.tsx`) — didn't read those files in full;
  low priority since these three RPCs are gated by teacher-ownership (`created_by = auth.uid()`)
  and only affect the calling teacher's own view of their own data.

## Files read (full or diff)

- `supabase/migrations/20260924090000_remove_exam_mode.sql` (full)
- `supabase/migrations/20260925090000_exam_tags_and_hub_page.sql` (full)
- `supabase/migrations/20260926090000_practice_duration.sql` (full)
- `supabase/migrations/20260927090000_dictation_attempts.sql` (full)
- `supabase/migrations/20260928090000_teacher_student_activity.sql` (full)
- `supabase/migrations/20260805180000_practice_mode.sql`,
  `20260806200000_practice_multi_part.sql`, `20260731090000_lock_default_privileges.sql`
  (context, pre-existing)
- `supabase/tests/exam-tags-and-hub-page.sql`, `dictation-attempts.sql`,
  `teacher-student-activity.sql` (full, new files)
- `supabase/tests/schema-invariants.sql`, `rls-teacher-policies.sql`, `practice-mode.sql`,
  `edit-exam-group.sql`, `practice-dashboard-stats.sql` (diff vs `a3d6fbb`)
- `supabase/seed.sql`, `supabase/config.toml` (diff vs `a3d6fbb`)
- `supabase/functions/practice-hub/index.ts`, `practice-submit/index.ts`,
  `practice-start/index.ts`, `dictation-submit/index.ts`, `practice-exam/index.ts`,
  `practice-exam/answers-action.ts`, `score-conversion/index.ts` (full, for call-graph
  verification of the DB findings above)
