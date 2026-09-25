# Code Review — "Chuyển app sang luyện tập" (feat/practice-pivot, 7 commits vs main)

## Scope
- `git diff main...HEAD` — 279 files, +11608/-16562.
- Read in full: all 5 new migrations, `_shared/practice-identity.ts`, `teacher-attempt-detail`,
  `practice-exam` (detail+answers), `practice-hub`, `practice-start`, `practice-submit`,
  `dictation-start`, `dictation-submit`, `dictation-history` (list+detail), `edit-exam` (index +
  read + save-group + validate-group-edit), `delete-exam`, `_shared/{dictation-payload,
  practice-review-payload, dictation-review-payload}.ts`, `use-two-phase-session.ts`,
  `use-practice-flow.ts`, `use-practice-exam-page.ts`, `use-practice-hub-page.ts`,
  `use-identity-expiry.ts`, `use-dictation-flow.ts`, `use-dictation-audio-refresh.ts`,
  `use-listening-playback.ts`, `part-picker.tsx`, `numeric-pagination.tsx`, `routes/practice.tsx`,
  `routes/practice-exam.tsx`, `routes/dictation.tsx`, `package.json`, `docs/deployment.md`,
  `schema-invariants.sql` (RLS/grant assertions). Cross-checked against
  `plans/260923-1557-chuyen-app-sang-luyen-tap/plan.md` + phase files, and CLAUDE.md §2/§7/§8/§11.
- Not read line-by-line: `import-exam/*` (untouched by this branch's intent), full contents of
  every `scripts/verify-*.ts` (line counts sampled, not audited for correctness), `teacher/*`
  student-detail UI components beyond what's referenced below.

## Overall Assessment
Unusually high-quality security engineering. Every Edge Function derives `studentId`/`teacherId`
from server-verified identity, never from the request body. The three answer-leak surfaces (§8:
`practice-submit`/`practice-history`, `edit-exam?action=read`, `teacher-attempt-detail`) are each
gated correctly and consistently, with self-documented "red team" reasoning in comments explaining
*why* `assertNoSecretsInPayload` is deliberately absent on the intentional-leak paths and replaced
with a narrower allowlist (`assertPayloadKeysSubset`) on `dictation-start`. Migrations are ordered
correctly (cron → triggers → functions → tables → column rename → dependent function rewrite →
old column drop) and RLS/grant tests were extended to cover every new table. Found one real
(narrow) race condition and a handful of Low-severity maintainability/doc-drift items; no Critical
findings.

## Critical Issues
None found.

## High Priority

### H1 — `use-dictation-flow.ts` mount effect has no stale-response guard (race condition)
`src/features/dictation/use-dictation-flow.ts:101-128`. The effect that loads a deep-linked
`/dictation/:examId` calls `practiceExamDetail(...).then(...).then(...).catch(...)` and calls
`setScreen`/`window.location.assign` directly with no `cancelled` flag and no cleanup function.
Because `<Route path="/dictation/:examId" element={<Dictation />} />` (`src/app.tsx:111`) does not
remount on param change, `useDictationFlow`'s internal state persists across `initialExamId`
changes, and the effect re-fires on every `initialExamId` change (dependency array `[initialExamId]`,
line 128). If a user navigates rapidly between two different `/dictation/:examId` deep links
(e.g. browser back/forward, or a slow network on the first load overtaken by a second), a stale
response can land after a newer one and silently overwrite `screen` with the wrong exam's groups.

The sibling implementation for `/practice/:examId` already solves exactly this
(`src/features/practice/use-practice-exam-page.ts:30,53-55`, a `cancelled` ref-flag checked before
every `setState`). Apply the same pattern here (or an `AbortController`, consistent with
`use-practice-hub-page.ts:50,72`).

**Fix:** add a `let cancelled = false` in the effect, check it before each `setScreen`/
`window.location.assign` call in the `.then`/`.catch` chain, return `() => { cancelled = true }`.

## Medium Priority

### M1 — CLAUDE.md §2 NEVER #8 gate list omits `dictation-submit`
CLAUDE.md line ~90 (§2 NEVER #8) lists the "MỚI luyện tập mới" gates as `practice-hub`,
`practice-exam`, `dictation-start`, `practice_start_attempt` — but not `dictation-submit`. The code
itself is correct: `supabase/functions/dictation-submit/index.ts:99-114` does check
`is_disabled = false` before accepting a submission. This is pure doc drift (the code is right, the
spec enumeration is incomplete), but CLAUDE.md is the authoritative spec per project convention —
worth a one-line addition so a future reader doesn't assume `dictation-submit` is ungated.

### M2 — `docs/deployment.md` Edge Function list is stale for phases 02–05
`docs/deployment.md:24` still lists only the 10 functions live after phase 01
(`practice-join, practice-hub, practice-start, practice-submit, practice-history, dictation-start,
edit-exam, import-exam, delete-exam, score-conversion`) with a note "sẽ tăng khi phase 02-05 triển
khai" — but phases 02-05 (already in this branch) add `practice-exam`, `dictation-submit`,
`dictation-history`, `teacher-attempt-detail` (confirmed present in `supabase/functions/` and each
has a `[functions.*]` block or documented default in `supabase/config.toml`). Per
`documentation-management.md` ("After Feature Implementation: … refresh docs"), this should be
updated to the final count (14) before/at merge, not left as a forward-looking TODO once the work
it was waiting for has landed in the same branch.

## Low Priority

### L1 — Dead `parts === null` branch in `PartPicker`
`src/features/practice/components/part-picker.tsx:31,42,52`. `PartPicker` types `parts: number[] |
null` and branches on `parts === null` for the title and `showTimer`, but its only real caller
(`src/routes/practice-exam.tsx:61-73`) only reaches the `picking` screen via
`flow.pickParts(parts)`, and `pickParts`'s only caller is `ExamInfoTab.onPracticeParts: (parts:
number[]) => void` (`src/features/practice/components/exam-info-tab.tsx:71`, always non-null —
full test bypasses `PartPicker` entirely via `startDirect(null)`, per
`use-practice-flow.ts:97-104`). The `null` branch is unreachable through the app's actual wiring.
Harmless (YAGNI nit), but the `Screen.picking.parts: number[] | null` type in
`use-practice-flow.ts:30` could be narrowed to `number[]` to make this provable by the type system
rather than by tracing call sites.

### L2 — File-size convention (CLAUDE.md/dev-rules "< 200 lines") exceeded by several new/touched files
Confirmed via `wc -l` on the diff: `src/features/dictation/use-dictation-flow.ts` (227),
`src/lib/dictation/blank-transcript.ts` (225), `src/features/practice/components/
practice-two-phase-session.tsx` (223), `src/routes/dictation.tsx` (216),
`supabase/functions/_shared/exam-payload.ts` (204, pre-existing, +4 net lines this branch),
`src/features/exam/audio/use-sequential-audio.ts` (214, pre-existing, +7 net lines this branch),
plus several `scripts/verify-*.ts` (`verify-practice-functions.ts` 726, `verify-dictation-fn.ts`
413, `verify-edit-exam.ts` 412, `verify-dictation-submit.ts` 391, `verify-practice-history-fn.ts`
388 …). Already flagged as known by the task brief; none of these are logic smells on inspection
(each is a single-purpose module that's merely long), and verify scripts are test code, not
user-facing modules — lower priority to split than application code. Worth a follow-up pass if the
200-line rule is meant to be enforced strictly project-wide.

### L3 — `practice_hub_page` overshoot page reports `total_count: 0` for one render
`supabase/migrations/20260925090000_exam_tags_and_hub_page.sql:174-182` +
`supabase/functions/practice-hub/index.ts:143` (`total: rows[0]?.total_count ?? 0`): the
`count(*) over ()` window function only appears on returned rows, so a page number past the last
page returns zero rows and the client sees `total: 0` even when the real total is non-zero.
**Verified this is already handled**, not a live bug: `src/routes/practice.tsx:68-80` detects
`exams.length === 0 && page > 1` and resets `?page=1` via `useSearchParams` (`replace: true`), so
the user sees at most one transient empty-state render before self-correcting. No fix needed;
noting it here only because the task brief called it out explicitly and it's worth recording that
it was checked and found correct.

## Edge Cases Found
- **Resume with a different self-timer preset (verified, not a bug):** `practice_start_attempt`'s
  `on conflict … do update set self_timer_seconds = excluded.self_timer_seconds` (both
  `20260924090000_remove_exam_mode.sql:283-287` and the phase-03 rewrite in
  `20260926090000_practice_duration.sql:129-132`) lets a student overwrite `self_timer_seconds` on
  an existing not-yet-submitted `scope='part'` attempt by re-picking a different preset in
  `PartPicker` before resuming. `started_at` is correctly preserved (the phase-03 fix), and
  `grade_practice_attempt`'s duration clamp cap for `scope='part'` is a fixed `10800`, independent
  of `self_timer_seconds` — so this can't be used to inflate/deflate the recorded duration or
  score. Confirmed non-issue, self-timer is cosmetic/client-side only (already documented as such
  in `part-picker.tsx:10-11`).
- **`ilike` escaping in `practice_hub_page`** (`20260925090000…sql:123-129`): escapes `\` before
  `%`/`_`, correct order (escaping `%`/`_` first would double-escape a literal backslash the first
  step just inserted). Verified correct.
- **`edit_exam_group` redefinition across two migrations** — confirmed the phase-04 version
  (`20260927090000_dictation_attempts.sql:87-221`) is a literal copy of the phase-01 version
  (`20260924090000_remove_exam_mode.sql:79-210`, already stripped of the old `is_published`
  gate/regrade-count block) plus exactly one added line (`dictation_template = nullif(btrim(...),
  '')`). No regression, no silent revert of the phase-01 change.
- **Remote deploy window hazard (§2 of task):** explicitly documented and mitigated in
  `docs/deployment.md:29-43` — single copy-paste block runs `db push` → deploy new functions →
  delete old functions → verify, in that order, with a comment calling out the exact hazard window.
  This is the same pattern already used for phase 01; phases 02-05 don't introduce a second
  `db push`-before-function-deploy gap because their new RPCs are additive (no dropped
  tables/columns that a stale function could hit) — confirmed by grep, no live code references
  `exam_links`/`exam_attempts`/`attempt_answers`/`is_published`/`practice_enabled` outside of
  migration-file comments/history.
- **AbortController coverage checked across the practice/dictation surface:** `practiceHub` accepts
  a signal and `use-practice-hub-page.ts` wires it correctly (H1's finding is the one place this
  pattern was skipped).

## Positive Observations
- `resolveIdentity`/`rejectIdentity` (`_shared/practice-identity.ts`) is the single choke point for
  student identity across every student-facing function; every function reviewed calls it before
  any DB read/write, and none reads `studentId` from the body.
- `teacher-attempt-detail` correctly derives `studentId` from the attempt row itself (not from the
  request), then checks `students.created_by = teacherId` — matches the CLAUDE.md §2 NEVER #7
  principle applied to the teacher side, and reuses `buildPracticeReviewPayload`/
  `buildDictationReviewPayload` rather than re-deriving the payload shape a third time.
  `verify-teacher-attempt-detail.ts` exists, confirming this new function has test coverage.
  `[functions.teacher-attempt-detail]` intentionally omitted from `config.toml` to keep
  `verify_jwt = true` — comment explains why, correctly.
- `dictation-start`/`dictation-payload.ts` uses an explicit **allowlist**
  (`assertPayloadKeysSubset`) instead of the blacklist `assertNoSecretsInPayload` used elsewhere,
  with a clear comment explaining why the blacklist would crash this endpoint (its forbidden-key
  list includes `transcript`, which this endpoint must legitimately return) — a correct,
  well-reasoned exception to a general rule rather than a bypass.
- `package.json`'s `verify:all`/`verify:offline`/`verify:all:remote` were fully reconciled: every
  removed table/function (`exam_links`, `join-exam`, `attempt-token-generation.sql`,
  `exam-question-stats.sql`, …) has its corresponding `test:*`/`verify:*` script removed, and every
  new one (`test:hub-page`, `test:dictation`, `test:student-activity`, `verify:dictation-submit`,
  `verify:teacher-attempt-detail`, `verify:practice-result-summary`) is wired in. No dangling
  script references found.
- `schema-invariants.sql` RLS/grant assertions were extended (not just left passing by accident)
  for every new table (`tags`, `exam_tags`, `dictation_attempts`), with comments explaining why
  each one is or isn't in the deny-all-policy list.
- Migration comments consistently explain non-obvious ordering/design decisions in enough detail
  that "why" is answerable from the file alone (drop order in `20260924090000`, snapshot-vs-live
  read in `dictation_attempts`, `duration_seconds` clamp rationale in `20260926090000`) — this
  materially sped up verifying correctness rather than having to reverse-engineer intent.

## Recommended Actions
1. (High) Add a `cancelled` guard (or `AbortController`) to the mount effect in
   `use-dictation-flow.ts:101-128`, mirroring `use-practice-exam-page.ts:30,53-55`.
2. (Medium) Add `dictation-submit` to the gate list in CLAUDE.md §2 NEVER #8.
3. (Medium) Update `docs/deployment.md`'s Edge Function count/list to reflect all 14 functions now
   in `supabase/functions/` before merge.
4. (Low, optional) Narrow `Screen.picking.parts` to `number[]` in `use-practice-flow.ts:30` and drop
   the dead `null` branches in `part-picker.tsx`.

## Metrics
- Files changed: 279 (+11608/-16562).
- Migrations reviewed: 5/5, full text.
- Edge Functions reviewed: 12/14 in full (all except `import-exam`, `score-conversion` — the
  latter's diff is a small refactor unrelated to this review's security focus, not read in full).
- Type/lint/build: not run (per project convention — local Supabase stack and dev servers are
  shared across concurrent reviewer sessions on this machine; static reading only, no DB-mutating
  or long-running commands executed).
- Critical: 0. High: 1. Medium: 2. Low: 3.

## Unresolved Questions
- Whether `npm run verify:all` / `db:reset` actually pass locally right now — not run (shared local
  Supabase stack; static review only per this environment's constraints). Recommend running it
  before merge if not already done in CI.
- Whether the H1 race is worth fixing before merge or as fast-follow: the window requires rapid
  navigation between two specific deep-linked dictation exams and a slow/out-of-order network
  response — low real-world likelihood for a single-teacher/~30-student closed app, but the fix is
  a 3-line mechanical port of an existing pattern.

**Verdict:** Approve with fixes (H1 should land before/shortly after merge; M1/M2/L1-L3 are
non-blocking cleanup).

**Score: 9/10** — one real but narrow race condition, otherwise the security-critical paths
(identity resolution, is_disabled gating, answer-leak surfaces, RLS/grants, migration ordering)
are all correct and unusually well-documented.
