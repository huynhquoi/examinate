# Code Review — PR #2 Supabase Edge Functions (feat/practice-pivot)

Diff base `a3d6fbb` → HEAD `daf9c8a`. Scope: `supabase/functions/**` (41 files changed) +
`supabase/config.toml` + migrations `2026092[4-8]*` for RPC signatures. Read-only review,
full files read (not just diff hunks) for every function in scope.

## Scope
- Files reviewed in full: all files under `supabase/functions/_shared/`, `practice-hub`,
  `practice-start`, `practice-submit`, `practice-exam/*`, `practice-history/*`,
  `dictation-start`, `dictation-submit`, `dictation-history/*`, `teacher-attempt-detail`,
  `edit-exam/index.ts`+`read-exam-action.ts`+`save-group-action.ts`+`validate-group-edit.ts`,
  `delete-exam`, `score-conversion`, `practice-join` (unchanged, read for context).
  Plus `src/lib/dictation/{marked-text,resolve-dictation-cloze,blank-transcript}.ts` (imported
  by two Edge Functions in scope) and `supabase/config.toml`, migrations `20260924090000`,
  `20260925090000`, `20260926090000`, `20260927090000`.
- Not touched by this diff, not reviewed in depth: `import-exam/*`, `edit-exam/upload-media-action.ts`
  (confirmed via `git diff` they have zero changes in this range).
- LOC: 41 files changed, +1128/-2025.

## Overall Assessment
The gate discipline for the practice/dictation student-facing surface is very good —
`resolveIdentity` is used uniformly, `is_disabled` is checked in exactly the functions the
CLAUDE.md spec says it should be and absent from exactly the history/review paths it should
be absent from, teacher functions use real `auth.getUser()` verification (not JWT decoding)
plus explicit ownership checks before touching data, and 403 messages are deliberately
undifferentiated to avoid existence oracles. However, there is one critical finding: the new
dictation "start" payload embeds the literal answer word for every blanked-out token in the
JSON response, defeating the entire point of the exercise, in direct contradiction to the
file's own extensive comments about not leaking secrets.

## Critical Issues

### 1. `dictation-start` leaks every blanked answer word in cleartext before the student attempts the exercise
**File:** `supabase/functions/dictation-start/index.ts:75-92`, `src/lib/dictation/resolve-dictation-cloze.ts:22-36`, `src/lib/dictation/marked-text.ts:56-59`
**Confidence: High** (traced full call path, confirmed via direct code read, no speculation).

`dictation-start` computes `markedText` via `resolveMarkedText()` and returns it verbatim in the
JSON response (`group.markedText = markedText`, `assertPayloadKeysSubset` only whitelists *key
names*, not the *content* of `markedText`). Tracing `resolveMarkedText`:

- Teacher-marked case: returns `args.template` unchanged — this is literally what the teacher
  typed, e.g. `"The [meeting] was moved."` — the bracketed word IS the answer.
- Auto case: `clozeToMarkedText()` maps every blank token to `` `[${t.word}]` `` — again the raw
  answer word inside brackets.

So the HTTP response body of `dictation-start` (callable by anyone holding a valid
`identityToken`, e.g. any student who has joined once) contains, for every blank, the exact word
the student is supposed to type after listening. Opening browser DevTools → Network tab (no
special tooling required) while using the feature — or simply calling the endpoint directly —
reveals every answer before the student types anything. The client component
(`src/features/dictation/components/cloze-transcript.tsx:11`) even documents this explicitly:
*"đáp án nằm sẵn trong `markedText`, không cần truyền riêng"* (the answer is already inside
`markedText`, no need to pass it separately) — true for the **result** rendering mode, but the
exact same field, unmodified, is what's sent for the **in-progress** mode too.

This directly contradicts the code's own stated intent: `dictation-payload.ts:25-39` and
`dictation-start/index.ts:8-11` go out of their way to explain why `assertNoSecretsInPayload`
isn't called here and why an allowlist (`assertPayloadKeysSubset`, "[Red Team #5]") is used
instead — all of that machinery guards against an unexpected *key* leaking (e.g. a stray
`transcript` field from a careless `...rest` spread), but does nothing about the *value* of the
one key (`markedText`) that is allowed and populated with the full secret.

**Mitigating factor (why not worse than Critical):** per CLAUDE.md §4/§8 (A3), the *same*
transcript text is already freely retrievable by an identified student, at any time, via a
different, intentionally-public endpoint (`practice-exam?action=answers` → `fetchExamForReview`
→ `question_groups.transcript`), as long as the exam is not disabled. So this isn't a new
*unauthorized-actor* data leak — the acting student already has a documented, legitimate path to
the same underlying text. What it does break is the feature's *own* mechanic: a student doesn't
even need to deliberately go "cheat" via the answers tab — the answer is sitting in the network
response of the screen they're actively using, so the exercise silently provides zero test
validity for anyone who's ever opened DevTools. Given the surrounding code makes clear this was
not the intended tradeoff (extensive anti-leak comments/allowlist specifically for this
function), I'm flagging it as a hard-blocking finding rather than a documented, accepted
tradeoff. Also note it's not new in this diff — the pre-image of this file (before this PR) sent
the **raw, unmarked** `transcript` field directly, i.e., the leak predates this PR — but this PR
rewrote the function and added multiple paragraphs of comments implying the leak was addressed
(`"KHÔNG trả transcript/dictation_template thô — client chỉ cần PARSE"`), which is misleading:
`markedText` still *is* the transcript, just with brackets added.

**Suggested fix:** the "doing" flow only needs the *shape* of the blanks (position + count), not
the word. Options:
- Have `dictation-start` return a masked variant, e.g. replace each `[word]` with `[]` (or a
  fixed-width placeholder that doesn't leak length) before sending, and have the client render
  blank inputs purely from token order/index — no `word` needed until result time.
- Or restructure the wire format for "start" as a token array with `{kind:'blank', index}` (no
  `word` field at all), separate from the `{kind:'blank', word, index}` shape already correctly
  used in `buildDictationReviewPayload` (which is fine, since that's the intentional post-submit
  reveal).
- Either way, `dictation-submit` already recomputes the real `markedText` server-side for grading
  (doesn't trust the client) — that part of the design is correct and doesn't need to change.

## High Priority
None beyond the item above.

## Medium Priority

### 2. `practice-submit` has no cap on the number of keys in `answers`
**File:** `supabase/functions/practice-submit/index.ts:42-49, 71-73`
**Confidence: High** on the missing check; Medium on real-world exploitability.

`dictation-submit` explicitly bounds `answers` to `1..300` entries of `≤100` chars
(`MAX_ANSWERS`/`MAX_ANSWER_LEN`, lines 38-39, 78-89) with a documented rationale ("endpoint ghi mở
cho bất kỳ ai cầm token"). `practice-submit`'s `sanitizeAnswers()` has no equivalent — it accepts
`answers` as any object and loops over every key/value with no upper bound before even resolving
identity's... actually identity IS resolved first (good), but the guard `typeof answers !==
'object'` (line 71) that runs *before* identity resolution still requires `req.json()` to have
fully parsed whatever body was sent. A caller holding a valid `identityToken` could send an
`answers` object with e.g. tens of thousands of bogus UUID-shaped keys and large string values;
`grade_practice_attempt`'s `jsonb_each_text` + join against real `questions` will silently drop
anything that doesn't match a real question id in the exam, so no data corruption results, but
the sanitize loop + JSON parse cost scales with attacker-supplied size with no server-side cap.
Since the real number of questions in an exam is ≤200, a reasonable cap (e.g. 210) costs nothing
functionally.
**Fix:** add `if (Object.keys(answers).length > 210) return badRequest(...)` mirroring
`dictation-submit`'s pattern, before calling `sanitizeAnswers`.

### 3. `practice-submit`'s catch-all doesn't special-case `PracticeReviewDenied`
**File:** `supabase/functions/practice-submit/index.ts:139-145`
**Confidence: High.**

`practice-history/detail-action.ts:44` and `teacher-attempt-detail/index.ts:109` both catch
`PracticeReviewDenied` from `buildPracticeReviewPayload` and map it to a 403. `practice-submit`'s
equivalent catch block (line 142-144) does not import or check for `PracticeReviewDenied` — any
such error (not reachable today, since ownership + `submitted_at` are already guaranteed by the
code immediately above the call) would surface as a generic `server_error` 500 instead of the
uniform 403 used everywhere else. Purely defensive-depth/consistency; not currently reachable
given the code around it, but worth aligning so a future refactor doesn't silently change this
endpoint's error contract.
**Fix:** `if (err instanceof PracticeReviewDenied) return rejectIdentity()` before the generic
500, matching the other two callers.

## Low Priority

### 4. Stale comments referencing deleted functions/removed gate
**Files:** `supabase/functions/_shared/exam-payload.ts:45-47,160-169`, `_shared/practice-identity.ts:8`,
`_shared/assert-no-secrets.ts:14`.
**Confidence: High** (confirmed `get-result` deleted in this diff, `review_unlocked_at` gate
removed per CLAUDE.md §2).

These files (not touched, or only partially touched, by this diff) still describe
`fetchExamForReview`'s gate as "caller checked `review_unlocked_at`" and cite `get-result` /
`verify:get-result` as the enforcing caller — both are gone. Current callers
(`practice-submit`, `practice-history`, `practice-exam?action=answers`, `edit-exam?action=read`)
gate on `is_disabled`/ownership/`submitted_at`, not `review_unlocked_at`. Not a functional bug —
`fetchExamForReview` itself doesn't gate anything, callers do, and the current callers are
correct — but a future reader could be misled into thinking a `review_unlocked_at` gate still
exists somewhere and needs to be found/preserved. Worth a follow-up doc pass, low priority.

### 5. `practice-history`/`dictation-history` list endpoints diverge in pagination shape
**Files:** `supabase/functions/practice-history/list-action.ts:59` vs
`supabase/functions/dictation-history/list-action.ts:16-45`.
**Confidence: High.**

`dictation-history?action=list` paginates properly (`page`, `range()`, `count:'exact'`, fixed
`PAGE_SIZE=20`). `practice-history?action=list` instead does a flat `.limit(200)` with no `page`
parameter at all. Functionally bounded and documented as intentional (egress cap comment, line
6-7), so not a bug, but it's an inconsistent contract between two sibling "history" endpoints
built in the same PR — worth flagging as a DRY/consistency nit rather than copying the
pagination pattern twice with different shapes. Also note `dictation-history`'s `page` input has
no upper-bound check (unlike `practice-hub`'s `MAX_PAGE=1000`) — a huge `page` value just yields
an empty page (no crash, `range()`/OFFSET semantics), so not exploitable, just an omitted
consistency check.

## Edge Cases Found (via scouting)
- **`practice-submit` submitting an attempt whose exam became `is_disabled` mid-flight**: by
  design (confirmed against `grade_practice_attempt` in `20260926090000_practice_duration.sql`),
  grading does **not** re-check `is_disabled`. This matches CLAUDE.md §9 exactly — `is_disabled`
  is documented to gate only *new* attempts (`practice-hub`, `practice-exam`, `dictation-start`,
  `dictation-submit`, `practice_start_attempt`); finishing an already-started attempt is
  intentionally allowed to succeed. Confirmed OK, not a bug.
- **Double-submit / concurrent `practice-submit`**: `grade_practice_attempt` takes a row lock
  (`for update`) and is idempotent (`if v_attempt.submitted_at is not null then return cached`),
  so concurrent requests serialize correctly and both return the same score. Confirmed OK.
- **Concurrent `dictation-submit`**: `dictation_attempts` has no "in progress" row and no unique
  constraint — every submit is an independent `INSERT`, matching the documented "unlimited
  retries" design. Not a race condition; each row is independently valid. Confirmed OK.
- **`dictation-submit` bootstrapping trust**: verified the DB `CHECK
  (jsonb_typeof(answers)='array' and jsonb_array_length(answers) = blanks_total)` constraint
  (migration `20260927090000`) gives defense-in-depth even if the Edge Function's own
  `blanks.length !== blankCount` check were ever bypassed. Good belt-and-suspenders.
- **`edit-exam/save-group-action.ts` media path traversal**: `image_url`/`audio_url` must
  `startsWith(`${examId}/`)` and not contain `..` before being handed to `edit_exam_group` RPC —
  confirmed this blocks cross-exam media pointing, matches the file's own comment about the
  `import-exam` precedent for the same class of bug.

## Positive Observations
- `resolveIdentity()`/`rejectIdentity()` used uniformly across every student function; `studentId`
  is never read from request bodies anywhere in scope — confirmed by reading all call sites.
- Consistent, deliberate 403 message-collapsing everywhere an existence oracle would otherwise
  leak (`rejectIdentity`, `rejectToken`, `PRACTICE_ERRORS.PRACTICE_CLOSED`,
  `practice-exam`'s `exam_unavailable`, `teacher-attempt-detail`'s `DENIED`).
- Teacher functions (`edit-exam`, `delete-exam`, `score-conversion`, `teacher-attempt-detail`) all
  call `asTeacher.auth.getUser()` — a real round-trip to Supabase Auth, not local JWT decoding —
  before trusting `teacherId`, then gate on `ownsExam`/`students.created_by` before touching any
  data. `ownsExam()` fails closed on DB error (returns `false`, doesn't assume ownership).
  `edit-exam`'s ownership check happens once in `index.ts` before dispatch to any of the three
  actions, so no action can "forget" the check.
- `is_disabled` gate placement matches CLAUDE.md §2 NEVER #8 and §8 precisely everywhere checked:
  present in `practice_hub_page` RPC, `practice-exam` (`detail` + `answers`),
  `practice_start_attempt` RPC, `dictation-start` (`fetchDictationGroupsIfEnabled`),
  `dictation-submit`; correctly absent from `practice-history?action=detail`,
  `dictation-history?action=detail`, `teacher-attempt-detail` — each with an explicit comment
  citing the "history views survive `is_disabled`" product decision, not a forgotten gate.
- `assertNoSecretsInPayload` is still called in `practice-start` (the one place a
  `correct_answer`/`explanation` leak into an in-progress payload would be catastrophic) and
  deliberately *not* called in the three legitimate reveal paths (`practice-review-payload.ts`,
  `edit-exam/read-exam-action.ts`, `practice-exam/answers-action.ts`), each with a comment
  explaining why calling it there would be wrong, not an oversight.
- `signMediaPaths` batches all media of a payload into one `createSignedUrls` call (confirmed in
  `practice-start`, `dictation-start`, `practice-review-payload.ts`, `practice-exam/answers-action.ts`,
  `edit-exam/read-exam-action.ts`) and tolerates a missing file in the bucket without failing the
  whole request — matches CLAUDE.md §6 TTL/one-call requirement.
- `practice_hub_page` RPC correctly escapes `\`, `%`, `_` before building the `ilike` pattern, in
  the right order (backslash first) — no SQL/wildcard injection via the search box.
- Removal of the 8 exam-mode functions (`start-attempt`, `submit-attempt`, `join-exam`,
  `sync-answers`, `report-stall`, `get-result`, `start-listening`, `dev-skip-listening`) is clean:
  no remaining imports, no remaining `functions.invoke`/`fetch` call sites, and `config.toml`'s
  corresponding `[functions.*]` blocks (plus the local-only `DEV_SHORTCUTS` secret block tied to
  `dev-skip-listening`) were removed in the same diff. Verified via grep across `supabase/functions/`
  and `src/`.
- `grade_practice_attempt`/`practice_start_attempt` RPC migrations correctly raise (not silently
  return null/0) when `score_conversion` is missing a row (`SCORE_TABLE_MISSING`), consistent with
  CLAUDE.md NEVER #9's intent beyond just "don't use raw×5".

## Recommended Actions
1. **Must fix before shipping dictation**: strip/mask the answer word from `markedText` in
   `dictation-start`'s response (Critical #1). This is the one finding I'd block merge on.
2. Add an upper bound on `answers` object size in `practice-submit` (Medium #2).
3. Add `PracticeReviewDenied` handling to `practice-submit`'s catch block for consistency
   (Medium #3).
4. Optional cleanup: refresh stale `get-result`/`review_unlocked_at` comments (Low #4); consider
   unifying `practice-history`/`dictation-history` list pagination shape (Low #5).

## Metrics
- Files reviewed in full: 27 Edge Function files + 5 shared modules + 3 dictation lib files + 1
  migration set (4 files) + `config.toml`.
- All changed function files are ≤ 200 LOC (largest: `dictation-submit/index.ts` at 182).
- No `any` without justification found in reviewed files. No secrets/API keys in source. No raw
  SQL string concatenation (all Postgres access via supabase-js query builder or parameterized
  RPC args; the one dynamic `ilike` pattern is built and escaped inside a `language sql` function
  with literal string concatenation of *escaped* user input, not interpolated SQL).
- Test coverage: out of scope for this review (read-only static review of `supabase/functions`
  per task instructions; did not run `deno check`, `verify:*`, or any DB-touching script per this
  project's shared-local-stack convention — see reviewer memory
  `feedback_examinate-shared-db-readonly-review.md`).

## Unresolved Questions
- Is the dictation feature's threat model actually meant to rely on "the transcript is already
  visible via the answers tab under A3, so hiding it in `dictation-start` was never a real
  requirement"? If yes, the extensive anti-leak comments/allowlist machinery in
  `dictation-payload.ts`/`dictation-start/index.ts` should be revised to say so explicitly instead
  of implying the opposite. If no (my read, given the comments), Critical #1 needs a fix before
  the dictation feature ships to students who might discover it by accident.
