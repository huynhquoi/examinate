# Phase 08 — Lazy-load chart phía học sinh (tách khỏi bundle `/t/:token`)

## Context Links

- [plan.md](./plan.md) · [phase-07](./phase-07-bieu-do-truc-quan.md)
- File cần sửa: `src/features/practice/components/exam-practice-history.tsx` (Phase 7 đã thêm
  `<PracticeScoreTrendChart>` vào đây)
- File chỉ đọc để đối chiếu: `src/app.tsx` (đã lazy `TeacherApp` — khuôn tham khảo cho
  `React.lazy`/`Suspense` đã có sẵn trong repo, dùng lại đúng pattern đó)
- CLAUDE.md §6 (thi tại nhà, mạng yếu — lý do bundle `/t/:token` phải nhẹ)

## Overview

- **Priority:** P3 (sửa hồi quy hiệu năng do Phase 7 gây ra, không phải năng lực mới)
- **Status:** Pending
- **Effort:** 1h
- **Mô tả:** Phase 7 thêm `recharts` vào `practice-score-trend-chart.tsx` (component phía học
  sinh). Vì `/t/:token` (thi thật), `/practice`, `/history`, `/dictation` hiện dùng CHUNG một bundle
  (chỉ `/teacher/*` được `React.lazy` tách riêng — xem `app.tsx` dòng 62), toàn bộ học sinh kể cả
  đang **thi thật** giờ tải kèm `recharts` dù màn thi không có chart nào. Phase này lazy-load ĐÚNG
  MỘT component (`PracticeScoreTrendChart`) để Rollup tách nó thành chunk riêng, chỉ tải khi học
  sinh thực sự mở tab "Lịch sử" của một đề — không đụng cấu trúc route, không lazy cả `/practice`.

## Key Insights

- **Không cần lazy-load cả cụm route `/practice`/`/history`.** Điểm phình DUY NHẤT là
  `practice-score-trend-chart.tsx` (và qua nó, `src/components/ui/chart.tsx` + `recharts`) — 3 chart
  phía GV (`practice-weak-questions-chart.tsx`, `practice-exams-attempts-chart.tsx`,
  `practice-top-wrong-chart.tsx`) đã nằm trong chunk `/teacher/*` tách riêng từ trước (Phase 7 không
  đổi cấu trúc đó), nên không phải sửa gì ở phía GV. Sửa ĐÚNG 1 điểm nhập (`exam-practice-history.tsx`
  import `PracticeScoreTrendChart`) là đủ — Rollup tự tách `chart.tsx`/`recharts` thành chunk riêng
  vì nó chỉ còn được require qua `import()` động, không còn đường tĩnh nào dẫn vào bundle chính.
- **Repo đã có tiền lệ `React.lazy`** (`app.tsx` dòng 62: `const TeacherApp = lazy(() =>
  import('./routes/teacher/teacher-app'))`) — dùng lại ĐÚNG pattern đó (`lazy` + `Suspense` với
  fallback đơn giản), không cần thư viện mới.
- **Điều kiện `submittedCount >= 2` (Phase 7) vẫn giữ nguyên** — component cha
  (`exam-practice-history.tsx`) tính điều kiện đó TRƯỚC khi quyết định render
  `<Suspense><PracticeScoreTrendChart/></Suspense>`, để không tải chunk chart khi chưa đủ dữ liệu
  để vẽ (thêm một lý do lazy-load hợp lý: phần lớn học sinh mới luyện 0-1 lần sẽ KHÔNG BAO GIỜ tải
  chunk này).
- **`verify:student-bundle` đo TOÀN BỘ đồ thị import tĩnh từ `src/main.tsx`** — sau khi đổi sang
  `lazy()`, đường import tới `recharts`/`chart.tsx` không còn là import TĨNH nữa nên biến mất khỏi
  đồ thị mà script đó quét; đây chính là cách chứng minh phase này sửa đúng vấn đề, không phải chỉ
  "trông có vẻ nhẹ hơn".

## Requirements

**Functional**
- `PracticeScoreTrendChart` chỉ được tải (network request riêng, có thể thấy trong tab Network của
  devtools hoặc bằng cách đọc tên chunk trong `dist/`) khi học sinh thực sự vào tab "Lịch sử" của
  một đề có ≥ 2 lượt đã nộp.
- `/t/:token`, trang chủ `/`, `/dictation`, và `/practice` (trước khi mở tab "Lịch sử" của 1 đề cụ
  thể) KHÔNG tải chunk chứa `recharts`.
- Fallback lúc chờ tải chunk: 1 dòng loading đơn giản (khuôn `Suspense fallback` đã dùng ở `app.tsx`
  cho `TeacherApp`, không cần skeleton phức tạp — đây chỉ là 1 chart nhỏ trong 1 tab).

**Non-functional**
- Không đổi hành vi hiển thị của chart (vẫn đúng dữ liệu, đúng điều kiện `>= 2` lượt).
- Không đổi file `.tsx` nào khác ngoài phạm vi nêu dưới.

## Architecture

```
Trước (Phase 7):
  exam-practice-history.tsx ──import tĩnh──► practice-score-trend-chart.tsx ──► chart.tsx ──► recharts
  → recharts nằm trong ĐỒ THỊ TĨNH từ main.tsx → vào chung bundle với /t/:token

Sau (Phase 8):
  exam-practice-history.tsx
     const PracticeScoreTrendChart = lazy(() => import('./practice-score-trend-chart'))
     ...
     {submittedCount >= 2 && (
       <Suspense fallback={<p className="text-muted-foreground text-sm">Đang tải biểu đồ…</p>}>
         <PracticeScoreTrendChart attempts={...} />
       </Suspense>
     )}
  → recharts chỉ reachable qua import() động → Rollup tách chunk riêng → /t/:token không tải nó
```

## Related Code Files

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/exam-practice-history.tsx`
  — đổi import tĩnh `PracticeScoreTrendChart` thành `React.lazy(() => import(...))`, bọc chỗ dùng
  trong `<Suspense fallback={...}>`. Không đổi logic tính `submittedCount`/điều kiện `>= 2` đã có.

**KHÔNG chạm**
- `practice-score-trend-chart.tsx`, `chart.tsx` — bản thân 2 file này không đổi, chỉ đổi CÁCH IMPORT
  chúng ở nơi dùng.
- 3 chart phía GV (`practice-weak-questions-chart.tsx`,
  `practice-exams-attempts-chart.tsx`, `practice-top-wrong-chart.tsx`) — đã nằm trong chunk
  `/teacher/*` tách riêng từ trước, không cần lazy thêm lần nữa.
- `app.tsx`, cấu trúc route — không đổi gì ở tầng route.

## Implementation Steps

1. Đọc `exam-practice-history.tsx` hiện tại (Phase 7 vừa tạo) để xác định chính xác dòng import và
   chỗ dùng `<PracticeScoreTrendChart>`.
2. Đổi `import { PracticeScoreTrendChart } from './practice-score-trend-chart'` thành
   `const PracticeScoreTrendChart = lazy(() => import('./practice-score-trend-chart'))` (cần
   `practice-score-trend-chart.tsx` có `export default` hoặc export named phù hợp với `lazy()` —
   `lazy()` chỉ nhận component là default export; nếu file đang export named, thêm 1 dòng
   `export default PracticeScoreTrendChart` cuối file đó, KHÔNG đổi cách export named hiện có (để
   không vỡ nơi khác nếu có import named ở đâu đó — kiểm bằng `grep -rn
   "PracticeScoreTrendChart" src` trước khi đổi).
3. Bọc `<PracticeScoreTrendChart ... />` trong `<Suspense fallback={<p className="text-muted-foreground text-sm">Đang tải biểu đồ…</p>}>`.
   Giữ nguyên điều kiện `submittedCount >= 2` bao ngoài `<Suspense>` (không tải chunk nếu chưa đủ
   điều kiện render).
4. `npm run build`. So sánh kích thước chunk chính (entry) TRƯỚC/SAU: đọc output `vite build` (danh
   sách file + size trong `dist/assets/`), xác nhận (a) 1 chunk MỚI riêng chứa `recharts` xuất hiện,
   (b) chunk entry chính của khu học sinh giảm kích thước gần về mức trước Phase 7 (không cần khớp
   tuyệt đối, giảm rõ rệt là đủ).
5. `npm run verify:student-bundle` — xác nhận đồ thị import TĨNH từ `src/main.tsx` không còn dẫn
   tới `recharts`/`chart.tsx` nữa (trước Phase 8 nó có dẫn tới, dù không phải qua react-query — đây
   là điểm khác: verify-student-bundle chủ yếu canh react-query, nhưng đọc lại script để xác nhận nó
   có báo cáo được sự thay đổi này, hoặc dùng `git diff`/`vite build --mode=analyze` nếu có sẵn công
   cụ phân tích bundle trong repo để tự chứng minh bằng số liệu cụ thể ở bước 4).
6. `npm run typecheck && npm run lint`.
7. Thử tay (nếu có dev server): mở `/t/:token` một attempt bất kỳ — xác nhận qua Network tab (hoặc
   đọc `dist/` chunk list) rằng chunk chứa `recharts` KHÔNG có trong danh sách request cho route
   này. Mở `/practice/:examId` → tab "Lịch sử" của đề có ≥ 2 lượt → xác nhận chunk chart được tải
   đúng lúc này (network request riêng xuất hiện), chart vẫn hiển thị đúng dữ liệu như Phase 7.

## Todo List

- [x] `grep -rn "PracticeScoreTrendChart" src` — xác nhận mọi nơi import trước khi đổi export
- [x] `practice-score-trend-chart.tsx` có `export default` (thêm nếu chưa có, không đổi named export)
- [x] `exam-practice-history.tsx`: `import` → `lazy()` + bọc `<Suspense>`
- [x] `npm run build` — đối chiếu chunk entry giảm, chunk `recharts` tách riêng
- [x] `verify:student-bundle` xanh
- [x] `typecheck` / `lint` sạch
- [x] Thử tay: `/t/:token` không tải chunk chart; tab "Lịch sử" đủ điều kiện thì tải đúng lúc

## Success Criteria

- Chunk chứa `recharts` là 1 file riêng trong `dist/assets/`, KHÔNG nằm trong chunk entry chính.
- Chunk entry chính của khu học sinh giảm kích thước rõ rệt so với ngay sau Phase 7 (gần về mức
  trước khi có `recharts`).
- Chart vẫn hiển thị đúng dữ liệu, đúng điều kiện `>= 2` lượt như Phase 7 đã làm — không hồi quy
  chức năng, chỉ đổi CÁCH TẢI.
- `verify:student-bundle`, `typecheck`, `lint` đều xanh.
- Không file nào khác bị đổi ngoài `exam-practice-history.tsx` (+ 1 dòng `export default` ở
  `practice-score-trend-chart.tsx` nếu cần).

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| `lazy()` yêu cầu default export nhưng file đang chỉ có named export | Cao (phổ biến) | Lỗi build | Bước 2 thêm `export default` cuối file, giữ named export cũ song song |
| Suspense fallback thiếu → màn trắng chớp lúc tải chunk | Thấp | Trải nghiệm xấu 1 nhịp | Fallback 1 dòng text đã chỉ định ở Requirements |
| Lazy nhầm sang cả `exam-practice-history.tsx` (thay vì chỉ chart bên trong) | Thấp | Tách chunk không hiệu quả (cả tab lịch sử bị trễ, không chỉ phần chart) | Chỉ lazy đúng `PracticeScoreTrendChart`, không lazy component cha |

**Rollback:** revert commit — quay lại import tĩnh, mất phần tách chunk nhưng không mất tính năng.
Không migration, không dữ liệu.

## Security Considerations

- Không có bề mặt bảo mật nào bị chạm — thuần đổi cách bundler chia chunk JS, không đổi dữ liệu/gate.

## Next Steps

- **Cần trước:** Phase 7 (chart phải tồn tại trước khi lazy-load nó).
- Sau phase này: plan đã đầy đủ 8 phase, sẵn sàng cho bước kiểm chứng cuối (chạy lại
  `verify:all` + `npm run build` một lần cuối) rồi mới hỏi người dùng xác nhận deploy remote.
