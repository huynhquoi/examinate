# Review: byetoeic wave 2 frontend (after 37fdc4e)

Scope: src/, public/, package.json (77 files changed + many untracked). Method: code read + `tsc -b --noEmit` (clean), `eslint src` (0 errors, 4 pre-existing warnings), `npm run verify:student-bundle` (pass: no TanStack Query, no perfect-freehand, no supabase-client in student static graph).

## Critical
None.

## Important

1. Study mode never scrolls to top on next group. `src/features/practice/components/study-session-view.tsx:29-31` calls `window.scrollTo(0, 0)`, but the scroll container is `<main className="... overflow-y-auto">` inside `h-dvh overflow-hidden` (`components/app-shell/app-shell-layout.tsx:35,72`). The window never scrolls, so the call is a no-op. Scenario: student ticks the last question of a long Part 7 group, Kiểm tra, Tiếp, and lands at the bottom of the next group (sticky player visible, questions off-screen). Fix: ref on `<main>` (or `document.querySelector('main')?.scrollTo(0,0)`) / `scrollIntoView` on the step container keyed by `group.id`.

2. Audio-peaks fetch has no concurrency cap and no abort. `use-audio-peaks.ts` + `audio-peaks-loader.ts`. IntersectionObserver gates per player (good), but a fast scroll through the answers tab / wrong-questions page / history detail (up to 54 groups with audio, each with its own `ReviewGroupCard` player, `review-group-card.tsx:34`) fires N parallel full-file fetches + `decodeAudioData`. Unmount does not abort the fetch (only `alive` flag), so scrolled-past players keep downloading. Product accepted double download, but unbounded parallelism = main-thread decode jank on low-end phones and burst of B2 egress. Fix: small queue (2 concurrent) in `loadAudioPeaks`, pass `AbortController` through `load()` and abort when the last subscriber leaves (or at minimum skip start if not intersecting anymore).

## Minor

3. `use-listening-player.ts` effect at line ~24 resets `playing=false` on src change but does not `pause()`; relies on browser stopping on src swap. Practically fine since callers `key` by group; note only.
4. `listening-waveform.tsx`: `aria-valuemax={Math.round(duration)}` is 0 while duration unknown; slider with `aria-disabled` + `tabIndex=-1` OK. No `lostpointercapture` handler (pointercancel covers most). Arrow step 5 s is fine. `aria-busy` on a slider is unusual but harmless.
5. `audio-peaks-loader.ts`: failure is cached for the page session (documented), so one transient network error leaves flat bars until reload. Acceptable; consider evicting rejected/null entries after a timeout.
6. File size > 200 lines: `routes/vocab.tsx` (227), `features/result/explanation-parse.ts` (225). CLAUDE.md prefers < 200; parser could split vocab part into `explanation-vocab-parse.ts`.
7. `vocab-export-button.tsx`: server 409 would be a `VocabConflictError`, not `PracticeRejectedError`, so user sees generic network message. Low likelihood.
8. `history-page-logic.ts`: `dayGroupLabel` uses `now` captured per call (default `new Date()` at group time); a tab left open across midnight shows stale "Hôm nay". Cosmetic.
9. `use-save-vocab-entries.ts`: `setBusy/setSummary` after unmount in `saveAll` (React 18 no warning, harmless). Status map persists across groups because `ReviewGroupCard` in `study-group-step.tsx` has no `key={group.id}`; keyed by word so still correct, only `examId/groupId` closure is refreshed via deps. OK.
10. Explanation parser: lines after a `Dịch câu hỏi:` label (including `(A) đúng/sai` lines) are absorbed into the collapsed translation until the next label. Nothing is lost, but a layout where answer-analysis follows the translation would be hidden inside "Bản dịch". Only matters for data in that shape.

## Verified OK
- Annotate toolkit: purely client-side (no fetch, no storage of shapes); `useTeacherToolkitAvailable` only reads localStorage key regex `sb-*-auth-token`, then dynamic-imports supabase client + `getSession()`; `AnnotationToolkit` is `lazy()`; student bundle check passes. No new data path. Text shapes rendered via React/SVG (no HTML injection). Esc / Ctrl+Z handlers removed on close; undo skipped while typing.
- XSS: only `dangerouslySetInnerHTML` is pre-existing `ui/chart.tsx` (static ids). Explanation, vocab, translation all rendered as React text.
- Parser does not drop text: malformed rich vocab entries fall back to `stray` lines; simple vocab parse failure falls back to raw lines with label.
- TanStack Query: none in student routes (`app-shell-layout.tsx` only has a comment); bundle verifier passes.
- identityToken: `practice-study-api.ts` and `vocab-api.ts` send only `identityToken`, never `studentId`; no roster listing/autocomplete added.
- Deleted files (history-panel, recent-history-panel, listening-player-loop-controls, home-* old, vocab-card-list-item, vocab-counts-bar, vocab-deck-filter, vocab-search-bar, latest-practice): no dangling imports (grep across src/ and scripts/ clean; tsc clean). A-B loop fully removed from player/shortcuts.
- Study session hook: cancellation flags on all effects, `useSubmitGuard` prevents double check, check failure keeps selections, 403 classification (`practice_closed` vs identity) matches contract.
- Waveform: peaks effect cleans observer, `alive` guard handles src change (state keyed by src), cache capped at 64 entries, OfflineAudioContext falls back 8 kHz -> 44.1 kHz, `computePeaks` handles empty/short buffers, `barHeights` guards empty/zero.
- Dark mode: `DARK_MODE_ENABLED` is true in both `theme-init.js` and store (in sync). Computed contrast: primary fill #b84a30 on #fff8f0 about 5.0:1; ink #e07a5f on card #1f2937 about 4.9:1; muted-foreground #9ca3af on #273449 about 4.9:1. No hard-coded light-only colours (bg-white / slate-50..200 / text-black) found in student code. Note: users with OS dark preference and no stored choice now flip to dark automatically.
- Study "Làm lại" confirm dialog surfaces thrown errors in place; wrong-questions and study routes redirect properly on bad params.

## Unresolved questions
- Is `dictation`/`home`/`vocab` v2 UI covered by manual browser check (user step in plan before deploy)? Only static review done here.
- Should peaks fetch be skipped on `navigator.connection.saveData` / mobile data? Product call.

```json
{ "score": 8, "criticalCount": 0, "decision": "REWORK",
  "acceptanceCovered": [
    "Waveform seekable slider with keyboard + pointer, flat fallback when peaks unreadable [verified: code read]",
    "A-B loop and 3s-back button removed, rate cycles via single button [verified: code read]",
    "Teacher toolkit lazy-loaded, gated by stored session hint + getSession, no student bundle impact [verified: code read + verify:student-bundle]",
    "Study mode: per-group Kiểm tra, skip, complete/reset flow, error classification [verified: code read]",
    "Explanation split into answer/evidence/translation/vocab with no text loss and no HTML injection [verified: code read]",
    "Vocab xlsx export button via identityToken action only [verified: code read]",
    "Dark mode tokens and flag sync, contrast >= 4.5:1 for primary text [verified: code read]"
  ],
  "regressionChecked": [
    "deleted components have no remaining importers (grep + tsc)",
    "TanStack Query absent from student routes (verify:student-bundle)",
    "studentId never in request bodies (practice-study-api, vocab-api)",
    "eslint src: 0 errors",
    "A-B loop removal vs player shortcuts/registry"
  ],
  "contractStatus": "OK",
  "refuted": [],
  "unproven": ["Responsive layout of hub/history/vocab/home v2 and dictation v2 not exercised in a browser"],
  "reachableRegressions": [
    "Study mode: window.scrollTo is a no-op because main is the scroll container, so next group opens scrolled to the bottom (study-session-view.tsx:30)",
    "Peaks loader: unbounded parallel full-file fetch+decode on long review/wrong-question pages, no abort on unmount"
  ] }
```

**Status:** DONE_WITH_CONCERNS
**Summary:** No critical issues; typecheck, lint, student-bundle guard pass. Two important findings (scroll reset no-op in study mode, unbounded peaks fetching) plus minor items.
**Concerns/Blockers:** Decision REWORK only because reachableRegressions is non-empty; both fixes are small. Browser/responsive check still unproven.
