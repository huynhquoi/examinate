# Review: đợt C (từ vựng, lịch hoạt động, ghi chú)

Scope: uncommitted changes on `feat/tu-vung-lich-ghi-chu-hoc-vien`. Read-only.

**Score: 9/10. Critical 0, High 0, Medium 0, Low 4.**

## Checks
- `npx tsc -b`: clean. `npx eslint src scripts`: 0 errors, 4 warnings in shared components outside this diff (functions dir is eslint-ignored).
- `scripts/verify-calendar-weeks.ts`: pass. `git diff --check`: clean.
- SQL tests, function tests, browser: not run (read; another agent runs the suite).

## Access (rechecked from SQL)
- Three RPCs call `can_view_student() is not true` before reading; `security definer`, empty `search_path`, execute only for `authenticated`. Null or unknown id refused.
- `student_notes`: RLS on, anon/authenticated revoked, column grants only `insert(student_id, content)` and `update(content)`. `author_id`, `student_id`, timestamps not forgeable or movable. Policies require visibility, plus authorship for write.
- Vocab overview returns counts only, no card text. Rating is logged from the server-validated value on all three `finishReview` paths.

## Latest edits
Note kept while edited after remote delete, save awaiting refetch, stale-list banner, separate hover state, Home/End, config move: no correctness problem found.

## Findings (Low)
1. `supabase/migrations/20270109090000_student_vocab_calendar_notes.sql:51-57`: only the author can edit/delete. Teacher writes a wrong or sensitive note, then leaves the class or the account is deleted (`author_id` null): nobody, admin included, can remove it in the app; only deleting the student does. Matches the plan; confirm it is intended.
2. `src/features/teacher/student-detail/student-notes.tsx:71-78`, `:47`: keyboard user confirms delete, the `li` unmounts and focus drops to `body`. Submit on "Ghi chú mới" is also disabled while saving, which drops focus in browsers that blur disabled controls. Fix: move focus to the new-note textarea or card heading.
3. `student-notes.tsx:92`, `:104`: every note has the same accessible names "Sửa ghi chú"/"Xoá ghi chú"; a screen reader's button list cannot tell them apart. Fix: add the note's time (and author) to the label.
4. `activity-calendar.tsx:8`, `:56`: at 375px cells are about 19px with 4px gap (computed, not measured), under the 24px target size of WCAG 2.5.8. Touch users can tap the neighbouring day. Keyboard path is fine.

## Unresolved
- Finding 1: should an admin be able to delete any note?

## Status
**DONE**
Summary: no security or correctness defect; four minor accessibility/design points.
Concerns: DB and browser behaviour not verified by this review.
