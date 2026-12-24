# Review: byetoeic wave2 fixes (4 items)

Verdict: all 4 fixes correct. No critical/important issues. 3 minor notes.

## 1. audio-peaks-loader.ts — correct
- Slot leak: none. `acquire()` resolves before `try`, `release()` in `finally` covers abort/throw/!ok/decode error (L43-55).
- Cap: `release()` hands slot directly to next waiter without touching `running` (L26-31); `running` never > 2.
- Aborted-while-queued: job still waits its turn, then L45 returns null and releases immediately. No deadlock, no fetch. Slight latency (queued dead jobs each take one microtask hop) — negligible.
- Abort mid-decode: `decodeAudioData` is not abortable; slot held until decode finishes. Bounded, acceptable.
- Resubscribe right after abort: `unsubscribe` deletes entry synchronously (L84) so next subscribe builds fresh entry + fresh controller. Old job's null goes to nobody.
- Two players same src: refcount correct; abort only at users==0.
- Evicted by MAX_CACHED in flight (L62-63): holders keep `e`; unsubscribe still aborts, `cache.get(src) === e` guard prevents deleting a newer entry. OK.
- Minor (L82): `settled` flips in `.finally`, one microtask after `load` returns. Unsubscribe in that window aborts a finished job (no-op) and evicts a good cached result -> one redundant refetch later. Harmless.
- Minor (L63): MAX_CACHED eviction is FIFO of in-flight entries too; evicted entry + new subscriber for same src = duplicate download. Needs >64 distinct srcs; theoretical.

## 2. use-audio-peaks.ts — correct
- Aborted null never shown: `.then` guarded by `sub !== current` (L24); an unsubscribed sub is set null so its null is dropped; resubscribe creates a new `current`, old callback also dropped. Visible player is always subscribed (sub non-null) so its entry cannot be aborted. A still-visible player only gets null for genuine failure (cached, as documented).
- Unsubscribe after resolve (cleanup): `settled` true -> no abort. Good.
- StrictMode: effect mount -> cleanup (io.disconnect, stop) -> remount creates a fresh observer; IO callbacks are async so the first observer never fires after disconnect. No leaked subscription.
- `src` change: new effect, old sub released, `state.src !== src` yields undefined. Good.
- Minor (L19): `entries[entries.length-1]` is right (latest state). If isIntersecting toggles on/off rapidly, subscribe/abort churn creates repeated entries (each abort -> restart download from zero). Acceptable; rootMargin 200px limits it.

## 3. study-session-view.tsx:29-32 — correct
`<main className="... overflow-y-auto">` (app-shell-layout.tsx:72) is the scroll container; `document.querySelector('main')` hits it. Fine (assumes single `<main>` in the DOM; none other seen).

## 4. student-home / practice-study — correct, no leak
- home-progress.ts: runs only after `resolveIdentity` + `rejectIdentity()` (index.ts:26-27), so identity errors are never masked. Log has only `error.code`, no student id/message. Response adds `progress: null` only. Client `parseProgress` -> undefined; student-home.tsx:34-40 renders HomeProgressUnavailable, streak banner null-safe.
- Note: null also masks transient RPC failures as "unavailable" (logged) — intended trade-off.
- study-input.ts:32: clamp [0,900] after round; non-finite still 'invalid'; null/undefined -> null. Correct.
- `loadAudioPeaks` has no remaining references.

**Status:** DONE
**Summary:** All four fixes are correct: semaphore has no leak/overrun/deadlock, refcount+abort races are handled, aborted nulls are never surfaced, student-home change is safe. Only 3 harmless minor notes.
**Concerns/Blockers:** none (verify suite not run, per instructions).
