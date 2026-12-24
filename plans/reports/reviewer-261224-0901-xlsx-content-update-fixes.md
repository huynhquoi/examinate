# Re-inspection: xlsx content update fixes

## Fix 1 TOCTOU (migration + action + SQL test) - OK
- UPDATE WHERE uses row-constructor `is not distinct from`: NULL-safe. old_* undefined in JSON -> NULL; stored NULL matches.
- passages: column is `not null default '[]'` + array CHECK, so coalesce(old,'[]') never masks a real mismatch; jsonb equality is key-order/whitespace normalized. loadExamContent normalizes non-array to [] harmlessly.
- correct_answer cast ::text vs text old value: ok.
- Old values come from the same load that produced the diff (apply request), so window load->RPC is closed; preview->apply covered by diffHash.
- Mismatch -> row_count short -> XLSX_TARGET_MISMATCH (22023) -> 409. Exception rolls back group update too.
- SQL tests: _stale payload built before mutation; question edit and group edit each refused with 22023 and assert no write on other rows; values restored between cases. Proves refusal and no write (by reading; not executed by me).

## Fix 2 re-preview after error - OK
- 409 -> StalePreviewError -> preview cleared, ack reset, error shown; panel shows "Xem trước lại" (file && !preview). File input key remounts on error so same file re-pickable. Non-stale errors keep preview, apply retryable.

## Fix 3 early 413 - OK with note
- Missing/chunked/NaN Content-Length -> declared 0/NaN -> check skipped; tooLarge(file) cap in readUpload still enforces 5 MB. Cap holds.
- Low: index.ts `req.clone().formData()` buffers the body before that later cap for chunked uploads (early check only helps declared length). Platform body limit is the backstop. Not blocking.

## Blast radius
Non-xlsx actions unchanged; tsc clean. Did not run e2e/SQL (tester).

Score 9. Decision SEALED. Verdict: plans/261223-2059-cap-nhat-de-tu-excel/evidence/inspection-verdict.json
