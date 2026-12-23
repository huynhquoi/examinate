# Phase 02 — Lưu từ và trang sổ từ

## Context Links
- [plan.md](plan.md) · [phase-01](phase-01-backend-so-tu.md) (hợp đồng API thẻ + bộ) · [research](../reports/researcher-261216-1958-ts-fsrs-va-boi-den-mobile.md) §4
- Hiện tại: `src/routes/practice-shell.tsx` (NAV, `<Outlet/>`), `src/app.tsx`, `src/routes/student-breadcrumbs.ts`,
  `src/features/result/components/review-group-card.tsx` + `review-question-card.tsx`,
  `src/features/dictation/components/dictation-result-view.tsx`, `src/features/dictation/dictation-history-api.ts`
  (khuôn API client), `src/features/dictation/use-dictation-history.ts` (khuôn hook), `src/components/ui/sheet.tsx`,
  `src/components/leave-attempt-confirm-dialog.tsx` (khuôn AlertDialog), `src/components/filter-chip.tsx`,
  `src/features/exam/use-answer-store.ts` (`safeLocalStorage`), `src/features/practice/practice-identity-store.ts` (khuôn store)

## Overview
- Priority: P2. Status: completed (2026-12-17). Effort: 10h. Phụ thuộc: 01.
- Bôi đen ở 3 màn xem lại → thanh "Lưu từ" cố định đáy → hộp lưu có chọn bộ. Route `/vocab`: lọc theo bộ, tạo/đổi
  tên/xoá bộ, tìm, sửa, chuyển bộ, xoá, thêm tay. Sửa CLAUDE.md cho nhóm route học viên thứ 5.
- Code theo research trước; **QA trên máy thật ở CUỐI phase** (user test iPhone Safari + Android Chrome qua IP LAN).
  Phase chỉ xong khi user báo kết quả.

## Key Insights
- **Trang GV dùng lại component:** `routes/teacher/teacher-practice-attempt.tsx → PracticeResultView →
  QuestionDetailSheet → ReviewGroupCard → QuestionCard`; `routes/teacher/teacher-dictation-attempt.tsx →
  DictationResultView`. GV không có `identityToken` → cổng bôi đen = SỰ CÓ MẶT của provider (chỉ ở `PracticeShell`),
  không phải cờ trong từng component. Vùng đánh dấu trong DOM trang GV là trơ.
- **2/3 màn practice nằm trong `QuestionDetailSheet` = Radix `Dialog` modal**: body `pointer-events: none`, focus
  trap, click ngoài = đóng sheet. Thanh gắn ở `body` sẽ không bấm được và bấm vào làm đóng sheet. → thanh portal
  vào `zoneEl.closest('[role="dialog"]') ?? document.body` (`createPortal`), hộp lưu dùng `Dialog.Portal
  container={host}` — giữ DOM bên trong sheet.
- **Thiếu `examId` ở 2 màn:** `PracticeResult` (`/history/:id`, `/practice/:id/result`) và `DictationAttemptDetail`
  không có. Thêm field ADDITIVE vào payload: `_shared/practice-review-payload.ts` (+`examId`; dùng bởi `practice-submit`,
  `practice-history`, `teacher-attempt-detail`) và `dictation-history/detail-action.ts` (+`examId`, `groupId` — row đã
  select sẵn). Type client để optional: function cũ trong cửa sổ deploy → vùng đó chỉ không bôi đen được, không vỡ.
- **State bôi đen ở provider bọc `<Outlet/>`**: provider re-render không render lại `children` (cùng element ref) →
  text node của đoạn văn không bị dựng lại → selection không mất. Không cần `React.memo` rải rác.
- `selectionchange` chỉ bắn trên `document`; debounce 200ms; cache chữ + câu NGAY lúc đó (tap nút làm selection
  collapse trên iOS). Hộp lưu giữ bản sao riêng — mở hộp làm selection đổi → thanh ẩn nhưng hộp không mất dữ liệu.
- **Bộ trong hộp lưu:** `<select>` gồm các bộ + "Chưa phân loại", nạp `deck-list` khi mở hộp (một request nhỏ). Nhớ bộ
  vừa chọn bằng `safeLocalStorage` (khoá `examinate:vocab-last-deck`); bộ đã nhớ không còn trong danh sách → về "Chưa
  phân loại". **Không tạo bộ ngay trong hộp** (bản đơn giản nhất): tạo bộ ở `/vocab`.
- **Chuyển bộ = trường "Bộ" trong hộp Sửa** (cùng `<select>`, gửi `update {deckId}`) — không thêm hộp riêng.
- Từ unique trên mọi bộ → lưu từ đã có ở bộ khác báo "Từ này đã có trong sổ (bộ …)" + link tới thẻ cũ, không tạo bản sao.
- Màn đang làm KHÔNG có vùng đánh dấu → listener toàn cục vô hại ở đó (D1).
- Không có thư viện toast → thanh tự hiện trạng thái "Đã lưu" 2 giây.
- `noindex` toàn cục trong `index.html` (dòng 7–8) đã phủ `/vocab` — chỉ xác nhận, không sửa.
- QA qua LAN: Vite ưu tiên biến môi trường shell hơn file `.env` → `VITE_SUPABASE_URL=http://<IP-LAN>:55321 npm run dev
  -- --host` không cần sửa file. Media ký theo `127.0.0.1` nên audio/ảnh không tải trên điện thoại — không ảnh hưởng QA
  bôi đen (chỉ cần chữ).

## Requirements
- Vùng: `ReviewGroupCard` (gốc card: `data-vocab-zone="practice"`, exam, group), `QuestionCard` (`data-vocab-question`),
  `DictationResultView` (`data-vocab-zone="dictation"`, exam, group). Chỉ gắn khi có `examId` (+ `groupId` dictation).
- Chọn hợp lệ: không collapse, chữ không rỗng, ≤ 60 ký tự, ≤ 4 từ, nằm trong vùng. Câu ngữ cảnh: `Intl.Segmenter('en',
  { granularity: 'sentence' })`, fallback regex `[.!?]`; gộp khoảng trắng; > 300 ký tự → cửa sổ quanh từ.
- Thanh: cố định đáy, `padding-bottom: env(safe-area-inset-bottom)`, `select-none`, `onPointerDown={e =>
  e.preventDefault()}`, `aria-live="polite"`, nút `Lưu "word"`. Sau lưu: `getSelection()?.removeAllRanges()`.
- Hộp thẻ (một component cho 3 chế độ: từ bôi đen / thêm tay / sửa): từ (bắt buộc), nghĩa, câu ngữ cảnh, bộ. 409 trùng
  → message + link `/vocab?q=<word>`; 409 trần → message server; 403 → message server. Chặn bấm đúp bằng `useSubmitGuard`.
- `/vocab` (URL `?deck=<id|uncategorized>&q=`):
  - Hàng chip (`FilterChip`): "Tất cả (n)", từng bộ "(n)", "Chưa phân loại (n)" — số từ `deck-list`; nút "Tạo bộ".
  - Đang chọn một bộ: nút "Đổi tên", "Xoá bộ" — xác nhận ghi rõ "N thẻ trong bộ sẽ chuyển về Chưa phân loại, lịch ôn
    giữ nguyên".
  - Tìm theo từ (debounce 300ms, đồng bộ `?q=`), "Thêm từ" (bộ mặc định = bộ đang lọc), danh sách 50/trang + "Tải thêm",
    sửa/chuyển bộ, xoá thẻ (xác nhận). Số "đến hạn" của bộ đang lọc lấy từ `deck-list` (nút "Ôn tập" thuộc phase 03).
  - Mỗi thẻ: từ, nghĩa hoặc "Chưa có nghĩa", câu ngữ cảnh tô đậm từ, tên bộ (khi lọc "Tất cả"), nguồn. Trống → hướng dẫn
    "Bôi đen một từ ở màn xem đáp án hoặc lịch sử để lưu".
  - Sau mọi thao tác ghi → nạp lại `deck-list` + trang hiện tại.
- Nguồn (đã chốt): `examId` có + `!examHidden` → link "Mở đề" (`practice` → `/practice/:examId`, `dictation` →
  `/dictation/:examId`); đề ẩn → tên đề + "(đề đã ẩn)"; đề xoá → "(đề đã xoá)", không link. Snapshot câu luôn hiện.
- KHÔNG TanStack Query (§7): state React thuần như `use-dictation-history.ts`.

## Architecture
```
selectionchange (document) ─debounce 200ms─▶ useSelectionCapture()
   collapsed / rỗng / ngoài [data-vocab-zone] / >60 ký tự / >4 từ ─▶ null
   zone = node.closest('[data-vocab-zone]'); qid = closest('[data-vocab-question]') (trong zone)
   block = closest('p,li,div,td'); offset bằng Range; sentenceAround(block.text, start, end) ≤300
   ─▶ { word: normalizeVocabWord(text), sentence, source:{kind, examId, groupId, questionId}, host }
VocabCaptureProvider (bọc <Outlet/> trong PracticeShell)
   ├─ createPortal(VocabSaveBar, host)        host = zone.closest('[role="dialog"]') ?? document.body
   └─ VocabCardFormDialog (Dialog.Portal container=host)
         mở ─▶ vocabDeckList ─▶ VocabDeckSelect (mặc định = readLastDeck() nếu còn tồn tại)
         lưu ─▶ vocabCreate {…, deckId} ─▶ saveLastDeck(deckId); removeAllRanges(); thanh "Đã lưu"
/vocab ─ useVocabDecks() ─▶ deck-list ─▶ VocabDeckFilter (chips + tạo/đổi tên/xoá bộ)
       └ useVocabList({deck, q, page}) ─▶ list ─▶ VocabCardListItem × n (sửa/chuyển bộ ─▶ update, xoá ─▶ delete)
Trang GV: không có provider ─▶ không listener ─▶ data-vocab-* trơ
```
API client `src/features/vocab/vocab-api.ts` theo `dictation-history-api.ts`: `fetch(withFunctionRegion('vocab'))`,
action TRONG body (guard `verify:action-contract`), 4xx → `PracticeRejectedError(message)`, riêng 409 →
`VocabConflictError(code, message, cardId?)`, body null → `MalformedPayloadError`. Nếu file > 200 dòng → tách
`vocab-deck-api.ts` cho 4 action bộ.

## Related Code Files
**Tạo**
- `src/features/vocab/vocab-types.ts` — `VocabCard`, `VocabDeck`, `VocabDeckSummary`, `VocabDeckFilter`, `VocabSource`
- `src/features/vocab/vocab-api.ts` — 8 action thẻ + bộ (phase 03 thêm `due`/`review`)
- `src/features/vocab/last-vocab-deck-store.ts` — `readLastDeck`/`saveLastDeck` qua `safeLocalStorage`
- `src/features/vocab/highlight-word.ts` — tách câu thành đoạn thường/đoạn trùng từ (không phân biệt hoa thường)
- `src/features/vocab/use-vocab-list.ts` — state danh sách theo bộ/tìm/trang, `reload()`
- `src/features/vocab/use-vocab-decks.ts` — state `deck-list` + tạo/đổi tên/xoá bộ
- `src/features/vocab/capture/vocab-zone.ts` — `vocabZoneProps`, `vocabQuestionProps`, `readVocabSource(node)`
- `src/features/vocab/capture/selection-sentence.ts` — thuần: `isCapturableText`, `sentenceAround`, cắt 300
- `src/features/vocab/capture/use-selection-capture.ts` — listener + debounce + đọc DOM
- `src/features/vocab/capture/vocab-capture-provider.tsx` — state, portal host, thanh + hộp
- `src/features/vocab/components/vocab-save-bar.tsx` — thanh đáy
- `src/features/vocab/components/vocab-card-form-dialog.tsx` — hộp lưu/thêm/sửa (gồm trường bộ)
- `src/features/vocab/components/vocab-deck-select.tsx` — `<select>` bộ + "Chưa phân loại"
- `src/features/vocab/components/vocab-deck-filter.tsx` — chip bộ + nút tạo/đổi tên/xoá
- `src/features/vocab/components/vocab-deck-form-dialog.tsx` — tạo/đổi tên bộ
- `src/features/vocab/components/vocab-card-list-item.tsx` — 1 thẻ + nguồn + hành động
- `src/features/vocab/components/vocab-confirm-dialog.tsx` — xác nhận dùng chung (xoá thẻ, xoá bộ; khuôn AlertDialog)
- `src/features/vocab/components/vocab-dialog-frame.tsx` — khung dialog dùng chung (thêm ngoài plan: hộp lưu/sửa/bộ/xác nhận cùng một vỏ)
- `src/features/vocab/components/vocab-search-bar.tsx` — ô tìm theo từ, debounce 300ms đồng bộ `?q=` (thêm ngoài plan: giữ `routes/vocab.tsx` < 200 dòng)
- `src/routes/vocab.tsx` — trang `/vocab` (chỉ ghép component + hook)

**Sửa**
- `src/routes/practice-shell.tsx` — NAV `{ to: '/vocab', label: 'Sổ từ vựng', icon: BookMarked }`; bọc `<Outlet/>` bằng provider
- `src/app.tsx` — `<Route path="/vocab" element={<VocabPage />} />` trong khối `RequireIdentity`/`PracticeShell`
- `src/routes/student-breadcrumbs.ts` — `{ pattern: '/vocab', crumbs: [{ kind: 'static', label: 'Sổ từ vựng' }] }`
- `src/features/result/components/review-group-card.tsx` — prop `examId?: string` → `vocabZoneProps` ở gốc card
- `src/features/result/components/review-question-card.tsx` — `vocabQuestionProps(q.id)` ở gốc
- `src/features/result/practice-result/question-detail-sheet.tsx` + `practice-result-view.tsx` — truyền `result.examId`
- `src/features/practice/practice-types.ts` — `PracticeResult.examId?: string`
- `src/features/practice/components/exam-answers-tab.tsx` — truyền `examId` cho `ReviewGroupCard`
- `src/features/dictation/components/dictation-result-view.tsx` — prop `source?: { examId; groupId }` → vùng
- `src/routes/dictation-group-result.tsx` (id từ route) + `src/routes/dictation-attempt.tsx` (id từ payload)
- `src/features/dictation/dictation-types.ts` — `DictationAttemptDetail.examId?`, `groupId?`
- `supabase/functions/_shared/practice-review-payload.ts` — `examId: row.exam_id` (additive)
- `supabase/functions/dictation-history/detail-action.ts` — `examId`, `groupId` (additive)
- `scripts/verify-practice-history-fn.ts` + `scripts/verify-dictation-submit.ts` — kiểm field mới có trong detail
- `scripts/verify-action-contract.ts` — cặp `{ fn: 'vocab', client: 'src/features/vocab/vocab-api.ts' }` (+ `vocab-deck-api.ts` nếu tách)
- `scripts/verify-breadcrumbs.ts` — case `/vocab`
- `scripts/verify-vocab-text.ts` — case `sentenceAround`, cắt 300, `isCapturableText`, `highlightWord`
- `CLAUDE.md` — §2 NEVER #5, §4, §7 (bước 8)

## Implementation Steps
1. Payload additive (2 file function) + verify kiểm field; `deno check` 2 function.
2. `vocab-types.ts`, `vocab-api.ts`, `last-vocab-deck-store.ts`; nối `verify-action-contract.ts`.
3. `capture/selection-sentence.ts` + `highlight-word.ts` (thuần) + mở rộng `verify-vocab-text.ts`.
4. Bôi đen theo research §4: `capture/vocab-zone.ts`, `use-selection-capture.ts`, `vocab-save-bar.tsx`,
   `vocab-deck-select.tsx`, `vocab-card-form-dialog.tsx`, `vocab-capture-provider.tsx`. Comment một dòng ở chỗ chọn host
   (lý do Radix modal) và chỗ cache selection.
5. Gắn vùng vào 3 component + truyền `examId`/`source` từ các màn học viên.
6. `/vocab`: `use-vocab-decks.ts`, `use-vocab-list.ts`, `vocab-deck-filter.tsx`, `vocab-deck-form-dialog.tsx`,
   `vocab-confirm-dialog.tsx`, `vocab-card-list-item.tsx`, `routes/vocab.tsx`; route + NAV + provider + breadcrumb +
   `verify-breadcrumbs.ts`.
7. Thử desktop: `npm run dev`; bôi đen ở 5 màn (tab Đáp án, kết quả luyện, `/history/:id`, kết quả + lịch sử dictation) →
   chọn bộ → lưu → thẻ đúng bộ ở `/vocab`; mở hộp lần sau nhớ bộ cũ; xoá bộ đó → hộp về "Chưa phân loại"; chuyển thẻ
   giữa bộ; xoá bộ → thẻ về "Chưa phân loại". Đăng nhập GV, mở lượt học viên → bôi đen KHÔNG có thanh; màn `do` → không.
8. CLAUDE.md: §2 NEVER #5 "**bốn** nhóm route" → **năm**, thêm `/vocab*`; "gate ở `/` chia sẻ cho cả ba route con" →
   cả bốn; mục (3) thêm câu: `/vocab*` KHÔNG qua `is_disabled` — sổ từ là ghi chú của học viên (snapshot ≤ 300 ký tự),
   ẩn đề chỉ ẩn link "Mở đề". §4: khối `vocab_decks` + `vocab_cards` (cột, snapshot, FSRS, bộ cùng chủ bằng FK kép
   `on delete set null (deck_id)`, trần 1000 thẻ / 50 bộ bằng trigger, RPC `vocab_deck_summary`, không đọc
   `questions`). §7: danh sách route học viên thêm `/vocab*`.
9. **QA trên máy thật (CUỐI phase, user cầm máy):**
   - Implementer chuẩn bị: `lsof -nP -iTCP:55321 -sTCP:LISTEN` (Kong phải nghe `*`/`0.0.0.0`, không chỉ `127.0.0.1`);
     `ipconfig getifaddr en0` lấy IP LAN; `VITE_SUPABASE_URL=http://<IP-LAN>:55321 npm run dev -- --host`; tạo học sinh
     placeholder `[QA] Hoc vien thu` ở trang GV local (không reset DB, xoá sau QA); có sẵn 1 đề có passage/transcript và
     1 lượt dictation đã nộp. Gửi user URL `http://<IP-LAN>:5173` + checklist.
   - User test trên iPhone Safari + Android Chrome: (a) nhấn giữ chọn từ → thanh hiện ≤ 300ms sau khi ổn định, menu hệ
     điều hành không che thanh; (b) bấm thanh lưu đúng từ dù selection đã collapse; (c) kéo tay cầm không nhấp nháy; (d)
     trong `QuestionDetailSheet` thanh + hộp bấm được, sheet không tự đóng; (e) safe-area iPhone; (f) câu ngữ cảnh đúng 1
     câu; (g) chọn bộ, nhớ bộ lần sau; (h) `/vocab` dùng được một tay (chip cuộn ngang, hộp sửa/chuyển bộ, bàn phím không
     che nút lưu).
   - Ghi kết quả vào "Kết quả QA thiết bị". **Dự phòng:** (d) hỏng → hộp lưu dạng panel inline trong sheet thay cho
     dialog; bôi đen gốc không dùng được trên một nền tảng → DỪNG, báo user (tap-chọn-từ đã bị loại ở research cho v1).
   - Kong chỉ nghe `127.0.0.1` → báo user trước khi đổi gì ở cấu hình local. KHÔNG dùng tunnel công khai (lộ nội dung đề).
10. Commit tách: `feat: thêm examId vào payload xem lại`, `feat: bôi đen lưu từ ở màn xem lại`, `feat: trang sổ từ và bộ
    từ vựng`, `docs: CLAUDE.md nhóm route sổ từ`. KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] Payload `examId`/`groupId` + verify
- [x] API client + types + store bộ cuối + action-contract
- [x] Helper thuần + verify offline
- [x] Provider + hook + thanh + hộp lưu có chọn bộ
- [x] Gắn vùng 3 component + truyền id
- [x] Trang `/vocab`: chip bộ, tạo/đổi tên/xoá bộ, tìm, sửa/chuyển bộ, xoá, thêm tay + route + NAV + breadcrumb
- [x] Thử desktop: 5 màn học viên, trang GV, màn `do`, luồng bộ
- [x] CLAUDE.md §2 #5, §4, §7
- [x] QA máy thật — user báo kết quả (a)–(h)

## Success Criteria
- `npm run verify:offline` xanh (gồm `verify:vocab-text`, `verify:breadcrumbs`, `verify:student-bundle`,
  `verify:action-contract`).
- `npm run verify:practice-history`, `npm run verify:dictation-submit`, `npm run verify:teacher-attempt-detail` xanh.
- `npm run typecheck && npm run lint && npm run build` sạch; file mới < 200 dòng.
- `grep -rln "vocabZoneProps\|vocabQuestionProps" src` → chỉ 3 file review + `vocab-zone.ts`.
- `grep -rn "VocabCaptureProvider" src` → chỉ `practice-shell.tsx` + file định nghĩa.
- Thử desktop bước 7 đạt. **User báo QA (a)–(h) đạt trên cả 2 nền tảng, hoặc đạt sau khi áp dự phòng.**
- `npm run verify:all` xanh.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| iOS/Android xử lý selection khác research (chưa thử máy thật) | TB / Cao | Code đúng research §4; QA máy thật cuối phase; dự phòng panel inline; dừng + báo nếu không dùng được |
| Thanh/hộp trong Radix Sheet không bấm được hoặc đóng sheet | TB / TB | Portal vào `[role="dialog"]`; thử desktop bước 7; QA (d) |
| Kong local không nghe trên LAN → không QA được | Thấp / TB | Kiểm `lsof` trước; báo user, không tự đổi cấu hình, không tunnel công khai |
| Re-render làm mất selection | Thấp / TB | State ở provider bọc `<Outlet/>`; không truyền state xuống trang |
| Đổi payload 3 function chung builder làm vỡ màn khác | Thấp / TB | Chỉ THÊM field; verify 3 function liên quan |
| Cửa sổ deploy: frontend mới + function cũ thiếu `examId` | TB / Thấp | Prop optional → chỉ tắt bôi đen ở màn đó tới khi deploy function |
| Bộ đã nhớ bị xoá ở máy khác | Thấp / Thấp | Hộp kiểm bộ còn trong `deck-list`, không → "Chưa phân loại" |
| Bỏ sót chỗ sửa NEVER #5 / §7 | TB / TB | Bước 8 liệt kê đúng câu; reviewer đối chiếu |

## Security Considerations
- Trang GV không bao giờ gọi `vocab` (không provider, không token) — kiểm bằng grep + thử tay.
- Không đọc thêm nội dung đề: câu ngữ cảnh lấy từ DOM màn xem lại vốn đã được phép thấy (§8).
- Field payload mới (`examId`, `groupId`) là id công khai với chủ lượt, không phải nội dung đề.
- `localStorage` chỉ giữ id bộ của chính em đó (không phải credential); id lạ/bộ người khác → server 403.
- 403 từ `vocab` chỉ hiện thông báo tại chỗ, KHÔNG xoá token, KHÔNG đá về form nhập tên (NEVER #7).
- QA LAN chỉ trong mạng nội bộ, học sinh placeholder; không tunnel công khai.

## Next Steps
- Phase 03: nút "Ôn tập (N)" theo bộ đang lọc ở `/vocab`, route `/vocab/review?deck=`, ô trang chủ.

## Kết quả
- Kiểm chứng (2026-12-17): `typecheck` + `lint` sạch (0 lỗi); `verify:offline`, `verify:practice-history`,
  `verify:dictation-submit`, `verify:teacher-attempt-detail`, `verify:all` xanh (17/17 lệnh temper). E2E desktop headless
  (local) đạt: sheet, tab Đáp án, lịch sử dictation, nhớ bộ, trùng 409 + link, `/vocab` tạo/tìm/sửa-chuyển bộ/xoá bộ,
  load-more 60 thẻ sau khi xoá, trang GV không hiện thanh.
- Review (`plans/reports/reviewer-261217-1120-phase-02-so-tu-ui.md`): 8/10 → 9/10 sau sửa, SEALED, 0 critical.
- Lệch so với plan (có chủ đích):
  1. Radix nhận "click ngoài" theo cây React nên portal thanh vào DOM sheet chưa đủ: thanh + hộp đánh dấu
     `data-vocab-ui`, `QuestionDetailSheet` bỏ qua chúng trong `onInteractOutside`. Không dùng
     `DismissableLayer.Branch` (cần thêm dependency).
  2. Tách câu: nối lại ranh ICU sau Mr./Mrs./Ms./Dr./Prof./St./Mt.
  3. Ô trống đúng ở chế độ kết quả dictation render thành span chữ (chọn được, đủ câu ngữ cảnh; cũng hiện ở trang GV).
  4. Helper `capturableWord` (trả từ đã chuẩn hoá hoặc null) thay `isCapturableText`; API client tự đọc identity token;
     thêm `vocab-dialog-frame.tsx` và `vocab-search-bar.tsx`; helper chọn import `vocab-text.ts` bằng đường dẫn tương đối
     để verify script chạy được.
  5. Sửa sau review: load-more bỏ response cũ (khoá lọc); phân trang theo số đã nạp + khử trùng (không bỏ sót thẻ sau
     xoá/chuyển); hộp sửa giữ bộ khi danh sách bộ lỗi; highlight theo nguyên từ, fallback substring.
- Còn lại (mức thấp, chấp nhận): focus rơi về body sau khi đóng hộp lưu, "Đã lưu" có thể không được screen reader đọc;
  ô trống đúng dictation mất nhãn "Ô trống N".

## Kết quả QA thiết bị
- 2026-12-17: user test trên iPhone Safari + Android Chrome thật qua LAN nội bộ (không tunnel công khai). Dữ liệu:
  học viên placeholder, đề có passage Part 7, 1 lượt dictation đã nộp.
- (a)–(h): đạt trên cả hai nền tảng. Dự phòng (panel inline trong sheet) không cần dùng.
- Học viên placeholder đã xoá sau QA.
