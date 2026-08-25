# Phase 07 — Biểu đồ trực quan cho dashboard + lịch sử

## Context Links

- [plan.md](./plan.md) · [phase-01](./phase-01-rpc-thong-ke-luyen-tap.md) · [phase-03](./phase-03-ui-gv-dashboard-luyen-tap.md) · [phase-04](./phase-04-ui-hoc-sinh-lich-su.md)
- File màu/token hiện có: `/Users/huynh.van.quoi/Documents/examinate/src/index.css` (pastel palette
  đã có: `--primary`, `--primary-soft`, `--accent-pink`, `--accent-pink-soft`, `--success-soft`...)
- File cần thêm chart: `src/features/teacher/components/practice-exam-section.tsx` (Phase 3),
  `src/routes/teacher/practice-dashboard.tsx` + `practice-overview-table.tsx` +
  `practice-top-wrong-table.tsx` (Phase 3), `src/features/practice/components/exam-practice-history.tsx`
  (Phase 4)
- Rào bundle học sinh: `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-student-bundle.ts`

## Overview

- **Priority:** P3 (bổ sung theo yêu cầu người dùng sau khi 6 phase gốc đã forge xong — không phải
  1 trong 4 năng lực gốc của plan)
- **Status:** Pending
- **Effort:** 3h
- **Mô tả:** Thêm 3 biểu đồ, dùng chung 1 thư viện chart mới (Recharts) + 1 primitive `chart.tsx`
  theo khuôn shadcn/ui, tái dùng đúng palette pastel đã có trong `index.css` (không hardcode màu
  mới). **BẮT BUỘC gọi Skill `dataviz` trước khi viết bất kỳ dòng code chart nào** — skill đó có quy
  trình 7 bước (chọn dạng biểu đồ → công thức màu → `validate_palette.js` → mark spec → tương tác/
  hover → soát accessibility → render và tự xem lại) và danh sách anti-pattern; đọc nó TRƯỚC, đừng
  tự đoán màu/dạng biểu đồ.

## Key Insights

- **KHÔNG có sẵn thư viện chart nào trong repo** (đã grep `package.json`: không recharts/chart.js/
  victory/nivo). Cần `npm install recharts` — dependency MỚI, và đây là lý do phase này PHẢI chạy
  SAU Phase 5 (Phase 5 sở hữu độc quyền `package.json` cho việc đăng ký script; nếu chạy song song,
  2 phase cùng ghi `package.json`/`package-lock.json` là xung đột chắc chắn).
- **Cả 3 chart đều ĐƠN CHUỖI (1 series)** — không cần bảng màu categorical nhiều hue theo skill
  `dataviz`. Dùng MỘT hue nhất quán (`var(--chart-1)`, xem token mới bên dưới) cho mọi bar/line ở cả
  3 chart. Nếu sau này cần so sánh nhiều học sinh/nhiều chuỗi trên cùng 1 chart, MỚI áp công thức
  categorical + chạy `validate_palette.js` — không làm trước khi cần (YAGNI).
- **KHÔNG dùng biểu đồ 2 trục (dual-axis).** Trang `/teacher/practice` có 2 đại lượng khác đơn vị
  (số lượt = đếm, điểm TB = thang 0-990) — dataviz skill cấm dual-axis dứt khoát ("#1 chart mistake").
  Xử lý: chỉ thêm chart cho SỐ LƯỢT LUYỆN/ĐỀ (đại lượng người dùng hỏi rõ nhất — "top đề được luyện
  nhiều nhất"); điểm TB **giữ nguyên dạng cột số trong bảng đã có** (`practice-overview-table.tsx`),
  không ép thành chart thứ 2 chỉ để "cho đủ".
- **"Câu hay sai" nên vẽ theo TỶ LỆ sai (`times_wrong/times_answered`), không phải số đếm thô** —
  nhất quán với lý do Phase 1 chọn `avg_raw_percent` có trọng số thay vì đếm thô: số lượt trả lời có
  thể không đều giữa các câu (một part ít học sinh luyện tới hơn part khác).
- **Chart điểm theo thời gian (học sinh) phải dùng `raw_correct/raw_total` (%), KHÔNG dùng
  `total_score`** — `total_score` là `NULL` với `scope='part'` (CHECK ở `practice_attempts`, đã ghi
  ở Phase 1 Key Insights). Một học sinh luyện xen kẽ full-test và theo-part sẽ có nhiều điểm `NULL`
  nếu chart dùng `total_score` — dùng % câu đúng thì LUÔN có giá trị, mọi scope.
- **Rào bundle học sinh vẫn áp dụng.** `chart.tsx` (primitive dùng chung Recharts) và component chart
  phía học sinh (`practice-score-trend-chart.tsx`) TUYỆT ĐỐI không được import bất cứ gì từ
  `src/features/teacher/` hay `@tanstack/react-query` — Recharts tự nó không phụ thuộc react-query
  nên an toàn, nhưng phải đặt `chart.tsx` ở `src/components/ui/` (trung lập) để cả hai phía dùng
  chung, đúng tiền lệ `tab-bar.tsx`/`practice-history-table.tsx` đã di chuyển ở Phase 3.
- **Token màu chart mới alias vào palette pastel đã có**, không phải hex tự chọn: thêm khối
  `--chart-1` (alias `var(--primary)`), `--chart-2` (alias `var(--accent-pink)`),
  `--chart-3` (alias `var(--success-soft)`) vào `@theme inline` của `index.css` — chỉ `--chart-1`
  thực sự dùng ở phase này (đơn chuỗi), 2 token còn lại dự phòng cho sau, đặt tên sẵn theo đúng quy
  ước shadcn chart (`--chart-1`..`--chart-5`) để component `chart.tsx` chuẩn shadcn chạy được không
  cần sửa lại tên biến.

## Requirements

**Functional**
1. **GV — tab "Luyện tập" trong `results.tsx`** (`practice-exam-section.tsx`): bar chart tỷ lệ sai
   theo câu (top 15-20, sắp giảm dần theo tỷ lệ %), đặt TRÊN bảng `PracticeWeakQuestionsTable` đã
   có (không thay thế bảng — bổ sung, vì bảng có nhiều dòng hơn số bar hiển thị được).
2. **GV — trang `/teacher/practice`**: (a) bar chart số lượt luyện theo đề (mỗi đề 1 bar, sắp giảm
   dần), đặt trên `practice-overview-table.tsx`; (b) bar chart top câu sai toàn hệ thống, đặt trên
   `practice-top-wrong-table.tsx` (nhãn trục X kèm tên đề, vì cùng `question_no` có thể thuộc nhiều
   đề khác nhau — đúng comment M2 đã ghi ở Phase 1).
3. **Học sinh — tab "Lịch sử" theo đề** (`exam-practice-history.tsx`): line chart % câu đúng qua các
   lượt đã nộp của đúng đề đang xem, trục X là thứ tự lượt (Lượt 1, 2, 3...) hoặc ngày nộp, đặt trên
   bảng lịch sử đã có. Chỉ vẽ khi có ≥ 2 lượt đã nộp (1 điểm dữ liệu không phải xu hướng).

**Non-functional**
- Mọi chart phải qua đủ 7 bước của skill `dataviz`, bao gồm chạy `validate_palette.js` cho MÀU đang
  dùng (dù chỉ 1 hue, vẫn kiểm tương phản/contrast theo bước 3 của skill).
- Tooltip hover bắt buộc (bước 5 của skill) — không có chart nào "chỉ để nhìn", mọi bar/point phải
  hiện số cụ thể khi hover, vì đây là dữ liệu GV/HS cần đọc chính xác, không chỉ cảm nhận xu hướng.
- Không dual-axis, không rainbow màu, không chart nào thay thế hoàn toàn bảng đã có (chart bổ sung,
  bảng vẫn là nguồn số liệu đầy đủ/chính xác — người dùng có thể cần copy số chính xác, chart không
  thay được việc đó).
- Mỗi file `.tsx` dưới 200 dòng.

## Architecture

```
npm install recharts
   │
   ├─ src/components/ui/chart.tsx          (mới — primitive dùng chung, khuôn shadcn/ui chart,
   │                                         ChartContainer/ChartTooltip dựa trên --chart-1..5)
   ├─ src/index.css                         (thêm --chart-1/2/3 alias vào palette có sẵn)
   │
   ├─ GV (TanStack Query, /teacher):
   │    practice-exam-section.tsx  ──► <PracticeWeakQuestionsChart stats/>  (mới, top-N theo % sai)
   │    practice-overview-table.tsx khu vực ──► <PracticeExamsAttemptsChart rows/>  (mới)
   │    practice-top-wrong-table.tsx khu vực ──► <PracticeTopWrongChart rows/>  (mới)
   │
   └─ Học sinh (fetch thuần, KHÔNG TanStack Query, KHÔNG import từ src/features/teacher/):
        exam-practice-history.tsx ──► <PracticeScoreTrendChart attempts/>  (mới, % đúng theo lượt,
                                        chỉ render khi attempts.filter(đã nộp).length >= 2)
```

Dữ liệu chart lấy TỪ props đã fetch sẵn bởi component cha (hook Phase 3/4 đã có) — không có
query/fetch mới nào, không có RPC/endpoint mới. Đây thuần là lớp trình bày thêm trên dữ liệu đã có.

## Related Code Files

**Create**
- `/Users/huynh.van.quoi/Documents/examinate/src/components/ui/chart.tsx` — primitive dùng chung
  (Recharts wrapper, khuôn shadcn/ui chart chuẩn: `ChartContainer`, `ChartTooltip`,
  `ChartTooltipContent`, đọc màu qua CSS variable `--chart-N`, KHÔNG import gì từ `features/teacher`).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-weak-questions-chart.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-exams-attempts-chart.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-top-wrong-chart.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/practice-score-trend-chart.tsx`
  (học sinh — kiểm kỹ import, không được kéo theo TanStack Query)

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/package.json` — thêm dependency `recharts` (Phase này
  là phase DUY NHẤT sau Phase 5 còn động vào `package.json`; chạy sau khi Phase 5 đã xong hẳn).
- `/Users/huynh.van.quoi/Documents/examinate/src/index.css` — thêm khối `--chart-1/2/3` (alias
  `var(--primary)`/`var(--accent-pink)`/`var(--success-soft)`) vào `@theme inline`. KHÔNG đổi token
  màu nào đã có.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-exam-section.tsx`
  — thêm `<PracticeWeakQuestionsChart>` phía trên bảng đã có.
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/practice-dashboard.tsx` (hoặc file
  con của nó) — thêm 2 chart vào đúng vị trí phía trên 2 bảng tương ứng.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/components/exam-practice-history.tsx`
  — thêm `<PracticeScoreTrendChart>` phía trên bảng, chỉ khi đủ ≥ 2 lượt đã nộp.

**KHÔNG chạm**
- Bất kỳ RPC/Edge Function nào (Phase 1/2) — dữ liệu đã đủ, không cần API mới.
- `practice-history-table.tsx`, `practice-weak-questions-table.tsx`,
  `practice-overview-table.tsx`, `practice-top-wrong-table.tsx` — bảng giữ nguyên, chart là lớp
  bổ sung phía trên, không sửa logic/props hiện có của bảng.

## Implementation Steps

1. Gọi Skill `dataviz` (dùng tool `Skill`, tên `dataviz`) — đọc quy trình 7 bước, đặc biệt
   `references/choosing-a-form.md` (xác nhận cả 3 ca đúng là bar/line, không phải chỗ nào nên là
   "stat tile" thay vì chart) và `references/color-formula.md` + chạy thử
   `scripts/validate_palette.js` với giá trị `--primary` hiện tại của repo (đọc từ `index.css`,
   đổi oklch → hex nếu script cần hex) ở cả `--mode light` và `--mode dark`.
2. `npm install recharts`. Xác nhận version lock trong `package-lock.json` được commit cùng.
3. Thêm khối `--chart-1/2/3` vào `@theme inline` trong `index.css`, alias đúng 3 token pastel đã có
   (không phát minh màu mới).
4. Viết `src/components/ui/chart.tsx` theo khuôn `ChartContainer`/`ChartTooltip` chuẩn shadcn/ui,
   import `recharts`. Đây là file DUY NHẤT trong `src/components/ui/` được phép import `recharts`
   trực tiếp — mọi chart cụ thể dùng lại qua đây, không tự import `recharts` riêng lẻ.
5. Viết `practice-weak-questions-chart.tsx`: nhận `stats: PracticeWeakQuestion[]`, tính tỷ lệ
   `times_wrong/times_answered`, sắp giảm dần, lấy top 15-20, bar chart ngang hoặc dọc (chọn dọc nếu
   nhãn "Q101" ngắn, ngang nếu cần nhãn dài hơn — implementer tự quyết theo thẩm mỹ, miễn không
   chồng nhãn). Tooltip hiện đúng số câu + tỷ lệ % + số lượt trả lời.
6. Viết `practice-exams-attempts-chart.tsx`: nhận `rows` từ `practice_dashboard_overview`, bar chart
   số lượt luyện/đề, sắp giảm dần, tooltip hiện tên đề đầy đủ (tên có thể dài hơn nhãn trục X rút
   gọn).
7. Viết `practice-top-wrong-chart.tsx`: nhận `rows` từ `practice_top_wrong_questions`, bar chart,
   nhãn kết hợp tên đề rút gọn + số câu (vd "Đề A · Q101"), tooltip hiện đầy đủ tên đề + part +
   số lần sai.
8. Viết `practice-score-trend-chart.tsx`: nhận `attempts: PracticeAttemptRow[]` đã lọc theo đề (từ
   `exam-practice-history.tsx`), lọc tiếp `submitted_at != null`, sắp theo `started_at` tăng dần,
   tính `raw_correct/raw_total*100`, line chart, trục X nhãn "Lượt {i+1}" (không dùng ngày thô —
   khoảng cách ngày không đều làm trục X méo, thứ tự lượt mới là thứ học sinh quan tâm). `< 2` điểm
   dữ liệu → không render chart, chỉ render bảng như hiện tại (component cha quyết định qua điều
   kiện length, không phải chart tự ẩn bên trong).
9. Gắn 3 chart GV + 1 chart HS vào đúng vị trí trong 4 file "Modify" ở trên.
10. Soát lại theo bước 6 của skill `dataviz` (accessibility pass): legend chỉ cần khi ≥ 2 series
    (không cần ở đây vì cả 4 chart đều 1 series — tiêu đề chart đã đủ đặt tên chuỗi); có bản xem dữ
    liệu dạng bảng (chart nào cũng đã có bảng kề bên đóng vai trò này — không cần dựng thêm).
11. `npm run typecheck && npm run lint && npm run verify:student-bundle`. `verify:student-bundle`
    là gate quan trọng nhất — xác nhận `recharts` + `chart.tsx` không kéo theo TanStack Query nào
    (bản thân chúng không phụ thuộc react-query, nhưng vẫn phải đo, không giả định).
12. Xem bằng mắt (đọc code + nếu có dev server thì mở thật): 3 chart GV render đúng dữ liệu thật
    (đối chiếu vài số bằng `psql`), chart HS chỉ hiện khi ≥ 2 lượt, ẩn đúng khi < 2 lượt.

## Todo List

- [x] Gọi Skill `dataviz`, đọc `choosing-a-form.md` + `color-formula.md`, chạy `validate_palette.js`
- [x] `npm install recharts`
- [x] `--chart-1/2/3` token mới trong `index.css`, alias palette có sẵn
- [x] `src/components/ui/chart.tsx` — primitive dùng chung, file DUY NHẤT import `recharts` trực tiếp
- [x] `practice-weak-questions-chart.tsx` — top 15-20 theo TỶ LỆ sai, không phải số đếm thô
- [x] `practice-exams-attempts-chart.tsx` — chỉ số lượt luyện, KHÔNG dual-axis với điểm TB
- [x] `practice-top-wrong-chart.tsx` — nhãn kèm tên đề (tránh trộn `question_no` giữa các đề)
- [x] `practice-score-trend-chart.tsx` — dùng `raw_correct/raw_total`%, KHÔNG `total_score`; ẩn khi < 2 lượt
- [x] Gắn 4 chart vào đúng 4 file, không sửa logic bảng đã có
- [x] Tooltip hover đầy đủ cho cả 4 chart
- [x] `typecheck` / `lint` / `verify:student-bundle` xanh
- [x] Xem bằng mắt, đối chiếu vài số bằng `psql`

## Success Criteria

- 4 chart mới, mỗi chart có tooltip hover hiện số chính xác.
- Không chart nào dùng dual-axis; không chart nào dùng `total_score` cho chuỗi có thể lẫn `scope='part'`.
- Màu chart lấy từ token `--chart-1/2/3` alias palette có sẵn, đã qua `validate_palette.js`.
- `verify:student-bundle` xanh — `recharts`/`chart.tsx`/`practice-score-trend-chart.tsx` không kéo
  TanStack Query vào bundle học sinh.
- Chart HS chỉ hiện khi ≥ 2 lượt đã nộp của đúng đề đang xem.
- `typecheck`/`lint` sạch, không file mới nào vượt 200 dòng.
- Bảng dữ liệu đã có ở cả 4 nơi vẫn còn nguyên — chart là bổ sung, không thay thế.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Vô tình làm dual-axis ở trang `/teacher/practice` | Trung bình | Vi phạm nguyên tắc dataviz, đọc sai trực quan | Bước 6: chỉ 1 chart (số lượt), điểm TB giữ dạng bảng |
| `recharts` kéo theo dependency phụ làm phình bundle HS | Thấp | `verify:student-bundle` đỏ | Bước 11 là gate bắt buộc, không bỏ qua |
| Chart điểm HS dùng `total_score` → nhiều điểm NULL khi lượt scope='part' | Trung bình | Chart gãy khúc/thiếu điểm, gây hiểu lầm | Bước 8 dùng `raw_correct/raw_total`% thay vì `total_score` |
| Chạy song song với Phase 5 (cả hai cùng sửa `package.json`) | Cao nếu không chờ | Xung đột `package.json`/lock file | Phase này CHỈ chạy sau khi Phase 5 báo DONE |
| Chart top-wrong trộn `question_no` trùng giữa 2 đề khác nhau | Thấp (RPC Phase 1 đã group theo `exam_id`) | Đọc sai nếu nhãn chỉ ghi số câu, không ghi tên đề | Bước 7: nhãn kèm tên đề rút gọn |

**Rollback:** revert commit của phase + `npm uninstall recharts`. Không migration, không dữ liệu →
không cascade. Bảng cũ vẫn nguyên vẹn nên UI không "trắng trang" nếu rollback.

## Security Considerations

- Không có bề mặt bảo mật mới — chart chỉ render dữ liệu ĐÃ được RPC/Edge Function lọc quyền từ
  Phase 1/2. Không có query/fetch mới, không có tham số nào từ client tới server ở phase này.
- `chart.tsx` phía học sinh không được import bất cứ thứ gì có thể kéo theo `@tanstack/react-query`
  hoặc file trong `src/features/teacher/` — vi phạm là hỏng rào cấu trúc §7 CLAUDE.md.

## Next Steps

- **Cần trước:** Phase 3 + Phase 4 (UI/dữ liệu để gắn chart vào) **và Phase 5** (giữ
  `package.json` không xung đột — phase này chạy SAU CÙNG, không song song với bất kỳ phase nào).
- Không thuộc phạm vi phase này: chart nhiều chuỗi (so sánh nhiều học sinh cùng lúc), filter theo
  khoảng thời gian — chỉ làm khi người dùng thật sự yêu cầu (YAGNI).
