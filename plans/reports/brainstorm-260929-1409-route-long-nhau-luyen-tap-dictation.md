# Brainstorm — Mỗi bước luyện tập / dictation là một route

## Vấn đề
- `/practice/:examId` gói 4 màn `detail → picking → doing → review` trong CÙNG một URL (state `usePracticeFlow`).
- `/dictation/:examId` gói `groups → doing → result` trong cùng URL; `/dictation` và `/dictation/:examId` dùng
  CHUNG instance `<Dictation>` → React không unmount khi đổi URL, dọn màn cũ trông vào effect reset state.
- Hệ quả: bấm link trỏ về đúng URL đang đứng (breadcrumb/sidebar) → không đổi gì, màn `doing` (ảnh + `<audio>`)
  vẫn mounted; nút Back trình duyệt nhảy ra khỏi đề thay vì lùi một bước.

## Hướng đã xét
- **A. Route lồng nhau, layout cha tải dữ liệu 1 lần, truyền qua Outlet context — CHỌN.** Rời bước = unmount thật;
  Back đúng từng bước; đi qua lại giữa bước không gọi server lại.
- B. Giữ state machine + đồng bộ `?step=` — vẫn một component, vẫn trông effect. Nửa vời.
- C. Remount theo `location.key` — vá triệu chứng, Back vẫn sai.

## Cây route đã chốt
```
/practice/:examId              layout: tải đề (usePracticeExamPage) 1 lần
  (index)                      trang đề (tab Thông tin / Đáp án / Lịch sử)
  setup?parts=1,2              PartPicker (chỉ luyện theo part; full test không qua đây)
  do?parts=1,2&timer=900 | do  gọi practiceStart lúc mount → làm bài
  result                       PracticeReview (dữ liệu qua location.state)
/dictation/:examId             layout: practiceExamDetail + dictationStart 1 lần
  (index)                      chọn đoạn
  :groupId                     nghe + điền
  :groupId/result              kết quả (location.state)
```

## Quyết định
1. F5 / mở thẳng `do` → tự gọi lại `practiceStart` (cùng hàng lượt, đồng hồ server — full test KHÔNG được 120' mới,
   CLAUDE.md §3/§7). Đáp án đang làm vẫn mất như F5 hiện nay. KHÔNG dùng `location.state` cho session (history.state
   sống qua F5 → `elapsedSeconds` cũ → sai đồng hồ).
2. ~~Back giữa lúc làm có đáp án: CHẤP NHẬN mất bài (giữ `beforeunload` hiện có). Không chuyển `createBrowserRouter`
   để lấy `useBlocker`.~~ **ĐẢO 2026-09-29 theo user:** "trang làm đề thi, luyện tập không có breadcrum để back về.
   Khi thoát ra khỏi trang đó phải có modal cảnh báo rằng bạn có chắc muốn thoát không, bài làm sẽ không được lưu.
   (thoát bằng bất cứ cách nào ví dụ như tắt trang, thoát page)". → Trang làm bài (`/practice/:examId/do`,
   `/dictation/:examId/:groupId`) ẩn breadcrumb; điều hướng trong app → modal xác nhận qua `useBlocker` (chuyển sang
   data router bán kính nhỏ: `createBrowserRouter` splat `*` bọc cây `<Routes>` cũ); đóng tab/F5/gõ URL →
   `beforeunload` native, bật LUÔN. Nộp/tự nộp hết giờ → kết quả KHÔNG bị chặn. Chi tiết: plan `260929-1409-…` phase 00.
3. Nộp xong → `navigate(result, { replace: true, state })`: Back từ kết quả về trang đề/chọn đoạn, không quay lại bài
   đã nộp. `history.state` sống qua F5 nên F5 ở `result` vẫn hiện kết quả; chỉ mở URL ở tab mới/bookmark
   (không có state) → về route cha. Không sửa Edge Function (`PracticeResult` không có `attemptId`).
4. `setup` là route riêng (không dialog).
5. Nhánh mới `feat/practice-dictation-nested-routes` từ `main`, PR riêng.

## Chốt thêm (2026-09-29)
- Modal chặn thoát áp cho CẢ trang làm luyện tập (`do`) lẫn nghe điền (`:groupId`).
- Trang làm bài KHÔNG có nút back trong trang (bỏ "Chọn đoạn khác" header dictation, "Về trang đề" ở màn lỗi `do`).

## Cần để ý
- `student-breadcrumbs.ts` + `verify:breadcrumbs`: thêm pattern cho route mới, thứ tự tĩnh trước động.
- Hub `/dictation` mất bộ lọc tag/q/page khi Back từ trang đề (hết dùng chung instance) — user CHẤP NHẬN 2026-09-29.
- `verify:student-bundle`: route HS vẫn không chạm TanStack Query.
- Refresh signed URL dictation (`use-dictation-audio-refresh`) phải cập nhật `groups` ở layout, không ở màn con.
- Listening vẫn cần nút "Bắt đầu" (user gesture) — mount `do` không được tự `play()`.
- File < 200 dòng: tách `use-practice-flow` / `use-dictation-flow` theo route.

## Đo thành công
- Mỗi bước có URL riêng; Back lùi đúng một bước; rời `do`/`:groupId` → audio dừng, ảnh gỡ (unmount).
- F5 ở `do` full test: đồng hồ tiếp tục theo server, không reset 120'.
- `tsc`, `eslint`, `build`, `verify:breadcrumbs`, `verify:student-bundle`, `verify:practice-flow` xanh.
