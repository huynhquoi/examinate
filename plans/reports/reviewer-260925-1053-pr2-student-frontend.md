# Adversarial Review — PR #2 Student-Side Frontend (feat/practice-pivot)

Diff base `a3d6fbb` → HEAD `daf9c8a`. Scope: student-reachable code only (`src/app.tsx`,
`src/routes/*` non-teacher, `src/features/{practice,dictation,result,exam}/**`,
`src/lib/dictation/**`, listed `src/components/*`). Read-only, no files modified.
Skipped per instructions: dead branch in part-picker, files >200 lines as a category,
"Danh sách đề" filter-loss, `/dictation` not keeping filters in URL.

## Critical
None found. No `service_role` exposure, no direct `questions`/`question_groups` client
query, no XSS sink, no public route, no client-supplied `studentId`.

## High

### H1 — Full-test hard timer resets on reload; contradicts CLAUDE.md §6/§3
`useTwoPhaseSession`'s full-test clock anchors to `Date.now()`, never to the
server-authoritative `session.startedAt`:

- `src/features/practice/use-two-phase-session.ts:71-75`
  ```ts
  const totalAnchorRef = useRef<number | null>(null)
  useEffect(() => {
    if (totalLimitSeconds === null || totalAnchorRef.current !== null) return
    if (!hasAudioSegments || listening.started) totalAnchorRef.current = Date.now()
  }, [totalLimitSeconds, hasAudioSegments, listening.started])
  ```
- `src/features/practice/components/practice-doing-view.tsx:52-70` constructs
  `totalLimitSeconds={FULL_TEST_SECONDS}` but never threads `session.startedAt` through.
- `src/features/practice/practice-types.ts:99` — `PracticeSession.startedAt: string` is
  fetched from the server and typed, but grep confirms it is **never read** anywhere in
  the practice session components (only `use-dictation-flow.ts:168` uses an unrelated
  local `screen.startedAt`, a different, one-shot dictation concept).
- `supabase/functions/practice-start/index.ts:118-134` explicitly re-reads
  `started_at` from DB and calls it "mốc bất biến" (immutable anchor), and
  `supabase/migrations/20260926090000_practice_duration.sql` has an entire comment
  block titled "VI SAO KHONG CON RESET started_at KHI RESUME LUOT DO" explaining that
  `started_at` is deliberately preserved across resume specifically so a duration/anchor
  can be reconstructed correctly across reloads.

**Failure scenario:** student starts a full test (`practice_start_attempt` inserts a row,
`started_at = T0`). At T0+6000s they reload the tab (per §7, this is expected — answers
are plain React state and are lost on reload). Back on `/practice/:examId` they press
"Bắt đầu full test" again → `practiceStart` hits the `ON CONFLICT ... DO UPDATE` path and
resumes the **same** attempt row, `started_at` still `T0`, but `PracticeTwoPhaseSession`
mounts fresh and anchors its 7200s clock to `Date.now()` (≈T0+6000). The student now gets
a **fresh 7200s window** instead of the ~1200s that should remain, directly contradicting
CLAUDE.md's explicit statement: *"Với full test, đồng hồ chung KHÔNG dừng khi mất tiến
độ — thời gian đã trôi vẫn tính, chỉ audio/đáp án reset."* Repeated reload-near-expiry
lets a student extend a nominally-hard 120-minute session indefinitely.

Note on real-world severity: there is no server-side deadline enforcement at all (`grade_practice_attempt` only clamps the client-reported `duration_seconds` for
display/stats, per the same migration) — this is a self-practice app with "không có
điểm vào sổ", so the impact is spec non-conformance / fairness-with-self, not a security
or grading-integrity breach. Still a clear, verifiable regression against a deliberately
documented product decision.

**Suggested fix:** thread `session.startedAt` down to `useTwoPhaseSession` and, for the
full-test branch, seed `totalAnchorRef.current = new Date(session.startedAt).getTime()`
immediately on mount instead of waiting for `listening.started`/mount-time `Date.now()`.
(The audio-offset anchor `startedAtMs` in `use-listening-playback.ts` is a separate,
correctly-scoped concept — playback position, not the total budget — and should NOT be
conflated with this fix.)

Confidence: **High** — verified by reading the hook, the doing-view wiring, the type
declaration, the Edge Function, and the migration's own design rationale.

## Medium

### M1 — `/dictation` double-fetches exam groups on every hub card click
`onOpenExam` in the route fires two independent, uncoordinated fetch chains for the same
exam:

- `src/routes/dictation.tsx:142-145`
  ```ts
  onOpenExam={(examId, examTitle) => {
    navigate(`/dictation/${examId}`)
    flow.selectExam(examId, examTitle)
  }}
  ```
  `flow.selectExam` → `openGroups` → `dictationStart(...)` runs immediately (through
  `useSubmitGuard`).
- The `navigate(...)` call changes the `:examId` route param, so `useDictationFlow`'s
  own mount/deep-link effect — `src/features/dictation/use-dictation-flow.ts:101-137`,
  keyed on `[initialExamId]` — **also** re-runs on the next commit and independently
  calls `practiceExamDetail` then `dictationStart` for the same `examId`, with its own
  local `cancelled` flag that has no knowledge of the `selectExam` call happening in
  parallel.

Both chains call `setScreen(...)` independently; whichever network response lands last
wins. In the common case both return identical data so the end state is correct, but
this is a genuine, uncoordinated race (two writers, no shared cancellation) and doubles
the Edge Function round-trips (`practice-exam?action=detail` + `dictation-start`) on
every single exam-card click — worth fixing given CLAUDE.md §6 flags egress/invocation
count as a real cost axis. Contrast with `/practice`, whose route (`routes/practice.tsx`)
only calls `navigate(...)` and lets the URL-driven `usePracticeExamPage` hook be the sole
fetch trigger — `/dictation` should do the same (drop the direct `flow.selectExam(...)`
call from `onOpenExam`, or drop the mount-effect's redundant fetch when the click path
already has fresh data).

Confidence: **High** on the mechanism (read both files fully); **Medium** on real-world
frequency of a visibly-wrong end state (likely just wasted requests in the common case,
not a visible bug) — recommend confirming with a Network-tab click-through.

### M2 — No audio-metadata safety net for listening-only part practice
`useTwoPhaseSession` (full test / mixed part+part) has an explicit ceiling fallback —
`timedOut = listening.offsetAt() >= listeningCeilingSeconds` — specifically to force a
phase transition if bad `audio_duration_seconds` metadata makes `finished` never fire.
`src/features/practice/components/practice-listening.tsx` (Listening-only part
selection) has **no equivalent**: the only way "Nộp bài" appears is
`playback.started && playback.finished`, and `finished` comes solely from
`useSequentialAudio`'s `positionAt(ordered, offsetAt()) === null` check against summed
segment durations. If any segment's recorded `audio_duration_seconds` doesn't match the
actual decoded file length (import-time CHECK only requires the column to be non-null,
not that it match the real file), a student doing Listening-only practice could be
stranded with no submit button and no ceiling to fall back on.

File: `src/features/practice/components/practice-listening.tsx` (whole file).
Confidence: **Medium** — plausible from reading the code paths side-by-side, not
reproduced against a real mismatched-duration fixture.

## Low

### L1 — Accessibility: `alt=""` on content-bearing Part 1(-style) image in dictation
`src/features/dictation/components/dictation-player.tsx:34-40` sets `alt=""` on the
group image, which screen readers treat as purely decorative/skippable. The component's
own doc-comment (lines 1-3) says the opposite: *"ảnh (nếu có, chủ yếu Part 1: mô tả bức
ảnh, không có ảnh thì không biết đang mô tả cái gì)"* — the image **is** the content.
Sibling components handle this correctly:
- `src/features/exam/components/passage-panel.tsx:39` → `` alt={`Hình minh hoạ Part ${part}`} ``
- `src/features/result/components/review-group-card.tsx:36` → `` alt={`Hình Part ${group.part}`} ``

Fix: give it the same descriptive alt text, e.g. `` alt={`Hình minh hoạ Part ${group.part}`} ``.
Confidence: **High**.

### L2 — `ErrorBoundary` surfaces raw `error.message` to students
`src/components/error-boundary.tsx:63-65` renders `{this.state.error.message}` directly.
Minor internal-detail leak to an unauthenticated (roster-gated) audience — JS error
messages can incidentally include file paths, variable names, or response shapes. Not
introduced by this PR (the diff only touched surrounding comments/copy, not this line) —
flagging for awareness only, out of PR-2 scope.

### L3 — `/dictation/history` page number not in URL
`src/routes/dictation-history.tsx:33` keeps `page` in local `useState`, unlike
`/practice`'s `?tag&q&page`. Reload/back-forward always returns to page 1. Adjacent to
the already-known "`/dictation` doesn't keep filters in URL" item from the PR body —
noting only because it's a distinct route (`/dictation/history`, not `/dictation`),
in case that wasn't already covered by the same ticket.

## Explicitly checked, no issue found

- **TanStack Query leak**: `grep -rn "@tanstack/react-query" src/` outside `/teacher`
  returns only doc-comments referencing the rule, no actual imports. `app.tsx` confirms
  `QueryClientProvider` lives inside the lazy-loaded `TeacherApp` only.
- **XSS**: only `dangerouslySetInnerHTML` in the whole `src/` tree is
  `src/components/ui/chart.tsx:31`, an unrelated shadcn chart primitive injecting a
  scoped CSS-variable `<style>` block (not user content), not reachable from any student
  route. Transcript/passage/explanation/marked-text rendering is all plain `{}` text
  interpolation (`cloze-transcript.tsx`, `passage-panel.tsx`, `review-group-card.tsx`).
- **Dictation RNG/cloze parity**: `supabase/functions/dictation-start/index.ts` and
  `dictation-submit/index.ts` import the client's `src/lib/dictation/*.ts` files
  *directly* (relative path from Deno) — client and server run the exact same source,
  not two hand-synced ports, so there is no parity risk by construction.
- **`[từ]` parsing edge cases**: `parseMarkedText` tolerates unclosed `[` (treats
  remainder as literal text, doesn't throw); nesting/empty blanks are rejected at
  write-time by `validateTemplate` (teacher's edit flow), read-time parser is
  deliberately lenient per its own doc-comment. `normalizeAnswer` NFC-normalizes,
  lowercases, strips all non-letter/digit/space via Unicode-aware `\p{L}\p{N}`, collapses
  whitespace — correctly equates `don't`/`dont`/curly vs straight apostrophes.
- **NEVER #7 (403 must not clear token / redirect for a foreign attempt)**: verified
  across all six API modules (`practice-api.ts`, `practice-exam-api.ts`,
  `dictation-api.ts`, `practice-history-api.ts`, `dictation-history-api.ts`) — only
  `practiceHub`/`practiceExamDetail`/`practiceExamAnswers` throw the token-clearing
  `IdentityExpiredError` (their 403 really is single-meaning); `practiceStart`,
  `practiceSubmit`, `dictationStart`, `dictationSubmit`, `practice-history`,
  `dictation-history` all deliberately throw the generic `PracticeRejectedError` for
  every 4xx and never touch the stored identity token, exactly because their 403s are
  ambiguous (could mean "this attempt belongs to someone else").
- **Race conditions / stale responses**: `use-practice-hub-page.ts` (AbortController,
  deps include tag/q/page/listeningOnly), `use-practice-exam-page.ts`,
  `use-dictation-flow.ts`'s deep-link effect (the previously-fixed race — reconfirmed
  still guarded by a `cancelled` closure flag), `use-dictation-history.ts` (both list and
  detail), `exam-answers-tab.tsx` — all correctly gate `setState` behind a
  cancellation flag/AbortController scoped to the right dependency array. (See M1 above
  for the one place this coordination is missing between *two separate* effects rather
  than within one.)
- **URL state (`/practice`)**: `page` param parsing rejects non-integer/negative/absent
  values (falls back to 1); search input debounces 300ms with correct effect cleanup and
  re-syncs from external URL changes (back/forward); a page beyond total results
  self-corrects to page 1 via `replace: true`.
- **Double-submit / auto-submit races**: `useSubmitGuard` uses a synchronous ref (not
  `state`) to gate re-entrancy — correctly prevents the timer's programmatic auto-submit
  from racing a simultaneous manual "Nộp bài" click, consistently applied in
  `practice-session.tsx`, `practice-two-phase-session.tsx`, `practice-listening.tsx`,
  and `use-dictation-flow.ts`'s `submit()`.
- **Audio hooks**: `use-audio-preload.ts`/`use-sequential-audio.ts` are reused verbatim
  from the real-exam code (per their own doc-comments) with proper unmount cleanup
  (removes listeners, clears `src`, calls `.load()` to abort in-flight fetches) and a
  15s watchdog for silently-hung preload requests (network policies that fire neither
  `canplaythrough` nor `error`). Signed URLs come from one `practice-start`/
  `dictation-start` response held in state, concatenated via a pure `mediaUrl()` helper
  — not re-signed per render, so no cache-busting/reload-loop risk.
- **`answer-storage.ts`**: stripped to type-only exports (`AnswerMap`/`AnswerOption`,
  136 lines removed per diff stat); every practice session component imports only the
  types — confirms answers genuinely live in plain React state, no accidental
  localStorage persistence path re-introduced.
- **Identity token storage**: `practice-identity-store.ts` validates UUID shape on read,
  wraps all `localStorage` access in `safeLocalStorage()`/try-catch (won't crash on
  quota/private-mode/`SecurityError`), never stores the student's name (only the
  opaque token), matches CLAUDE.md §2/§4.
- **Name-matching / no autocomplete**: `identify-form.tsx` sets
  `autoComplete="off" autoCorrect="off" spellCheck={false}`, placeholder is the generic
  "Họ và tên" (no example name) — matches NEVER #6 (a prior real incident with a
  substring-matching example name is referenced in its own comment).

## Unresolved questions
- H1: is there a plan to add server-side deadline enforcement for full test at all, or
  is the client clock intentionally the only guard (in which case H1's fix is purely
  about honoring the documented "elapsed time keeps counting" UX, not closing a security
  gap)?
- M1: worth a quick manual click-through with the Network tab open on `/dictation` to
  confirm the double-fetch is actually observable, or whether some request dedup/caching
  elsewhere (fetch keepalive, browser cache) already hides it in practice.
- M2: is there an existing accuracy check between `question_groups.audio_duration_seconds`
  and the real decoded file duration anywhere in the import pipeline, beyond the
  presence CHECK? If yes, M2's risk is largely theoretical.
