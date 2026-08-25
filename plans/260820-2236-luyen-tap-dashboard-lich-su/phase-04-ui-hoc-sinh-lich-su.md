# Phase 04 — UI học sinh: Lịch sử + chi tiết lượt

## Context Links

- [plan.md](./plan.md) · [phase-02](./phase-02-edge-function-lich-su-hoc-sinh.md) · [phase-03](./phase-03-ui-gv-dashboard-luyen-tap.md)
- Sidebar: `/Users/huynh.van.quoi/Documents/examinate/src/routes/practice-shell.tsx` (mảng `NAV`, dòng 28-31)
- Route: `/Users/huynh.van.quoi/Documents/examinate/src/app.tsx` (layout route `RequireIdentity` + `PracticeShell`, dòng 115-140)
- Đường dây fetch thuần: `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/practice-api.ts`
- Token store: `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/practice-identity-store.ts`
- Màn xem lại đã có (dùng lại): `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-review.tsx`, `/Users/huynh.van.quoi/Documents/examinate/src/features/result/components/answer-review.tsx`
- Màn cần thêm tab: `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-exam-detail.tsx`
- Rào bundle: `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-student-bundle.ts`
- CLAUDE.md §2 (NEVER #8), §7, §8

## Overview

- **Priority:** P2
- **Status:** Pending
- **Effort:** 4h
- **Mô tả:** Mục sidebar "Lịch sử" + trang `/history` (mọi đề) + `/history/:attemptId` (chi tiết
  một lượt) + tab "Lịch sử" trong màn chi tiết từng đề. `fetch` thuần, KHÔNG TanStack Query.

## Key Insights

- **KHÔNG được dùng TanStack Query ở đây, và đó là rào CẤU TRÚC không phải kỷ luật:**
  `QueryClientProvider` nằm trong `teacher-app.tsx`, nên route học sinh không có provider để dùng.
  `scripts/verify-student-bundle.ts` là phép đo — nó đi đồ thị import TĨNH từ `src/main.tsx` và
  **khớp cả `import type`**. Vì vậy P3 đã di chuyển `practice-history-table.tsx` ra
  `src/components/`; phase này **không** được import bất cứ gì từ `src/features/teacher/`.
- **Chi tiết lượt tái dùng `AnswerReview` nguyên vẹn**, vì payload `detail` (P2) khớp
  `PracticeResult` — cùng lý do `practice-review.tsx` đã tái dùng nó. `ScoreLine` hiện là hàm
  private trong `practice-review.tsx` → **export nó** và dùng lại; đừng copy 25 dòng.
- **`PracticeReview` KHÔNG dùng lại nguyên khối** cho trang chi tiết: nó có 2 nút
  `onPracticeAgain`/`onBackToHub` gắn vào máy trạng thái `usePracticeFlow`, mà trang `/history/:id`
  không có máy trạng thái đó. → view mới, ghép từ `ScoreLine` + `AnswerReview` (đúng 2 mảnh dùng
  lại), nút "← Lịch sử" thay cho 2 nút kia.
- **`/history` và `/history/:attemptId` là route THẬT, khác `doing`/`review` của `/practice`.**
  `/practice` cố tình không cho `doing`/`review` có URL riêng (F5 giữa bài là mất bài dở, chấp nhận
  được). Lịch sử thì ngược lại: nó là dữ liệu ĐÃ NỘP, đọc lại được bất cứ lúc nào — nên URL riêng
  là đúng, bookmark được, back/forward đúng nghĩa.
- **Tab "Lịch sử" trong `practice-exam-detail.tsx` KHÔNG đổi URL.** Màn đó đã có URL
  `/practice/:examId`; thêm query param cho tab là thêm một trạng thái phải đồng bộ, cho một thứ
  không ai bookmark. Tab = `useState`, giống P3.
- **`/history` là route không auth thứ SÁU** — cùng loại với `/practice`, `/dictation`, `/`: không
  UUID gác, credential là họ tên trong roster đổi ra `identityToken`. Nó nằm TRONG layout route
  `RequireIdentity` nên gate dùng chung, không thêm bề mặt mới. **Phải cập nhật CLAUDE.md §2 NEVER
  #8** (đang nói "năm route") và comment đầu `app.tsx`.
- `PracticeExamCard.practiceCount` (số lượt đã nộp) đã có ở hub — tab "Lịch sử" là bản chi tiết của
  đúng con số đó, không phải nguồn thứ hai.

## Requirements

**Functional**
- Sidebar: mục thứ ba `{ to: '/history', label: 'Lịch sử', icon: History }` (lucide-react `History`).
- `/history`: bảng mọi lượt luyện của em ấy, mọi đề, mới nhất trên đầu. Mỗi dòng bấm được → mở
  `/history/:attemptId`. Lượt **chưa nộp** hiện mờ + nhãn "bỏ dở", **không bấm được** (không có gì
  để xem lại).
- `/history/:attemptId`: điểm + đúng/sai từng câu + đáp án + giải thích, **chỉ trong phạm vi đã
  luyện**. Nút "← Lịch sử".
- Tab trong `practice-exam-detail.tsx`: **"Luyện tập"** (nội dung hiện tại, mặc định) và
  **"Lịch sử"** (cùng bảng, lọc `examId` của đề đang xem).
- Lỗi: 403 → thông điệp "Không xem được lượt này." + nút về `/history` (KHÔNG xoá token, KHÔNG đá
  về form nhập tên — 403 ở đây có thể là lượt của em khác, không phải token chết).

**Non-functional**
- `fetch` thuần qua `practice-api.ts`, cùng khuôn `practiceHub`/`practiceSubmit`.
- Mỗi file `.tsx`/`.ts` dưới 200 dòng.
- Style/component shadcn hiện tại (pre-redesign).

## Architecture

```
app.tsx  <Route element={<RequireIdentity><PracticeShell/></RequireIdentity>}>
   ├─ /practice[/:examId]  (đã có)
   ├─ /dictation[/:examId] (đã có)
   ├─ /history              ──► <PracticeHistoryPage/>
   └─ /history/:attemptId   ──► <PracticeHistoryDetailPage/>

PracticeHistoryPage
   readIdentityToken() ──► practiceHistoryList(token, examId?=null)
                              POST practice-history { action:'list' }
                           ──► <PracticeHistoryTable attempts/>   (P3 đã move ra src/components/)
                           ──► onRowClick → navigate(`/history/${attempt_id}`)

PracticeHistoryDetailPage
   useParams().attemptId + readIdentityToken()
                           ──► practiceHistoryDetail(token, attemptId)
                              POST practice-history { action:'detail' }
                           ──► <ScoreLine result/> + <AnswerReview groups questions/>

PracticeExamDetail  (đã có)
   <TabBar tabs=["Luyện tập","Lịch sử"]/>          (P3 tạo src/components/tab-bar.tsx)
     ├─ tab 0: nội dung hiện tại (PartToggle + nút) — KHÔNG sửa bên trong
     └─ tab 1: <ExamPracticeHistory examId/> → practiceHistoryList(token, examId)
   reset tab về 0 khi `exam.id` đổi (cùng lý do reset ở `results.tsx`, P3 bước 7)
```

**Điều hướng vào/ra chi tiết lượt giữ NGỮ CẢNH đề đang xem:** bấm 1 dòng từ tab "Lịch sử" của
`PracticeExamDetail` → `navigate('/history/:id', { state: { fromExamId: examId } })`. Nút
"← Lịch sử" ở `/history/:attemptId` đọc `location.state?.fromExamId`: có → quay về
`/practice/:fromExamId` (đúng đề, đúng tab đang xem dở); không có (vào từ `/history` toàn cục) →
quay về `/history`. Thiếu state này thì bấm vào từ tab theo-đề luôn thoát về danh sách toàn cục,
mất chỗ đang xem.

**Dòng dữ liệu:** một hook nhỏ `usePracticeHistoryList(examId | null)` giữ
`{ status: 'loading'|'ready'|'error', attempts }`, chạy `useEffect` một lần, có cờ `cancelled`
theo đúng khuôn `useShellStudentName` (`practice-shell.tsx` dòng 83-97). Không cache, không
retry tự động — mỗi lần vào trang là một lời gọi (quy mô vài chục dòng dữ liệu).

## Related Code Files

**Create**
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/use-practice-history.ts` —
  `usePracticeHistoryList(examId: string | null)` + `usePracticeAttemptDetail(attemptId)`.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/exam-practice-history.tsx`
  — nội dung tab "Lịch sử" trong màn chi tiết đề (bảng + trạng thái loading/error/rỗng).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-attempt-detail-view.tsx`
  — `ScoreLine` + `AnswerReview` + nút về. Nút đọc `useLocation().state?.fromExamId`: có → label
  "← Luyện tập" + `navigate('/practice/'+fromExamId)`; không có → label "← Lịch sử" +
  `navigate('/history')`.
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/history.tsx` — `PracticeHistoryPage`.
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/history-detail.tsx` —
  `PracticeHistoryDetailPage`.

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/practice-api.ts` — thêm
  `practiceHistoryList(identityToken, examId?)` + `practiceHistoryDetail(identityToken, attemptId)`.
  Dùng lại `PracticeRejectedError` / `readJson` / `MalformedPayloadError`. **KHÔNG** dùng
  `IdentityExpiredError` cho 403 của 2 hàm này (403 ở đây còn có thể là "lượt của em khác" —
  hiểu nhầm thành token chết là đá em ra form nhập tên vô cớ; xem comment dòng 25-33 của file).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/practice-types.ts` — thêm
  `PracticeHistoryList`; re-export `PracticeAttemptRow` từ `practice-history-types.ts` (P3 tạo) nếu
  tiện; `detail` dùng lại `PracticeResult` đã có.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-review.tsx`
  — **export** `ScoreLine` (đổi `function ScoreLine` → `export function ScoreLine`). Không đổi gì khác.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-exam-detail.tsx`
  — thêm `TabBar`, bọc nội dung hiện tại vào tab 0, thêm tab 1. Nhận thêm prop `examId` nếu chưa
  có sẵn (`exam.id` đã có → không cần prop mới).
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/practice-shell.tsx` — thêm mục NAV thứ ba.
- `/Users/huynh.van.quoi/Documents/examinate/src/app.tsx` — 2 route mới trong layout route
  `RequireIdentity`; cập nhật comment đầu file (số route không auth: 5 → 6).
- `/Users/huynh.van.quoi/Documents/examinate/CLAUDE.md` — §2 NEVER #8 (thêm `/history` vào danh
  sách route không auth, nói rõ nó dùng CHUNG gate định danh với `/practice`/`/dictation`);
  §8 (ghi cách gate của `practice-history?action=detail`); **§9 (thêm câu: tắt `practice_enabled`
  KHÔNG ảnh hưởng các lượt đã nộp trước đó, chỉ chặn luyện mới — quyết định đã chốt ở Phase 2,
  đừng bỏ sót câu này, nó là phần DỄ QUÊN NHẤT vì P2 là nơi quyết định nhưng P4 mới là nơi ghi)**;
  §10 bảng thứ tự triển khai (thêm dòng cho tính năng này). **Cập nhật CLAUDE.md là việc của phase
  này, không để P5 dọn — P5 chỉ soát lại NỘI DUNG đã ghi đúng chưa, không tự viết.**

## Implementation Steps

1. Xác nhận P3 đã xong: `src/components/tab-bar.tsx`, `src/components/practice-history-table.tsx`,
   `src/features/practice/practice-history-types.ts` đều tồn tại. Chưa có → **dừng**, phase này
   `blockedBy` P3.
2. Thêm 2 hàm vào `practice-api.ts`. Validate payload trả về (`Array.isArray(body.attempts)` /
   `typeof body.score === 'object'`) rồi mới cast — khuôn `practiceHub`/`practiceSubmit`.
3. Viết `use-practice-history.ts`. Hai hook, cùng khuôn `useEffect` + `cancelled`. Token lấy bằng
   `readIdentityToken()`; token null → trạng thái `error` (gate `RequireIdentity` đã lo, nhưng
   không giả định).
4. `export function ScoreLine` ở `practice-review.tsx`.
5. Viết `practice-attempt-detail-view.tsx`: `max-w-[90vw]` giống `PracticeReview`, tiêu đề
   "Xem lại lượt luyện tập", `ScoreLine`, `AnswerReview`, nút "← Lịch sử".
6. Viết `src/routes/history.tsx`: gọi `usePracticeHistoryList(null)`, render
   `PracticeHistoryTable`. **Bảng hiện tại chưa có `onRowClick`** → thêm prop
   `onSelect?: (attemptId: string) => void` vào `src/components/practice-history-table.tsx`; khi
   có `onSelect` thì `<TableRow>` nhận `role="button"`, `tabIndex={0}`, `onClick`, `onKeyDown`
   (Enter/Space) và class `cursor-pointer hover:bg-accent`. Dòng `isDraft` **không** gắn handler.
   Prop optional → `student-practice.tsx` (trang GV) không đổi.
7. Viết `src/routes/history-detail.tsx`: `useParams().attemptId`, `usePracticeAttemptDetail`,
   3 nhánh loading/error/ready.
8. Viết `exam-practice-history.tsx` (bảng lọc theo `examId`, có `onSelect` dẫn sang
   `/history/:id`, nhất quán với `/history` — nhưng gọi `navigate(path, { state: { fromExamId:
   examId } })` thay vì chỉ `navigate(path)`, để nút "← " ở trang chi tiết biết quay về đâu).
9. Sửa `practice-exam-detail.tsx`: `useState` tab + `TabBar` ngay dưới `<h1>{exam.title}</h1>`.
   Bọc `<Card>` hiện tại vào tab 0. **Không** chạm logic `PartToggle`/`selected`/`showFullTest`.
   Thêm `useEffect(() => setTab(0), [exam.id])` — cùng lý do reset ở `results.tsx` (P3 bước 7):
   nếu HS điều hướng giữa 2 đề mà không remount, tab "Lịch sử" của đề trước có thể còn dính lại.
10. Thêm NAV vào `practice-shell.tsx` (icon `History`, sau `/dictation`). Kiểm ở trạng thái
    `collapsed` (chỉ icon) và ở mobile (thanh ngang cuộn).
11. Thêm 2 route vào `app.tsx` + cập nhật comment đầu file.
12. Cập nhật CLAUDE.md §2/§8/§10.
13. `npm run typecheck` + `npm run lint` + **`npm run verify:student-bundle`** +
    `npm run verify:practice-flow`.
14. Thử tay: xoá localStorage → `/history` hỏi tên → nhập tên → thấy lịch sử; bấm một dòng → chi
    tiết có đáp án; đổi `attemptId` trong URL sang lượt của em khác → thông báo từ chối, KHÔNG bị
    đá về form nhập tên; `/t/:token` (thi thật) **KHÔNG** bị hỏi tên. Thêm 2 ca: vào chi tiết từ
    tab "Lịch sử" của MỘT đề cụ thể (không phải từ `/history` toàn cục) → bấm nút về → phải quay
    lại đúng `/practice/:examId` đó, không phải `/history`; mở 2 đề khác nhau liên tiếp không qua
    F5 → tab "Lịch sử" phải về trạng thái mặc định ở đề thứ hai.

## Todo List

- [x] Xác nhận 3 hạ tầng của P3 đã tồn tại
- [x] `practice-api.ts`: 2 hàm mới, không dùng `IdentityExpiredError`
- [x] `use-practice-history.ts`: 2 hook, `cancelled` flag
- [x] `export ScoreLine` ở `practice-review.tsx`
- [x] `practice-attempt-detail-view.tsx` (ScoreLine + AnswerReview)
- [x] prop `onSelect` + a11y cho `src/components/practice-history-table.tsx`, dòng "bỏ dở" không bấm
- [x] `src/routes/history.tsx` + `src/routes/history-detail.tsx`
- [x] `exam-practice-history.tsx` (truyền `state.fromExamId`) + tab trong `practice-exam-detail.tsx`
      (reset về tab 0 khi `exam.id` đổi)
- [x] Nút về ở `practice-attempt-detail-view.tsx` đọc `state.fromExamId` — về đúng đề hoặc `/history`
- [x] NAV sidebar (kiểm cả trạng thái thu gọn + mobile)
- [x] 2 route trong `app.tsx` + comment
- [x] CLAUDE.md §2 NEVER #8 / §8 / §10
- [x] `typecheck` / `lint` / `verify:student-bundle` / `verify:practice-flow`
- [x] Thử tay 6 ca ở bước 14 (gồm 2 ca back-button/tab-reset mới)

## Success Criteria

- Sidebar có 3 mục; "Lịch sử" active đúng ở cả `/history` và `/history/:attemptId`.
- `/history` liệt kê mọi lượt của đúng em đang định danh, mới nhất trên đầu; lượt bỏ dở mờ và
  không bấm được.
- `/history/:attemptId` hiện đáp án + giải thích, **chỉ** phạm vi đã luyện (luyện Part 5 → 30 câu).
- Tab "Lịch sử" trong màn chi tiết đề chỉ hiện lượt của đề đó; số dòng đã nộp = `practiceCount`
  trên thẻ hub.
- `attemptId` của em khác → thông báo từ chối tại chỗ, **không** xoá token, **không** về form tên.
- Vào chi tiết từ tab "Lịch sử" theo-đề → nút về quay lại đúng đề đó; vào từ `/history` toàn cục →
  nút về quay lại `/history`. Đổi đề liên tiếp không F5 → tab "Lịch sử" không dính lại từ đề trước.
- `verify:student-bundle` XANH (không TanStack Query lọt vào bundle học sinh).
- `/t/:token` không bị hỏi tên; `/practice` bookmark thẳng vẫn chạy.
- `typecheck` + `lint` sạch; không file mới nào vượt 200 dòng.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Import từ `src/features/teacher/` → TanStack Query vào bundle HS | **Cao** (thói quen) | Vi phạm §7, `verify:student-bundle` đỏ | P3 đã move bảng ra `src/components/`; chạy verify ở bước 13 |
| Dùng `IdentityExpiredError` cho 403 của detail | Trung bình | Em bị đá về form nhập tên vô cớ giữa lúc xem lại | Comment dòng 25-33 `practice-api.ts` nói rõ; ca thử tay ở bước 14 |
| Thêm route làm `RequireIdentity` bọc cả `/t/:token` | Thấp | **Nghiêm trọng** — hỏi tên em đang giữa bài thi | 2 route mới đặt TRONG layout route đã có, không sửa cấu trúc; ca thử tay `/t/:token` |
| Sửa `practice-exam-detail.tsx` làm lệch logic chọn part | Trung bình | Bắt đầu lượt luyện sai phạm vi | Chỉ bọc JSX; `verify:practice-flow` + `verify:practice-scope` |
| Bảng dùng chung 2 nơi, prop `onSelect` làm vỡ trang GV | Thấp | Trang GV lỗi | Prop optional, mặc định không gắn handler; mở `/teacher/students/:id/practice` kiểm |
| Quên cập nhật CLAUDE.md → §2 nói "năm route" khi đã sáu, hoặc quên §9 | Trung bình | Tài liệu nguồn-sự-thật sai/thiếu | Bước 12 là bước riêng trong Todo; §9 nêu tên tường minh (không chỉ "§8/§9" chung chung) |
| F5 ở `/history/:attemptId` mất dữ liệu | Thấp | — | Trang tự fetch lại từ `attemptId` trong URL; không có state ẩn |
| Vào chi tiết từ tab theo-đề rồi bấm về lại thoát ra `/history` toàn cục, mất ngữ cảnh đề | Trung bình | Khó chịu, không phải lỗi bảo mật | `state.fromExamId` qua `navigate()`; đọc lại ở nút về |
| Tab "Lịch sử" ở `practice-exam-detail.tsx` không reset khi đổi đề mà không remount | Thấp | Hiện nhầm tab của đề trước | `useEffect` reset theo `exam.id` ở bước 9 |

**Rollback:** revert commit. Xoá 2 route + mục NAV là đủ để tính năng biến mất; các thay đổi khác
(export `ScoreLine`, prop `onSelect` optional) vô hại nếu để lại. CLAUDE.md phải revert cùng.

## Security Considerations

- **`student_id` KHÔNG BAO GIỜ gửi từ client.** Client chỉ gửi `identityToken` (+ `examId`/
  `attemptId`); server resolve em nào từ token (P2). Đừng thêm tham số nào khác.
- **`identityToken` chỉ đọc từ `readIdentityToken()`**, không đưa vào URL, không log, không đưa
  vào query string (URL bị lưu trong history/referer).
- **Tên học sinh là credential** (§4) — trang `/history` không liệt kê, gợi ý hay autocomplete tên
  nào. Chỉ hiện tên của chính em đang định danh (shell đã làm).
- **NEVER #1 không bị nới.** Đáp án chỉ tới từ `practice-history?action=detail`, đi qua đúng cổng
  `fetchExamForReview` + `filterToParts` mà `practice-submit` dùng, với đủ bộ điều kiện §8.
- **NEVER #2:** client không query `questions`/`question_groups`; toàn bộ nội dung qua Edge Function.
- **NEVER #8:** `/history` nằm trong `RequireIdentity` — dùng CHUNG gate với `/practice`/`/dictation`,
  không thêm bề mặt không-gác mới. Vẫn phải ghi vào CLAUDE.md §2 để đếm route cho đúng.
- 403 không phân biệt lý do (token rác / lượt em khác / chưa nộp) — client chỉ hiện một thông điệp
  chung, không suy luận thêm.

## Next Steps

- **Cần trước:** Phase 02 (endpoint) + Phase 03 (tab-bar, bảng đã move).
- **Mở khoá:** Phase 05 (kiểm chứng end-to-end).
- **Bàn giao cho P5:** danh sách ca thử tay ở bước 14 để đưa vào ma trận kiểm chứng.
</content>
