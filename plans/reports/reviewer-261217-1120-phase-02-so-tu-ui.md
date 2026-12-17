# Review: Phase 02 sổ từ UI (uncommitted, feat/vocab-flashcard)

Score 8/10, 0 critical, decision SEALED. typecheck + eslint (vocab, result, dictation components) clean; verify:vocab-text, verify:breadcrumbs pass; deno check on the two edited functions passes; 20k-case fuzz of sentenceAround (<=300 code points, word kept) 0 failures. Did not run verify:student-bundle (needs build); grep shows no tanstack/ts-fsrs/vocab import outside teacher-free student code and no vocab reference in teacher code.

## Findings

### Medium
1. use-vocab-list.ts:38-51 loadMore race. Response is applied whenever `prev.status === 'ready'`, with no check that deck/q/version still match the request. Tap "Tải thêm", switch chip (or reload) before it returns, and the new list reaches ready first: old-filter cards are appended to the new list and `page` is overwritten. Fix: keep a request-key ref (`${deck}|${q}|${version}`) set by the effect, drop the response if it differs; or store deck/q in state and compare.
2. use-vocab-list.ts:61,70 + :42 pagination skips cards after removal. replaceCard (moved out of filter) and removeCard shrink `cards` and `total`, but loadMore still asks server for `page+1` (offset 50*page, ordered created_at desc). Delete 1 of the first 50, press "Tải thêm": old card #51 shifted into the loaded range on the server and is never fetched. Fix: after delete/move-out call reload(), or request page = ceil(cards.length/50)+1 and dedupe by id on append.
3. vocab-card-form-dialog.tsx:71-75 (+144). If `deck-list` fails when opening EDIT, catch sets decks=[] and deckId=null; Save is enabled (decks !== null) and sends `deckId: null`, silently moving the card to "Chưa phân loại". Fix: in edit mode keep `mode.card.deckId` on failure (or leave decks null and show error + retry so Save stays disabled). Capture mode loses the remembered deck on failure, harmless.

### Low
4. use-selection-capture.ts:43-44 sameCapture ignores `source`. Same word + identical sentence + same host in two questions (identical option text, e.g. Part 5 "on time" in Q1 and Q2) keeps the first capture, so card gets Q1's questionId. Fix: compare source fields too.
5. vocab-capture-provider.tsx:38 `container={draft?.host}` flips to undefined as soon as draft is cleared, so the closing dialog (inside the sheet) re-portals into body mid exit-animation (visual flash; I did not run it, uncertain). Fix: keep the last host in a ref for the dialog container.
6. vocab-capture-provider.tsx:25-30 + vocab-save-bar.tsx:18. Bar button is unmounted while dialog is open, so Radix return-focus targets a detached node: focus drops to body inside the sheet for keyboard/AT users. Also `aria-live` wrapper mounts together with its content, so "Đã lưu" is likely not announced. Fix: keep a persistent live region mounted by the provider; focus the sheet/zone on close.
7. cloze-transcript.tsx:36-45 correct blanks become plain spans: lose `aria-label="Ô trống N"` and fixed width (also on teacher page). Add `aria-label`/`title` or visually-hidden prefix.
8. use-vocab-list.ts:50 loadMore error swallowed; button just re-enables. Show message.
9. vocab.tsx:147 create deck: URL gets new id while summary is still old, so `stale` forces ALL, fires a list fetch for ALL, then re-fetches for the new deck. Wasteful, not wrong. Fix: reload decks first then setParam, or treat unknown id as valid while decks.reload is pending.

### Nit
10. vocab.tsx:154-159 confirm dialog text flips to the card variant during exit animation once `confirm` is null; keep last value.
11. highlight-word.ts:10 highlights substrings inside longer words ("art" in "party"); consider `(?<![\p{L}\p{N}])...(?![\p{L}\p{N}])`.
12. vocab.tsx:22-31 `?deck=` (empty) is sent to server as `deck:''` before the deck list arrives (error flash, self-heals). Treat empty as ALL.
13. vocab-search-bar.tsx:18 theoretical: URL update from the debounce landing after one more keystroke would reset input to the older query (window of one tick; uncertain, I did not reproduce).

## Verified OK (read the code path)
- Offset math: Range.toString length == textContent offsets; sentinel approach survives NFC/whitespace collapse; windowAround snaps to spaces, always <=300 code points and keeps the word; Mr./Ms./Dr. rejoin works for both Segmenter and regex fallback.
- Zone: end must be inside same zone; selection leaving zone returns null; zone attrs are inert on teacher pages (provider only in PracticeShell, which is inside RequireIdentity); no `vocab` call from teacher code.
- Radix: sheet onInteractOutside fix is correct and needed (DismissableLayer pointer-outside is React-tree based; DialogContentModal already preventDefaults focus-outside). Nested vocab dialog is top layer, so Escape and pointer handling hit it first; sheet ignores outside pointer while it is open.
- NEVER #7: 403/409/4xx never clear the token or redirect (callVocab only throws PracticeRejectedError/VocabConflictError). #2: no questions table access (server untouched here). No TanStack in student routes.
- Payload change additive: examId on AttemptRow/select already present; dictation detail select already has exam_id/group_id; client types optional.
- CLAUDE.md edits match migration 20261216090000 (unique indexes, dual FK set null (deck_id), caps 50/1000, vocab_deck_summary RPC, ON DELETE SET NULL on exam/group/question).
- Deliberate deviations: all acceptable (capturableWord, token read in api module like other clients, extra frame/search-bar files keep files <200 lines, onInteractOutside, title rejoin, text spans for correct blanks modulo item 7).

## Not covered
Real iOS/Android selection collapse behavior and sheet interaction in a browser (desktop was tested by tester); reasoning above is from code and Radix internals.

## Unresolved questions
- Is losing the stale `captured.source` (item 4) worth the one-line fix now, or defer to Phase 03?

## Re-check

Typecheck and verify:vocab-text pass. All fixes read and confirmed:
- M1 use-vocab-list.ts:29,33,51,74,82: filterKey ref set per load effect (deck|q|version), captured by loadMore; stale success and error both dropped. Confirmed.
- M2 use-vocab-list.ts:53-68,78: page from known.size, dedupe by id, up to 2 pages. Traced delete-1-of-50: page 1 adds the shifted card, page 2 fills the rest. Dedupe also covers server-side inserts. No new bug found; `added.length === 0` break is safe because known only grows.
- M3 vocab-card-form-dialog.tsx:48,73-77,97,126-131: edit omits deckId on failure; server update-action.ts iterates only keys present in body, so omission leaves deck untouched. saveLastDeck skipped. Confirmed.
- L4 use-selection-capture.ts:43-49 source compared (JSON.stringify, fine for small flat objects). Confirmed.
- L5 vocab-capture-provider.tsx:13,28,44 dialogHost kept after draft clears. Confirmed.
- L8, confirmOpen split (vocab.tsx:36-39,160-168), `|| DECK_ALL` (vocab.tsx:22), N11 highlight-word.ts:6-10 (whole-word with substring fallback is sound). Confirmed.
No new bugs introduced. Remaining deliberate leftovers: L6, L7, L9, N13 (low/nit, accepted).
Verdict updated: score 9, SEALED.
