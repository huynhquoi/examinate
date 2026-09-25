# Code Review — PR #2, TEACHER frontend + tooling/config

Adversarial, read-only review. Diff base `a3d6fbb` → HEAD `daf9c8a` (branch `feat/practice-pivot`).
No DB-mutating commands run (shared local Supabase stack — static reading + `git diff` only).

## Scope

- `src/routes/teacher/**`, `src/features/teacher/**`
- `scripts/**` changed, `package.json`, `public/theme-init.js`, `src/lib/theme/*`,
  `src/lib/supabase-client.ts`, `supabase/config.toml`
- Read CLAUDE.md §2/§4/§5/§7/§9 first as spec.

## Overall Assessment

Clean, disciplined pivot. Direct DB access from the teacher client is limited to
`exams`/`students`/`tags`/`exam_tags` — matches RLS grants I read in
`20260925090000_exam_tags_and_hub_page.sql` (deny-all to `anon` on both new tables,
`authenticated`-only). No teacher code touches `questions`/`question_groups` via
PostgREST. `QueryClientProvider` is scoped to the lazy `/teacher` subtree
(`teacher-app.tsx`), confirmed by grep — no leak into student bundle. `service_role`
usage stays in edge functions / node scripts (never `VITE_`-prefixed). Confirmation UX
for the dangerous direction (re-enabling a hidden exam) matches CLAUDE.md §9 exactly.
Every `package.json` script points at a file that exists; no orphaned verify scripts.
`Radix asChild` + frozen `button.tsx` handled correctly everywhere (`buttonVariants`
applied directly to triggers, never `<Button asChild>`).

Two real, verified bugs found (one functional regression, one client/server validation
gap), plus a handful of low-severity doc-rot leftovers from the exam-mode removal.

## Critical Issues

None found.

## High Priority

None found.

## Medium Priority

**M1 — Breadcrumb dynamic label never set on the two new attempt-detail pages (functional regression).**
`src/routes/teacher/teacher-practice-attempt.tsx` and `teacher-dictation-attempt.tsx`
never call `useBreadcrumbLabel`. Their breadcrumb pattern in
`src/routes/teacher/teacher-breadcrumbs.ts:33-48`
(`['Học sinh'(to), dynamic, 'Lượt luyện tập'/'Lượt dictation']`) has one `dynamic` slot,
which by the established convention (matches `student-detail.tsx:33`,
`edit-exam.tsx:30`) is meant to be the student's name. `BreadcrumbLabelProvider`
(`src/components/app-shell/breadcrumb-label-context.tsx:39-44`) clears the label to
`null` on unmount, and neither of the two new pages ever sets a new one. Result: every
visit to `/teacher/students/:id/practice/:attemptId` or `.../dictation/:attemptId`
shows the breadcrumb as `Học sinh / … / Lượt luyện tập` — the `…` placeholder never
resolves, deterministically, on every load.
`scripts/verify-breadcrumbs.ts` doesn't catch this because it feeds `dynamicLabel`
in directly as a pure-function argument (lines ~70-88) rather than exercising the real
page component's effect — so the guard is checking `resolveBreadcrumbs()` logic, not
whether callers actually call `useBreadcrumbLabel`.
**Fix:** add e.g. `useBreadcrumbLabel(detail.data ? studentName : undefined)` in both
pages — but `detail.data` (the `PracticeResult`/`DictationAttemptDetail` payload) may
not carry the student's name today, so the simplest fix is probably to also fetch/pass
the student name from `useStudents()` (already used by the parent list) the same way
`student-detail.tsx` does, or thread it via route state.
Confidence: High (read both files fully, confirmed absence; traced the context's reset-on-unmount effect and the breadcrumb table's single dynamic slot).

**M2 — Dictation template: client validation doesn't mirror server's "must have at least one mark" rule.**
`src/features/teacher/edit/components/dictation-template-field.tsx:31-40` only runs
`validateTemplate()` (bracket balance / no nesting / no empty `[]`) and separately
computes `markCount = countMarks(value)`, but never turns `markCount === 0` into a
warning — it's rendered as neutral text ("Đã đánh dấu 0 ô.") when `trimmed !== ''` and
`issues.length === 0`. Server-side, `validateDictationTemplate` in
`supabase/functions/edit-exam/validate-group-edit.ts:104-112` explicitly rejects that
same case ("Mẫu đục lỗ chưa đánh dấu từ nào…"). So a teacher can type plain text with
no `[ ]` markers into the field, see no error indication, click Save, and get a
red banner error only then — via `unwrapFunctionResponse` surfacing
`body.message` (`src/features/teacher/unwrap-function-response.ts:19`,
joined with `\n` from `save-group-action.ts:97-100`, which won't render as line
breaks in the plain `<p>` in `edit-exam.tsx:115-119` — minor secondary nit).
**Fix:** add the same "markCount===0 when non-empty" check to the client validator (or
export/reuse the exact predicate from `validateDictationTemplate` so client and
server can never drift again) — the file's own doc comment already states this
"gợi ý sớm" intent, this is the one rule that fell through.
Confidence: High (read both the client field and the server validator function
side-by-side; confirmed the asymmetry).

**M3 — New paginated history tables flash to a blank "Đang tải…" state on every page change.**
`use-student-activity.ts`'s `usePracticeHistoryPage`/`useDictationHistoryPage` change
`queryKey` on `page`, and no query anywhere in the codebase sets
`placeholderData`/`keepPreviousData` (`grep -rn "keepPreviousData|placeholderData" src/`
→ zero hits). In TanStack Query v5 default behavior, changing the key drops `data` and
flips back to `isPending`. `student-practice-tab.tsx:54` and `student-dictation-tab.tsx:23`
both gate the whole table+pagination block behind `history.data && ...`, so clicking a
page number in `NumericPagination` unmounts the table, shows "Đang tải…", then remounts
— losing scroll position each time. Not a data-correctness bug, but a real, reproducible
UX regression on a brand-new feature (phase 05). Consistent with `practice_hub_page`'s
existing pattern elsewhere in the app (not a novel deviation), so this may be an
accepted trade-off rather than an oversight — flagging since the task asked specifically
about pagination behavior.
**Fix:** `placeholderData: keepPreviousData` (TanStack Query v5) on both hooks, or hide
only the table rows (not the whole block) behind a `isFetching` dim rather than
`isPending`.
Confidence: Medium-High (verified no `keepPreviousData` used anywhere and traced the
conditional render; did not execute in a browser to observe the actual flicker).

## Low Priority

- **`theme-preference-store.ts:135`** — stale doc comment `"CHƯA áp luật isExamRoute"`
  referencing the now-deleted `isExamRoute()` function (confirmed removed via
  `git diff`, confirmed zero other references via grep). Harmless but confusing to a
  future reader.
- **`delete-exam-button.tsx:2`** — comment says "Cùng nếp xác nhận hai bước như
  `PublishToggle`" — `PublishToggle` was renamed/replaced by `ExamVisibilityToggle`
  in this same PR; the comment wasn't updated.
- **`student-row.tsx:73`** — delete confirmation uses a bare `window.confirm()`,
  inconsistent with the styled inline confirm-card pattern used by
  `DeleteExamButton`/`ExamVisibilityToggle` elsewhere in the same PR for equally
  destructive actions. Not a bug (message text is correct: "Xoá học sinh sẽ xoá toàn
  bộ lịch sử luyện tập của em này."), just a style inconsistency worth a follow-up if
  visual consistency matters here.
- **`practice_history_page`/`dictation_history_page`** (`supabase/migrations/20260928090000...sql`)
  compute `total_count` via `count(*) over()`, which is only present on returned rows.
  If `offset` ever exceeds the actual match count, zero rows come back and the client
  fallback `rows[0]?.total_count ?? 0` under-reports total as 0. In the current UI this
  is unreachable through normal navigation — `NumericPagination` bounds `page` by the
  `total` from the previous successful fetch — so this is a latent inconsistency, not
  an active bug; flagging only because it mirrors a pattern (`practice_hub_page`) that
  has the same latent gap.

## Edge Cases Found

(See M1–M3 above; also checked and ruled out:)
- Studio-owned tag combobox duplicate-create race: handled correctly —
  `useCreateTag` catches Postgres `23505` (case-insensitive unique index
  `tags_name_ci_uniq`), refetches, and returns the existing tag instead of erroring.
  DB `char_length(name) between 1 and 40` matches the client `maxLength={40}`.
- `ExamRow`/`ExamTagEditor` Popover/DropdownMenu triggers: correctly use
  `buttonVariants` directly, never `<Button asChild>` (matches the frozen-`button.tsx`
  memory note) — confirmed for both the tag-editor Popover and the row's 3-dot
  DropdownMenu.
- `ExamVisibilityToggle`: confirmation gate is correctly on the "show" direction only
  (CLAUDE.md §9 requirement), state can be lifted to a parent (`exam-row.tsx`'s
  dropdown-menu-triggered flow) without losing the confirm/cancel logic.
- `useSetExamDisabled`/tag mutations: all invalidate the right query keys
  (`EXAMS_KEY` + the specific `exam-tags`/`tags` key as appropriate) — no stale exam
  list or tag chips after a mutation.
- `student_id` FK on `practice_attempts` changed from `restrict`→`cascade` (schema
  change accompanying this PR): the delete-student UI (`student-row.tsx`) was updated
  in lockstep with a confirm dialog warning about cascading history loss — consistent,
  no orphaned "can't delete, has attempts" dead code left behind.
  `use-students.ts`'s old FK-violation (`23503`) error-translation branch was removed
  in the same commit as the schema change — no dead error-handling path left.
- Ownership error translation (`translateOwnershipError` in `use-practice-stats.ts`)
  is reused consistently by all three new RPC hooks in `use-student-activity.ts` —
  same "not yours"/"not authenticated" translation, no duplicated logic.
- `teacher-attempt-detail` gate (edge function, technically out of strict scope but
  traced because the teacher pages call it): reads `studentId` from the attempt row
  itself, not from the request body, and checks `students.created_by = auth.uid()`
  before returning anything — matches CLAUDE.md §2 NEVER #7 and §8 item 3. `verify_jwt`
  left at its function-level default (`true`) in `supabase/config.toml` — no accidental
  `verify_jwt = false` on a JWT-gated function.
- Grepped the whole `src/`/`scripts/`/`package.json` for leftover references to removed
  exam-mode entities (`exam_links`, `exam_attempts`, `attempt_answers`, `is_published`,
  `practice_enabled`, `review_unlocked_at`, `listening_started_at`, `'/t/'`, `'/j/'`,
  `take-exam`, `PublishToggle`, `useAttempts`, `useExamLinks`): all remaining hits are
  either doc-comments explaining what was removed and why (`delete-exam.ts`,
  `verify-delete-exam.ts`, `exam-fixtures.ts`, `grading-fixtures.ts`,
  `verify-edit-exam.ts`) or the one stale comment noted above — no live code paths
  reference dropped tables/columns/routes.
- `delete-exam.ts` CLI and `delete-exam` edge function: same ordering (media before
  DB row, media-deletion-failure aborts before touching DB), same restrict-on-attempts
  logic, matches `verify-delete-exam.ts`'s non-vacuous assertions (both success and
  409/blocked paths, with "ĐỐI CHỨNG" counter-checks before trusting each assertion).
- No script in `package.json` references a deleted file; no `scripts/*.ts` file is
  orphaned (unreferenced by `package.json`).
- `.gitignore`: no diff in this PR (not touched).

## Positive Observations

- The exam-mode → practice-mode pivot's frontend/tooling half is thorough — file-level
  comments consistently explain *why* something was removed/changed, which made
  cross-referencing against CLAUDE.md fast and made the "did they leave dead code
  behind" sweep come back almost clean.
- Server-side validation exists as a real second gate everywhere client-side
  validation exists (`validateGroupEdit`, `validateDictationTemplate`,
  `save-group-action.ts`'s exam-scoped media path check) — the one gap found (M2) is
  an incompleteness in the client mirror, not an absent server check.
- New verify scripts (`verify-delete-exam.ts`, `verify-teacher-attempt-detail.ts`,
  `verify-client-key-lockdown.ts` additions for `tags`/`exam_tags`) are non-vacuous:
  they assert both the "should succeed" and "should be denied" paths, and several
  include an explicit self-check ("ĐỐI CHỨNG") that the assertion itself would catch
  a wrong implementation before trusting the real case.

## Recommended Actions

1. Fix M1 — wire a real dynamic breadcrumb label into the two attempt-detail pages
   (or intentionally drop the `dynamic` crumb from those two patterns in
   `teacher-breadcrumbs.ts` if showing the name there isn't actually wanted).
2. Fix M2 — add the "at least one mark if non-empty" check to
   `dictation-template-field.tsx`'s client-side validation so Save never surprises
   the teacher with a rule the UI didn't warn about.
3. Consider M3 — `keepPreviousData` on the two new paginated hooks; low effort given
   TanStack Query v5's built-in support.
4. Low-priority comment cleanups (theme-preference-store.ts:135, delete-exam-button.tsx:2)
   whenever convenient — not urgent.

## Metrics

- Files reviewed in full: ~35 (all touched files under
  `src/routes/teacher`, `src/features/teacher/**`, plus `src/lib/supabase-client.ts`,
  `src/lib/theme/*`, `public/theme-init.js`, `package.json`, `supabase/config.toml`,
  `scripts/delete-exam.ts`, `scripts/verify-delete-exam.ts`, `scripts/verify-edit-exam.ts`,
  `scripts/verify-teacher-attempt-detail.ts`, `scripts/verify-dark-mode-isolation.ts`,
  `scripts/verify-client-key-lockdown.ts`, plus two supporting migrations read for
  context (`20260925090000_exam_tags_and_hub_page.sql`,
  `20260928090000_teacher_student_activity.sql`) and one edge function
  (`teacher-attempt-detail/index.ts`, `edit-exam/save-group-action.ts`,
  `edit-exam/validate-group-edit.ts`) traced for contract verification.
- No file in scope exceeds 200 lines (largest: `group-media-panel.tsx` at 193).
- Type/lint/build not run in this pass (static review only, per scope instructions);
  no obvious type-safety smells seen (`as unknown as` casts are commented and scoped to
  known supabase-js embed-typing limitations, not blanket `any`).

## Unresolved Questions

- Is the `dynamic` breadcrumb slot on the two attempt-detail pages actually meant to
  show the student's name (as I inferred from the pattern shape), or was it meant to
  show something else entirely (e.g. exam title) that was simply never wired up? The
  fix differs depending on intent.
- Is M3's pagination flash an accepted trade-off (since the pattern already exists via
  `practice_hub_page` elsewhere) or worth fixing now while the phase-05 code is fresh?
