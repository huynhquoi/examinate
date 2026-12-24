# Phase 10 — Panel "Lịch sử luyện đề", `/history` có Luyện tập, Ghi chú theo đề, verify + docs + runbook (G3–G5)

## Context Links
- [plan.md](plan.md) · phase 06 (`exam-activity.ts`, `progress-ring.tsx`, card `links.noteCount`) · phase 07
  (`studySessions`, vocab `exam-counts`, `list examId`) · ảnh mẫu hub + panel (chỉ bố cục)
- Panel cũ: `src/features/practice/components/recent-history-panel.tsx`; hub `practice-hub-view.tsx`; `/history`
  `src/routes/history.tsx`; trang đề `exam-practice-history.tsx` (+ trend chart); bảng dùng chung
  `src/components/practice-history-table.tsx` (CÒN dùng ở trang GV `student-practice-tab.tsx` → KHÔNG đổi)
- Sổ từ: `src/routes/vocab.tsx` (`?deck=`), `src/features/vocab/{vocab-api,use-vocab-list,vocab-types}.ts`
- Mẫu store: `src/lib/theme/theme-preference-store.ts` (`safeLocalStorage` + `useSyncExternalStore`)
- Verify/docs: như phase 05 (`package.json` chuỗi `verify:offline`/`verify:all`/`:remote`, `docs/deployment.md`, `CLAUDE.md`)

## Overview
- Priority P2 · Pending · 7h · code sau 06 + 07 (song song 08, 09) · bước verify/docs CHỜ 08 + 09 merge.
- Chủ DUY NHẤT của `package.json`, `docs/deployment.md`, `CLAUDE.md` cho đợt 06–10 (như phase 05 của đợt 01–05).

## Key Insights
- Mọi số của panel/card tính từ MỘT `practice-history` list (attempts + studySessions) → thêm đúng 1 request mới ở hub:
  vocab `exam-counts` (vocab là cổng đọc DUY NHẤT của `vocab_cards`) → `noteCount` cho card.
- "Đang dở" = phiên Luyện tập mở còn câu + lượt Thi thử chưa nộp; "Lượt thi thử" = lượt đã nộp; "Điểm cao nhất" =
  max `total_score` của lượt full đã nộp ("-" nếu không) — Luyện tập KHÔNG vào hai số sau (G5).
- Trang GV dùng `PracticeHistoryTable` → bảng đó GIỮ NGUYÊN; trang học viên dùng component mới gộp 2 nguồn + lọc.
- Hàng phiên Luyện tập: không có trang chi tiết phiên (YAGNI) → dở: "Tiếp tục" → `/practice/:id/study?parts=`; xong/đã
  đóng: → `/practice/:examId`. Đề đã ẩn: link study/trang đề báo "Đề không còn mở" (gate có sẵn), dòng lịch sử vẫn hiện.
- Planner chốt (c) "panel không thu gọn" bị G4 ĐẢO → nút thu gọn, nhớ `safeLocalStorage` key
  `examinate:history-panel-collapsed`; thu gọn = chỉ còn header (cột phải hẹp lại `lg:grid-cols-[1fr_auto]`).

## Requirements
**G4 panel** (`hidden lg:block`, sticky như cũ): header icon `History` + "Lịch sử luyện đề" + nút thu gọn (`aria-expanded`).
3 ô số (Đang dở · Lượt thi thử · Điểm cao nhất). Lọc phân đoạn Tất cả / Thi thử / Luyện tập. Mục nhóm theo ngày (Hôm nay /
Hôm qua / dd/MM), tối đa 8 mục: ring + tên đề + "{Thi thử|Luyện tập} · {Full test|Part …} · {785/990 | 24/30 câu đúng |
1/6 câu}" + giờ HH:mm; phiên dở nền success-soft + nút nhỏ "Tiếp tục". Lượt Thi thử → `/history/:attemptId`. Chân
"Xem tất cả lịch sử →" `/history`. Loading/lỗi/rỗng như cũ (không chặn hub).
**G5 `/history`**: cùng lọc 3 nút (URL `?mode=test|study`), danh sách gộp sắp theo thời điểm (nộp | hoạt động cuối),
nhóm theo ngày. Trang đề `#lich-su` (đích "Lịch sử (n)"): khối lịch sử có `id="lich-su"`, gộp 2 nguồn của đề (trend chart
giữ, chỉ Thi thử).
**G3 Ghi chú**: hub (+ trang đề nếu cần số) gọi `vocabExamCounts()` một lần → `noteCount` của card; lỗi → ẩn số.
`/vocab?exam=:id`: lọc thẻ theo đề (gửi `examId` cho `list`), chip "Từ đề: {tên}" + nút bỏ lọc; kết hợp được với `deck`
và tìm. Tên đề lấy `examTitle` của thẻ đầu trang (payload `list` đã có); 0 thẻ → nhãn chung "Từ đề này" (không thêm request).
**Verify + docs** (bảng script dưới), runbook, CLAUDE.md.

## Architecture
```
PracticeHubView ─ usePracticeHistoryList(null) ─┬─ exam-activity (card)       ─ HistoryPanel(state, collapsed)
                ├─ useVocabExamCounts() ─▶ vocab {action:'exam-counts'}       ├─ history-feed.ts (thuần: gộp, lọc,
                                                                               │   nhóm ngày, 3 số)
/history ─ StudentActivityList(mode) ◀── history-feed.ts ──▶ ExamPracticeHistory (#lich-su)
/vocab?exam= ─ useVocabList({deck,q,page,examId}) ─▶ vocab list {examId}
```

## Related Code Files (sở hữu)
**Tạo:** `src/features/practice/history-feed.ts` · `scripts/verify-history-feed.ts` · `src/features/practice/
history-panel-collapse-store.ts` · `src/features/practice/use-vocab-exam-counts.ts` · `src/features/practice/components/
{history-panel,history-feed-item,student-activity-list}.tsx`
**Sửa:** `practice-hub-view.tsx` · `routes/history.tsx` · `exam-practice-history.tsx` · `src/features/vocab/
{vocab-api,use-vocab-list,vocab-types}.ts` · `src/routes/vocab.tsx` · `package.json` · `docs/deployment.md` · `CLAUDE.md` ·
`plan.md` + phase 06–10 (Status, Kết quả)
**Xoá:** `recent-history-panel.tsx` · **Không đụng:** `practice-history-table.tsx`, trang GV, `supabase/**`, `app.tsx`.

## Implementation Steps
1. `history-feed.ts` + `verify-history-feed.ts` (`npx tsx`): gộp + sắp, lọc mode, nhóm ngày quanh nửa đêm, 3 số (Luyện
   tập không vào lượt/điểm cao), phiên đóng không "Tiếp tục".
2. Store thu gọn + panel mới + item; hub dùng panel + `useVocabExamCounts` (state thuần, cờ `cancelled`).
3. `StudentActivityList`; `/history` lọc URL; `exam-practice-history` gộp + `id="lich-su"` (cuộn tới khi URL có hash).
4. Vocab: API `examId` + `vocabExamCounts`; `use-vocab-list` thêm `examId`; `/vocab?exam=` chip lọc. `npx tsx
   scripts/verify-action-contract.ts` (vocab vẫn gửi action trong body).
5. `package.json` (giữ thứ tự cũ):
| Script | Lệnh | Gắn vào |
|---|---|---|
| `verify:exam-activity` · `verify:study-session-logic` · `verify:home-goals` · `verify:history-feed` | `tsx scripts/…` | `verify:offline` |
| `test:study-mode` (+`:remote`) · `test:student-home-progress` (+`:remote`) | `bash scripts/run-sql-tests.sh local|remote …` | `verify:all` (+`:remote`) |
| `verify:practice-study` · `verify:wrong-questions` | `tsx scripts/verify-…-fn.ts` | `verify:all` |
6. `npm run typecheck && npm run lint && npm run verify:offline && npm run verify:all` (local, `functions serve`, KHÔNG
   `db:reset`). Đỏ → trả phase chủ file.
7. `docs/deployment.md` mục "Chế độ Luyện tập + trang chủ mới" (khuôn mục byetoeic): 2 migration (`20261224120000`,
   `…130000`) → function (`practice-study` MỚI, `practice-history`, `practice-exam`, `vocab`, `student-home`,
   `delete-exam`) → frontend; 17 → 18 function; smoke prod; rollback. Lệnh remote = việc của USER trên máy cá nhân.
8. `CLAUDE.md`: §2 #8 thêm `practice-study` + `practice-exam?action=wrong`; §4 `study_sessions`/`study_answers`/
   `study_checks`/`vocab_review_events` + lý do bảng riêng (Luyện tập không phải scope của `practice_attempts`); §7 route
   `/study` không chặn rời trang (đáp án lưu mỗi nhóm); §8 cổng đáp án thứ 4 (`check` theo nhóm) + `wrong` (gate
   `is_disabled`); dòng "Luyện tập không vào điểm/H3/trang GV".
9. Checklist tay (ghi Kết quả, không tên thật): hub panel 1024/1440 + thu gọn giữ qua F5; lọc; Tiếp tục từ panel/card;
   `/history` 3 lọc; Ghi chú (n) → `/vocab?exam=` đúng số thẻ; Câu sai; trang chủ; dark mode; Telex + Alt ở màn study.
10. Commit tách: `feat: panel lịch sử luyện đề và lịch sử có luyện tập` · `feat: lọc sổ từ theo đề` · `chore: thêm script
    kiểm` · `docs: runbook chế độ luyện tập và trang chủ`. PR merge local `--no-ff`; không trailer `Co-Authored-By`.

## Todo List
- [ ] `history-feed.ts` + verify offline
- [ ] Panel mới + thu gọn + số Ghi chú trên card
- [ ] `/history` + trang đề gộp Luyện tập
- [ ] `/vocab?exam=`
- [ ] `package.json`, `verify:offline` + `verify:all` xanh
- [ ] Runbook + CLAUDE.md; checklist tay; Status plan

## Success Criteria (study-context)
- Panel: thu gọn nhớ qua F5, 3 ô số đúng luật G5, lọc 3 nút, nhóm ngày, phiên dở có Tiếp tục; ẩn dưới `lg`.
- `/history` hiện phiên Luyện tập + lọc; trang GV KHÔNG đổi. Ghi chú (n) khớp số thẻ ở `/vocab?exam=`.
- `verify:offline` (CI) + `verify:all` xanh; runbook đủ thứ tự/lý do/smoke/rollback; CLAUDE.md khớp hành vi.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Luyện tập lọt vào "Điểm cao nhất"/trang GV | Thấp/TB | `history-feed` test; bảng GV không đổi |
| Deploy sai thứ tự → 500 | TB/Cao | runbook: `db push` trước function, frontend sau |
| Panel thu gọn làm vỡ lưới hub | Thấp/Thấp | ảnh 1024/1440 hai trạng thái |

## Security Considerations
- Số ghi chú qua function `vocab` (studentId từ token). Docs không URL prod/ref/email/tên học viên (repo PUBLIC).

## Rollback
- `vercel rollback`; tài liệu revert cùng commit.

## Kết quả
- (điền sau khi làm) · Docs impact: major (schema + cổng đáp án mới)
