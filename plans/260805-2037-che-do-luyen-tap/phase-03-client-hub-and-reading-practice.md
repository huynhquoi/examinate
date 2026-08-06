# Phase 03 — Client HS: hub + nhập tên + luyện part Đọc + xem đáp án ngay

**Ưu tiên:** Cao · **Trạng thái:** ⚪ chưa làm · **Effort:** L · **Phụ thuộc:** 02

Route `/practice`: gõ tên một lần → thẻ các đề → chọn Part 5/6/7 + tự set giờ → làm bài → **nộp là thấy đáp án + giải thích ngay**. Part Nghe và full test ở phase 04.

## Context

- [plan.md](plan.md) · [phase 02](phase-02-edge-functions-practice.md) (hợp đồng 4 function, hình dạng lỗi)
- Mẫu để bắt chước: `src/routes/join-exam.tsx` (localStorage-first → form → lỗi tiếng Việt của server) · `src/routes/take-exam.tsx` (vòng đời fetch thuần, `Centered`, `describe(err)`) · `src/features/exam/join-api.ts` (`JoinRejectedError`, `MalformedPayloadError`)
- Dùng lại NGUYÊN VẸN: `src/features/exam/components/question-group.tsx` · `components/answer-options.tsx` · `components/passage-panel.tsx` · `src/features/result/components/answer-review.tsx` (+ `review-group-card`, `review-navigator`, `review-question-card`) · `src/features/result/components/part-breakdown.tsx` nếu shape khớp
- Khuôn localStorage: `src/features/exam/join-token-store.ts` (kiểm UUID khi đọc, `safeLocalStorage`)
- Route table: `src/app.tsx` — NEVER #8 được cưỡng chế ở đây

## Key Insights

**`/practice` là route KHÔNG AUTH THỨ BA, và nó YẾU HƠN hai cái kia. Nói thẳng ra.**
`/j/:slug` và `/t/:token` gác bằng một UUID không đoán được. `/practice` không có gì cả — ai cũng mở được. Cái nó cho người lạ khi vừa mở: **một ô nhập tên**. Không danh sách đề, không tên em nào, không nội dung.

Credential là **họ tên trong roster** — cùng loại credential quyết định #2 của plan link lớp đã chấp nhận. Nên NEVER #8 không bị phá (nó cấm "trang ai cũng vào được mà không cần biết gì"), nhưng hàng rào mỏng hơn một lớp, và người đọc CLAUDE.md phải biết điều đó. Ba thứ giữ nó ở mức chấp nhận được:

1. Không liệt kê, không autocomplete, không endpoint tra tên (giống `/j/:slug`)
2. `noindex` + `robots.txt` — đã có ở §9
3. Payoff giới hạn ở **đề GV chủ động bật** `practice_enabled` (quyết định #2)

**KHÔNG đổi `/practice` thành một đường dẫn khó đoán.** Học sinh phải gõ được nó, và bảo mật bằng path bí mật là đúng loại việc NEVER #10 gọi là vô dụng. Nếu cần thêm một lớp thật thì lớp đó là một slug do GV quản lý — và đó là một tính năng khác, không phải một cái tên route.

**KHÔNG TanStack Query ở subtree này** (CLAUDE.md §7). `QueryClientProvider` chỉ tồn tại trong `/teacher`, nên route này về mặt cấu trúc không chạm tới được. `fetch` thuần, cùng khuôn `take-exam.tsx`. `verify:student-bundle` canh.

**Token định danh vào localStorage, và kiểm nó TRƯỚC khi hỏi tên.**
Khoá: `examinate:practice-identity` — **một khoá duy nhất, không theo đề**. Đó là cả điểm của quyết định #8: gõ tên một lần cho mọi đề. Cùng lý do `join-token-store.ts` kiểm `UUID_RE` khi đọc: localStorage là vùng người dùng sửa được, và một giá trị rác thành một request 403 với màn hình lỗi nói sai nguyên nhân.

**Token chết phải có lối ra — bài học đã trả giá ở plan link lớp.**
`forgetJoinToken` sinh ra vì token nhớ trong máy mà chết thì học sinh bị khoá ngoài **không đường về form nhập tên**. Ở đây cùng cái bẫy: GV xoá em ấy khỏi roster → `practice_identity_tokens` cascade → token trong máy vô dụng, và hub cứ 403 mãi. Nên **`practice-hub` trả 403 là XOÁ token rồi hiện lại form nhập tên**, ngay trong cùng một lần mở trang. Một bước, không phải hai — khác `/j/:slug` vì ở đó việc kiểm token tốn một lời gọi `start-attempt` có đóng dấu giờ, còn `practice-hub` thì không đóng dấu gì.

**KHÔNG lưu đáp án luyện tập vào localStorage.**
`answer-storage.ts` tồn tại để bảo vệ một phiên thi 2 tiếng CÓ ĐIỂM VÀO SỔ. Luyện tập không có cả hai (quyết định #3: mất thì làm phát khác). Thêm nó vào đây nghĩa là các khoá `examinate:answers:<practiceAttemptId>` tích lại trong máy học sinh mà **không có ai dọn** — trang luyện tập không quay lại lượt cũ nên không bao giờ đọc chúng nữa. Đáp án nằm trong React state.

Lối ra nếu chuyện này cắn thật (ghi lại để phiên sau không phải suy lại): dùng `useAnswerStore(practiceAttemptId, {})` và gọi `clearAnswers` ngay sau khi `practice-submit` trả 200.

**Không có URL cho phiên luyện — có chủ đích.**
Một route `/practice/:practiceAttemptId` nghĩa là F5 phải resume được, và resume cần server nhớ đáp án dở, tức là một `sync-answers` thứ hai. Đúng bộ máy quyết định #3 gỡ bỏ. Nên phiên luyện sống trong state của `/practice`, F5 là về hub. Cái bù duy nhất được cấp: `beforeunload` confirm khi đang có bài dở — cảnh báo không kèm lối ra là bug, và ở đây lối ra là "đừng reload".

**Dùng lại `AnswerReview` là phần thắng lớn nhất của phase này.**
`practice-submit` đã được ép trả đúng hình dạng nhánh MỞ của `buildResultPayload` (phase 02), nên trang xem lại là `<AnswerReview groups={...} questions={...} />` — không component mới, và luật "dữ liệu không tới thì không có gì để ẩn" của nó áp dụng nguyên vẹn. Việc đầu tiên của phase này là **đối chiếu `ReviewGroup`/`ReviewQuestion` trong `src/features/result/result-types.ts` với payload thật**; lệch một field thì sửa payload ở phase 02, KHÔNG fork component.

**Giữ mọi file dưới 200 dòng.** Route là một máy trạng thái 4 nhánh (`identify → hub → doing → review`) delegate ra 4 component. Viết inline là vượt ngay ở nhánh thứ ba.

## Requirements

### `src/features/practice/practice-identity-store.ts`

```ts
readIdentityToken(): string | null      // kiểm UUID_RE, qua safeLocalStorage()
saveIdentityToken(token: string): void
forgetIdentityToken(): void
```

Khoá `examinate:practice-identity`. **KHÔNG lưu tên** — tên là credential (nhập lại đúng tên = nhận lại token).

### `src/features/practice/practice-api.ts`

```ts
practiceJoin(name): Promise<{ identityToken, studentName }>
practiceHub(token): Promise<PracticeHub>
practiceStart(token, input): Promise<PracticeSession>
practiceSubmit(token, attemptId, answers): Promise<PracticeResult>
```

`fetch` thuần. 4xx mang message của server → `PracticeRejectedError`. 403 ở `practiceHub` → `IdentityExpiredError` riêng (route xử lý bằng cách quên token). 5xx → `Error` chung "thử lại". Payload thiếu field bắt buộc → `MalformedPayloadError` (dùng lại từ `exam-errors.ts`).

`FUNCTIONS_BASE` khai lại tại chỗ, đúng tiền lệ `join-api.ts` / `listening-api.ts`.

### `src/features/practice/practice-types.ts`

`PracticeHub`, `PracticeSession`, `PracticeResult`. **Khai lại độc lập** với `_shared/*` (chúng là Deno, kéo vào bundle Vite là vỡ) — cùng ghi chú đầu `exam-types.ts`. Hợp đồng được cưỡng chế bằng `verify:practice-flow` (phase 06), không bằng type dùng chung.

`PracticeResult.groups/questions` **dùng lại `ReviewGroup`/`ReviewQuestion`** từ `src/features/result/result-types.ts` — không khai lại. Đó là cách bắt lệch hợp đồng lúc typecheck.

### `src/routes/practice.tsx`

```
mount → readIdentityToken()
  không có  → <IdentifyForm>
  có        → practiceHub(token)
                403 → forgetIdentityToken() + <IdentifyForm>  (một bước, không hai)
                ok  → <PracticeHubView>
chọn đề + part + giờ → practiceStart → <PracticeSession>
nộp                  → practiceSubmit → <PracticeReview>
"Luyện lại" / "Về danh sách" → practiceHub lại
```

`beforeunload` confirm khi đang ở `PracticeSession` và có ít nhất một câu đã chọn.

### Component (`src/features/practice/components/`)

| File | Việc |
|---|---|
| `identify-form.tsx` | Một input họ tên. `autoComplete="off"`, không datalist, không gợi ý. Dòng luật: "Gõ đúng họ tên như giáo viên đã nhập, **có dấu**." **KHÔNG tên ví dụ** — xem Risk |
| `practice-hub-view.tsx` | Thẻ mỗi đề: tiêu đề, số lượt đã luyện, nút cho từng part CÓ trong đề. Phase 03 chỉ bật **Part 5/6/7**; part Nghe và "Full test" hiện nhưng **disabled + "sắp có"** |
| `part-picker.tsx` | Chọn giờ: `KHÔNG giới hạn` / 15' / 30' / 45' / 60'. Mặc định **không giới hạn** — luyện theo part là để học chậm (quyết định #7) |
| `practice-session.tsx` | Danh sách `QuestionGroup` (dùng lại), đồng hồ đếm xuống nếu có, nút Nộp + confirm |
| `practice-review.tsx` | `<ScoreLine>` (đúng/tổng) + `<AnswerReview>` (dùng lại) + nút "Luyện lại part này" / "Về danh sách" |

Đồng hồ luyện tập: `Date.now()` phía client, đếm từ lúc mount. **KHÔNG** dùng `useExamTimer` — hook đó neo vào `timing.serverNow` + deadline server, thứ payload luyện tập cố ý không có. Hết giờ → **tự nộp**, không khoá cứng: cùng tinh thần clamp-không-reject của §7.

### `src/app.tsx`

Thêm `<Route path="/practice" element={<Practice />} />`. **Import tĩnh**, cùng lý do `TakeExam` / `JoinExam`: màn hình đầu tiên học sinh thấy trên mạng nhà. Sửa comment đầu file: **BA** route không auth, và ghi rõ `/practice` không có UUID gác + ba thứ giữ nó ở mức chấp nhận được.

## Related Code Files

**Tạo:**
- `src/features/practice/practice-identity-store.ts`
- `src/features/practice/practice-api.ts`
- `src/features/practice/practice-types.ts`
- `src/features/practice/components/identify-form.tsx`
- `src/features/practice/components/practice-hub-view.tsx`
- `src/features/practice/components/part-picker.tsx`
- `src/features/practice/components/practice-session.tsx`
- `src/features/practice/components/practice-review.tsx`
- `src/routes/practice.tsx`

**Sửa:**
- `src/app.tsx` — route + comment "ba route không auth"

## Implementation Steps

1. **Đối chiếu `ReviewGroup`/`ReviewQuestion` với payload `practice-submit` TRƯỚC KHI viết gì khác.** Lệch → sửa phase 02, không fork component
2. `practice-identity-store.ts` + `practice-types.ts`
3. `practice-api.ts` — 4 hàm, `IdentityExpiredError` riêng cho 403 của hub
4. `identify-form.tsx` + `practice-hub-view.tsx` + `part-picker.tsx`
5. `practice-session.tsx` — dùng lại `QuestionGroup`, đồng hồ client, tự nộp khi hết giờ
6. `practice-review.tsx` — dùng lại `AnswerReview`
7. `routes/practice.tsx` — máy trạng thái 4 nhánh, `beforeunload`
8. Route + comment trong `app.tsx`
9. `npm run typecheck && npm run lint && npm run verify:student-bundle`

## Todo List

- [ ] Đối chiếu type review ↔ payload (bước 1, làm trước)
- [ ] `practice-identity-store.ts` — một khoá, kiểm UUID, không lưu tên
- [ ] `practice-api.ts` — 4 hàm + `PracticeRejectedError` + `IdentityExpiredError`
- [ ] `identify-form.tsx` — `autoComplete="off"`, không datalist, **không tên ví dụ**
- [ ] `practice-hub-view.tsx` — chỉ hiện part CÓ trong đề; Nghe/full test disabled ở phase này
- [ ] `part-picker.tsx` — mặc định KHÔNG giới hạn
- [ ] `practice-session.tsx` — dùng lại `QuestionGroup`, đồng hồ client, hết giờ tự nộp
- [ ] `practice-review.tsx` — dùng lại `AnswerReview`, KHÔNG component review mới
- [ ] `routes/practice.tsx` — 403 hub → quên token + hỏi tên lại trong MỘT bước
- [ ] `beforeunload` confirm khi có bài dở
- [ ] KHÔNG localStorage cho đáp án
- [ ] Route `/practice` (import tĩnh) + comment "ba route không auth" ở `app.tsx`
- [ ] typecheck + lint + `verify:student-bundle`
- [ ] Mọi file dưới 200 dòng

## Success Criteria

- [ ] Gõ tên đúng → vào hub, thấy đúng các đề `practice_enabled`
- [ ] F5 trên `/practice` → **không hỏi tên lại**, vào thẳng hub
- [ ] Xoá localStorage → hỏi tên lại → vào được hub như cũ
- [ ] GV xoá em đó khỏi roster → mở lại `/practice` → **hiện form nhập tên** (không màn hình lỗi treo)
- [ ] Tên sai → thấy message của server, form vẫn ở đó, gõ lại được ngay
- [ ] Trang KHÔNG hiển thị / KHÔNG gợi ý bất kỳ tên nào trong roster (kiểm cả DOM và network)
- [ ] Luyện Part 5 → **đúng 30 câu**, không câu part khác
- [ ] Nộp → thấy đáp án + giải thích **ngay**, không cần GV làm gì
- [ ] Trang xem lại chỉ có **câu của part vừa luyện** — đếm, không chỉ nhìn
- [ ] "Luyện lại part này" → lượt MỚI, câu trắng, không mang đáp án lần trước
- [ ] Đặt giờ 15' → hết giờ **tự nộp**, không mất bài đã làm
- [ ] Đang làm dở, bấm reload → hiện confirm; xác nhận → về hub (đã chấp nhận mất)
- [ ] DevTools → Network trên `practice-start`: **không** `correct_answer`, `explanation`, `transcript`
- [ ] `verify:student-bundle` xanh (không kéo TanStack Query / code GV vào bundle)
- [ ] Không khoá `examinate:answers:*` nào được tạo trong lúc luyện

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| Đặt một tên Việt trông như thật làm ví dụ trên form | **Cấm tên ví dụ.** Lỗi này đã xảy ra thật ở plan link lớp (phase 05: "Nguyễn Văn An" là chuỗi con của một em thật). Chỉ mô tả luật |
| Học sinh không biết phải gõ có dấu | Nói trước trên form, không đợi lỗi |
| Token chết → khoá ngoài không đường về | 403 ở hub = quên token + hỏi tên, có test |
| Chiếm quyền luyện bằng tên bạn cùng lớp | **Đã chấp nhận** — cùng rủi ro quyết định #2 plan link lớp. Hậu quả hẹp hơn: chỉ xem được đáp án đề đã bật, không chạm bài thi thật |
| Mất bài giữa buổi luyện | Đã chấp nhận (quyết định #3). `beforeunload` là lối ra duy nhất được cấp |
| Fork `AnswerReview` vì lệch một field | Bước 1 đối chiếu type TRƯỚC; lệch thì sửa server |
| TanStack Query lọt vào bundle trang thi | Provider nằm trong `/teacher`; `verify:student-bundle` canh |
| `practice-session.tsx` phình quá 200 dòng | Tách `part-picker` + dùng lại `QuestionGroup` ngay từ bước 4 |

## Security Considerations

- Không lưu tên vào localStorage — chỉ token
- Không endpoint nào tra tên. Khớp tên chỉ xảy ra trong `practice_identify` (phase 01)
- `/practice` **không có UUID gác** — điều này được ghi vào `app.tsx` và CLAUDE.md §2 (phase 06), không để phiên sau tự phát hiện
- Đáp án chỉ tới client sau `practice-submit`, và chỉ của part đã làm (phase 02)

## Next Steps

Phase 04 mở nút Nghe + full test trên cùng hub, dùng đúng 4 function này. Phase 06 chạy E2E + browser thật.
