# Review: byetoeic wave 2 backend (after 37fdc4e)

Scope: migrations 120000-150000, practice-study, practice-exam wrong, practice-history list, practice-hub, dictation-segments exam-progress, vocab (stats/export/filter), student-home, delete-exam. Read-only review; code read, plus a local deno smoke of exceljs (formula strings stay string cells, 1000 rows = 12 KB, rss ~96 MB).

## Critical
None.

## Important
1. student-home hard-fails when the new RPC is missing. `student-home/index.ts:30-36` + `home-progress.ts:6` throw on `student_home_progress` error, so the whole home page 500s if functions are deployed before `db push` (or if the RPC errors). practice-hub/vocab treat their new reads as soft decoration; this one does not. Fix: catch in loadHomeProgress, return null and log; client already needs a null-progress path. Deploy order (db push first) is mandatory otherwise.
2. dictation_exam_progress counts differently from the list it links to. `20261224140000...sql:35-37` filters `transcript is not null` only; `dictation_segments_page` also requires `audio_url is not null` (merged CTE). Exam with transcript-only groups: total/done inflated and `next_group_id` may point to a group absent from the segments list / unplayable. Fix: add `and g.audio_url is not null` (verify dictation-start's group filter matches too).

## Minor
3. practice-study `study-input.ts:parseElapsed` accepts any finite number; `Math.round(1e12)` goes to an integer param -> 22003 -> 500 instead of clamp. Clamp in TS to [0,900] before RPC.
4. study_check_group can re-check an already answered group repeatedly (by design, overwrites answer) and each call appends a `study_checks` row with full question_count, so goals/streak/"questions today" can be inflated by self-spam. Self-only effect, no cross-student impact; consider counting only first check per (session, group) or dedupe in home progress.
5. practice-hub `visibleExamIds` capped 1000 silently; `totalAll = visibleExamIds.length`, and on read error becomes 0 (looks like "no exams"). Return `totalAll: null` on failure; use a count query if >1000 exams ever. Tags fallback (`practice-hub/index.ts:~103`) ignores `listeningOnly` and lists tags with zero visible exams (tag names only, no content).
6. dictation-segments now rejects any `action` other than undefined/'page' with 400; any caller sending `action: null` breaks. Verified in-repo client? only checked by contract script; low risk.
7. vocab `sort=az` orders by DB collation, not Vietnamese-aware; cosmetic.
8. Untracked `supabase/functions/deno.lock` (19 KB, pins exceljs 4.4.0). Decide: commit (reproducible deploy) or gitignore; currently left dangling so `git add -A` would pick it up unnoticed.
9. exceljs under Supabase Edge (boot time, bundle size) only smoke-tested on local Deno, not on the edge runtime. Verify `supabase functions deploy vocab` succeeds and cold start of other vocab actions is not noticeably slower (all vocab actions share one bundle).
10. `study_check_group` keys compare `q.id::text = a.key`; uppercase UUID keys give 400 BAD_SCOPE. Harmless.
11. practice-history `studySessions` fixed `.limit(200)` no pagination; fine for now.

## Verified OK (code read)
- practice-study: resolveIdentity before anything; studentId never from body; examId gate `is_disabled=false` for ALL actions incl. reset/progress (index.ts); RPC `study_start_session` and `study_check_group` re-check is_disabled (defense in depth); session ownership checked in TS and in RPC (student_id + exam_id match, closed_at null).
- start payload from `fetchExamForClient` (SAFE columns) + `assertNoSecretsInPayload`; check returns answers/explanation/transcript only for the checked group, only after answers submitted for every question of that group (exact key set, valid options, Part 2 A-C).
- Study never writes practice_attempts/practice_answers (only study_* tables); delete-exam blocks 409 on study_sessions; FKs restrict/cascade consistent.
- All new RPCs: security definer, `set search_path = ''`, fully-qualified names, revoke from public/anon/authenticated, execute to service_role only; internal `study_recount_sessions` revoked from everyone. New tables RLS on with no policies, grants service_role only; schema-invariants updated (14 deny-all).
- Scoring: no correct*5; study is_correct computed server-side from questions.correct_answer; wrong list recomputed against CURRENT answer; student_wrong_questions ignores null/unanswered (selected NOT NULL).
- practice-exam wrong: identity + is_disabled gate, filtered to student's wrong ids only, assertNoSecrets intentionally skipped (documented).
- History/vocab not gated by is_disabled (list-action sessions, vocab index) as required; hidden-exam title still shown in history only.
- dictation exam-progress: gate via `e.is_disabled=false` inside RPC, examIds validated UUID, deduped, <= 50, payload keys allowlisted, no transcript/template returned.
- vocab filter: q goes through escapeLike + quoted PostgREST or() value (comma/paren/quote safe); status/sort/examId/deck whitelisted or UUID-validated; student_id always `.eq` from token; page parsed.
- Export: same filter as list, capped 1000 (= per-student card cap), plain string cells (smoke: "=1+1" read back as type String), dates shifted to Asia/Saigon day, CORS headers present, deck/exam names only from student's own data.
- Timezone: student_home_progress and vocab_stats use `at time zone 'Asia/Saigon'`, future rows excluded via <= p_now, vocab_stats status buckets mutually exclusive and consistent with TS `statusOf`; streak island logic correct (current streak survives until end of tomorrow-gap day).
- vocab review event insert best-effort (cannot fail the review). Backfill of vocab_review_events one-shot, non-idempotent but migration runs once.
- Migration ordering: timestamps monotonic after 110000; no cross-migration dependency problems (vocab_cards pre-exists).
- config.toml registers practice-study verify_jwt=false like siblings.

## Not run
SQL tests (supabase/tests/*.sql) and verify:* scripts not executed here (no local stack check); run `npm run verify:all` locally before merge.

## Unresolved questions
- Does the client tolerate `progress: null` in student-home if finding 1 is applied?
- Should deno.lock be committed?
