# Review: Cập nhật từ Excel (feat/xlsx-content-update)
Score 8/10. Critical 0. Decision: SEALED-able after considering the 2 important items (neither is a data-loss/security hole).

## Verified OK
- Owner gate: index.ts runs getUser -> examId from multipart -> ownsExam BEFORE handleXlsxUpdate; both xlsx actions share the gate. No parsing/DB work for non-owners (only the body-form parse for examId).
- RPC: search_path '', fully-qualified tables, revoke from public/anon/authenticated, grant service_role only, owner re-check inside, row-count = payload length (catches unknown/foreign/duplicate ids), single plpgsql txn, touches only text columns (never audio/image/dictation_template/structure, never practice_* rows).
- diffHash: SHA-256 over examId + rows to write + current DB values of those rows; recomputed server-side from the uploaded file on apply, so different file / drifted DB / other exam => 409. Client never sends parsed content.
- Guard enforced server-side on apply (422), not only in the UI. Zero-change short-circuit before hash is harmless.
- Matching: groups by (part, order), questions by question_no with group part/order cross-check, both directions (extra and missing) reported. Normalization symmetrical (trim + CRLF), null==''. Guard normalization strong, skips Q1-31.
- UI: request counter discards late previews; reset() bumps it so a late preview cannot resurrect after apply; useSubmitGuard prevents double submit; input disabled while previewing/applying; drafts discarded + query invalidated on success; panel locked while dirty groups exist. TanStack use stays under /teacher.
- All new files < 200 lines (max 189). Comments one-line English, no phase history.

## Important
1. TOCTOU between read and write (xlsx-update-action.ts:~121 load vs :~170 rpc; migration SQL update ... where g.id = x.id). Hash proves DB == preview only at the moment of load; a concurrent `save-group` (same teacher, 2nd tab) landing between load and RPC is silently overwritten by the file version. Window is ms and same-owner only, so not critical. Fix (optional): pass old values (oldGroups/oldQuestions already computed) in payload and add `and (g.passages, g.transcript) is not distinct from (x.old_...)` to the WHERE so row-count mismatch => existing 409; or `select ... for update` of the exam row in RPC and reload inside.
2. Dead-end after stale/failed preview (use-xlsx-update.ts:56-60, xlsx-update-panel.tsx:~54 `key={u.file ? 'picked' : 'empty'}`). After 409 stale_preview, setPreview(null) but file stays set, so the <input> keeps the same key and the browser does not fire onChange when the user re-selects the SAME file; the only way to re-preview is choose another file or reload. Same for a transient preview error (network). Fix: on StalePreview call `void pick(file)` automatically (re-preview), or add a "Xem trước lại" button, or reset key on error (`u.file && !u.error`).
3. Body read before any size cap (index.ts:35 `req.clone().formData()` then readUpload `req.formData()` -> tooLarge). The 5 MB cap is checked only after the whole multipart body is buffered, twice (clone tees). An authenticated teacher (or stolen token) can force large allocations in the isolate before the owner gate; also happens pre-ownership. Mitigate: reject early on `Content-Length > MAX_XLSX_BYTES + slack` in index.ts for xlsx actions before formData(); optionally read examId from a query param so the multipart is parsed once, after the gate.

## Nit
- xlsx-update-diff.ts:14 re-export `excerpt, hashUpdatePlan` exists only so verify script/action import from one place; action imports hashUpdatePlan via diff, fine, but it is an indirection—import from -text directly and drop the re-export.
- RPC: non-uuid ids cast error (22P02) would map to generic 500 db_error; unreachable (ids come from DB/auth), ignore.
- Guard blind spot (by design, warned in UI): a same-exam file with a rewritten ANSWER KEY only (0 text change) is not blocked; it relies on the ack checkbox + answerChanges list. Acceptable; consider requiring ack text count if > N answer changes.
- bad_file message appends raw library error (known, pre-existing).
- apply 400 `invalid_workbook`/`structure_mismatch` responses don't go through UI stage mapping, but UI always previews first so unreachable in normal flow.
- preview returns submittedAttempts count only when answers change: fine, no PII.

## Contracts
Existing edit-exam actions (read/save-group/upload-media) unchanged in behavior; import-exam read refactor is behavior-preserving (same errors/size cap, shared helper). validateExam/checkPassages new options default to old behavior. contractStatus OK.

**Status:** DONE_WITH_CONCERNS
**Summary:** No critical issues; security/integrity design sound (owner gate, hash binding, RPC grants, row-count check).
**Concerns:** 3 important items above (TOCTOU overwrite window, re-preview dead-end for same file, body buffered before size cap).
