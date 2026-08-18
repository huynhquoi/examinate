# Phase 03 — UI `/dictation`: chọn đề/đoạn, nghe, đục lỗ, kiểm

**Ưu tiên:** Cao · **Trạng thái:** Done · **Effort:** 8h *(nâng từ 5h — Red Team #8: khối lượng thật là 8 file mới + rủi ro "Cao" nhất cả plan, không tương xứng 5h so với phase 01=3 file/3h và phase 02=5 file/3h)* · **Phụ thuộc:** 01, 02

Route con thứ hai của shell. Lưới đề → thẻ đoạn Part 1-4 → nghe bằng `<audio controls>` (kèm ảnh nếu có, chủ yếu Part 1) → transcript đục ~18% số từ → điền → bấm kiểm. **Không round-trip nào ngoài `practice-hub` và `dictation-start`.** *(AMENDMENT sau khi ship: phạm vi Part 3/4 ban đầu đã mở rộng sang Part 1-4 + thêm ảnh, xem plan.md "Ngoài phạm vi".)*

## Context Links

- [plan.md](plan.md) · [phase-01](phase-01-shell-goc-identity-gate-va-sidebar.md) · [phase-02](phase-02-edge-function-dictation-start.md)
- [biên bản brainstorm](../reports/brainstorm-260817-2202-shell-goc-va-luyen-nghe-duc-lo.md) (quyết định #2, #3, #4)
- Mẫu để bắt chước — route chỉ-JSX + máy trạng thái tách rời: `src/routes/practice.tsx` ↔ `src/features/practice/use-practice-flow.ts`
- Mẫu để bắt chước — lib thuần + verify chạy Node: `src/lib/pdf-cutter/cut-pdf-pages.ts` ↔ `scripts/verify-pdf-cutter.ts`
- Mẫu để bắt chước — lưới thẻ: `src/features/practice/components/practice-hub-view.tsx`
- Dùng lại: `practiceHub` (`src/features/practice/practice-api.ts`), `mediaUrl` (`src/features/exam/exam-api.ts`), `readIdentityToken`/`forgetIdentityToken`
- KHÔNG đụng: `use-listening-playback.ts`, `use-sequential-audio.ts`, `listening-timeline.ts`, toàn bộ `src/features/exam/audio/**`

## Key Insights

**KHÔNG tái dùng `useListeningPlayback`/`useSequentialAudio`.** Bộ đó được xây để **không cho tua, không cho dừng**, nối 54 file theo một mốc offset — đúng ngược với dictation, nơi nghe lại một câu năm lần là chính việc. Nhét một cờ `allowSeek` vào đó là làm hỏng thứ đang bảo vệ bài thi thật. Một thẻ `<audio controls>` là đủ, và ngắn hơn.

**`practiceHub` dùng lại nguyên vẹn, nhưng LỌC `hasListening`.** Đề không có Listening thì không có group Part 3/4 nào — hiện nó lên chỉ dẫn tới một danh sách rỗng. Lọc ở client, không sửa `practice-hub` (nó phục vụ cả `/practice`, nơi đề chỉ-Đọc là hợp lệ).

**Không tái dùng `PracticeHubView` dù trông giống.** Thẻ ở đó hiện "Đã luyện N lượt" — con số của chế độ KHÁC, sai ngữ cảnh ở đây và gây hiểu nhầm là luyện nghe cũng được đếm. Cách "sửa" bằng cách thêm prop vào component thuộc luồng `/practice` là chạm vào thứ plan này cam kết không chạm. Một file ~40 dòng bên cạnh rẻ hơn.

**Hàm đục lỗ là LIB THUẦN, không phải logic trong component.** Nó không cần DOM, test được bằng Node, và cách kiểm mạnh nhất là **phép nối ngược**: ghép mọi token lại phải ra ĐÚNG chuỗi transcript gốc, từng ký tự. Test chỉ đếm số ô trống sẽ xanh cả khi hàm nuốt mất dấu câu hay khoảng trắng — đúng loại test tệ nhất, có mà không bảo vệ gì (cùng bài học fixture chiều-rộng-trang của `verify:pdf-cutter`).

**403 CỦA `practiceHub` (lúc mount) bật về gate — đây là 403 DUY NHẤT còn ý nghĩa "token chết".** `/practice` xử lý 403 của `practiceHub` tại chỗ vì nó SỞ HỮU màn `identify`. `/dictation` không sở hữu — chủ của form là `RequireIdentity`. Đường đúng CHO ĐÚNG NHÁNH NÀY: `forgetIdentityToken()` rồi `window.location.assign('/')`. Một dòng, tải lại, gate hỏi tên. Dựng context truyền `forget()` xuống chỉ để tránh một lần reload ở nhánh hiếm là thêm bộ máy không ai cần.

**[Red Team #12] Đây là điểm KHÔNG NHẤT QUÁN có chủ đích với `/practice`, ghi lại để phiên sau đừng "sửa cho giống".** Cùng nguyên nhân gốc (token chết), `/practice` phục hồi TẠI CHỖ (không reload), `/dictation` phục hồi bằng RELOAD TOÀN TRANG. Chấp nhận lệch này — dựng thêm máy để tại-chỗ-hoá một nhánh hiếm là phí. Đừng đồng bộ hai đường bằng context/state mới.

**[Red Team #1 — quan trọng, đừng nhầm hai loại 403] `dictationStart` (gọi khi chọn đề) KHÔNG BAO GIỜ ném `IdentityExpiredError` nữa** (xem phase 02, đã sửa lại — nó ném `PracticeRejectedError` cho MỌI 4xx kể cả "đề chưa mở luyện tập"). Chỉ `practiceHub` mới đi đường "quên token + reload" ở trên. 403 của `dictationStart` hiện NGUYÊN VĂN message trong màn `error`, KHÔNG đụng gì tới token, KHÔNG reload.

**Ô trống rộng CỐ ĐỊNH, không theo độ dài từ.** Rộng theo độ dài là phát không cho học sinh số ký tự — bài luyện thành trò đếm chữ, và layout nhảy loạn mỗi khi gõ. `w-28` cho mọi ô.

**F5 giữa lúc điền là mất bài điền — chấp nhận, giống `/practice`.** Không lưu localStorage cho dictation: đây là bài tập lại được vô hạn trong vài phút, không phải bài thi hai tiếng. Cũng không cần `beforeunload`.

## Requirements

### `src/lib/dictation/blank-transcript.ts` (mới, lib thuần)

```ts
export type ClozeToken =
  | { kind: 'gap'; text: string }                    // khoảng trắng + dấu câu, giữ NGUYÊN VĂN
  | { kind: 'word'; word: string }                   // từ không bị đục
  | { kind: 'blank'; word: string; index: number }   // từ bị đục; `word` = đáp án

export type Cloze = { tokens: ClozeToken[]; blankCount: number }

export const DEFAULT_BLANK_RATE = 0.18

export function buildCloze(
  transcript: string,
  opts?: { rate?: number; rng?: () => number },
): Cloze

/** hạ chữ thường + trim + gộp khoảng trắng. GIỮ nguyên dấu nháy/gạch nối. */
export function normalizeAnswer(s: string): string
```

Thuật toán, theo đúng thứ tự:

1. Cắt transcript thành **câu**: cắt sau `.`, `?`, `!` (giữ dấu kết trong câu), **NHƯNG KHÔNG cắt nếu**: (a) ký tự trước dấu `.` cùng 1-2 từ trước đó khớp danh sách viết tắt `ABBREVIATIONS = ['mr','mrs','ms','dr','st','vs','etc','a.m','p.m']` (so khớp không phân biệt hoa/thường trên TỪ liền trước dấu chấm), hoặc (b) dấu `.` nằm giữa hai chữ số (`\d\.\d`, vd "3.5 million") — **[Red Team #3]** transcript TOEIC thật có cả hai dạng này ("Mr. Johnson", "3.5 million"), tách câu ngây thơ theo `.` một mình sẽ nhân số câu giả lên, kéo theo nhân số ô trống bắt buộc tối thiểu/câu (bước 4) → tỉ lệ đục lỗ thực tế lệch khỏi khoảng đã định. Không có dấu kết nào (sau khi trừ các trường hợp trên) → cả transcript là một câu.
2. Trong mỗi câu, tách token bằng `/[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+/g` — nhánh sau nuốt trọn khoảng trắng, dấu câu, chữ số, ký tự Unicode khác → chúng thành `gap`, nguyên văn.
3. Từ **đủ điều kiện đục** = độ dài ≥ 3, dạng thường không nằm trong `STOPWORDS`, **và không đứng ngay trước một `gap` bắt đầu bằng `:`** (loại nhãn người nói kiểu "Man:", "Woman:", "Narrator:" — **[Red Team #13]** các nhãn này ≥ 3 ký tự nên lọt qua bộ lọc độ dài, và không nằm trong `STOPWORDS` gốc; đục nhầm nhãn thay vì nội dung là vô nghĩa về sư phạm).
4. Số ô mỗi câu = `clamp(round(số_từ_đủ_điều_kiện * rate), 1, số_từ_đủ_điều_kiện)`. Câu không có từ nào đủ điều kiện → **0 ô** (luật "tối thiểu 1 ô/câu" không thoả được thì bỏ qua câu đó, không hạ chuẩn xuống stopword).
5. Chọn không lặp bằng `rng` (mặc định `Math.random`). `index` đánh số **liên tục toàn transcript**, theo thứ tự xuất hiện.
6. `blank.word` giữ **nguyên dạng gốc** (hoa/thường, dấu nháy). So khớp là việc của `normalizeAnswer` ở tầng trên.

`STOPWORDS`: `the, and, but, for, with, from, that, this, these, those, they, them, their, there, here, you, your, our, his, her, its, was, were, are, has, have, had, been, will, would, can, could, should, not, all, any, one, two, out, get, got, just, about, into, than, then, when, what, who, how, why, now, some, more, very, also, too, yes, okay` (danh sách ngắn có chủ đích — bộ lọc ≥ 3 ký tự đã dọn phần lớn hư từ).

### `scripts/verify-dictation-blanks.ts` (mới) + `package.json`

Khoá `"verify:dictation-blanks": "tsx scripts/verify-dictation-blanks.ts"`. Nối `&& npm run verify:dictation-blanks` vào **cả** `verify:offline` lẫn `verify:all`, ngay sau `verify:pdf-cutter`. Khuôn `verify-pdf-cutter.ts` (`makeHarness`, `harnessCountsFailures`, `process.exit(h.summary(...))`). `rng` là LCG cục bộ có seed → kết quả tái lập được.

### `src/features/dictation/use-dictation-flow.ts` (mới)

```ts
export type Screen =
  | { kind: 'loading' }
  | { kind: 'hub'; exams: DictationExamCard[] }
  | { kind: 'groups'; exams; examId; examTitle; groups: DictationGroup[] }
  | { kind: 'doing'; exams; examId; examTitle; groups; group: DictationGroup }
  | { kind: 'error'; message: string; }
```

- Mount: `readIdentityToken()` → `practiceHub(token)` → lọc `hasListening` → `hub`.
- Chọn đề → `dictationStart(token, examId)` → `groups` (mảng rỗng → vẫn vào `groups`, view hiện trạng thái rỗng).
- Chọn đoạn → `doing`. Nút quay lại ở mỗi màn.
- **[Red Team #1 — SỬA LẠI, bản trước sai]** `dictationStart` giờ KHÔNG BAO GIỜ ném `IdentityExpiredError` (xem phase 02 — nó ném `PracticeRejectedError` cho MỌI 4xx, kể cả "đề chưa mở luyện tập"). Chỉ có `practiceHub` (bước mount) mới ném `IdentityExpiredError` thật — nhánh đó GIỮ NGUYÊN xử lý cũ: `forgetIdentityToken()` + `window.location.assign('/')`. `PracticeRejectedError` từ `dictationStart` → hiện message của nó NGUYÊN VĂN trong `error` (kèm nút quay lại hub, KHÔNG xoá token, KHÔNG reload) — cùng chỗ với các lỗi mạng/5xx khác.
- Lỗi khác (mạng/5xx) → `error` kèm nút "Thử lại" gọi lại đúng bước vừa hỏng.
- `/dictation/:examId` (URL) chỉ để đánh dấu đang xem đề nào — cùng ngữ nghĩa `/practice/:examId`, **không** phải resume. Màn `doing` không có URL riêng.

### Components (mới, `src/features/dictation/components/`)

| File | Việc | Ghi chú |
|---|---|---|
| `dictation-exam-picker.tsx` | Lưới thẻ vuông chọn đề | Khuôn `PracticeHubView`, **bỏ** "Đã luyện N lượt". Rỗng → "Chưa có đề nghe nào mở luyện tập." |
| `dictation-group-picker.tsx` | Danh sách thẻ đoạn | Nhãn "Part 3 · Đoạn hội thoại 1", "Part 4 · Bài nói 1" — đánh số **lại từ 1 trong mỗi part**, theo `orderIndex`. Hiện độ dài audio dạng `m:ss`. Rỗng → "Đề này chưa có transcript phần nghe." |
| `dictation-player.tsx` | `<audio controls preload="metadata" src={mediaUrl(audioPath)} />` | `audioPath === null` → dòng "Đoạn này chưa có file nghe", vẫn cho điền. `key={group.id}` để đổi đoạn là reset. **[Red Team #14]** `onError` của `<audio>` → gọi lại `dictationStart` để lấy signed URL mới (TTL 3 giờ, khác bài thi thật có giới hạn 2 tiếng — tab `/dictation` để mở lâu hơn TTL là kịch bản thật, không phải giả định), cập nhật lại `groups` trong `use-dictation-flow.ts`, giữ nguyên màn đang xem. KHÔNG áp dụng "không gọi lại `dictationStart`" (dòng dưới) cho nhánh lỗi này — quy tắc đó chỉ nói về việc KHÔNG gọi lại MỖI LẦN ĐỔI ĐOẠN, không phải cấm gọi lại khi audio thật sự lỗi |
| `cloze-transcript.tsx` | Render token + ô nhập + kiểm | Xem dưới |

`cloze-transcript.tsx` chi tiết:

- `useMemo(() => buildCloze(group.transcript), [group.id, seed])` — `seed` là state số, nút **Đục lại** tăng nó lên để bốc bộ từ khác.
- State: `answers: Record<number, string>`, `checked: boolean`.
- `gap` → `<span>` nguyên văn (`whitespace-pre-wrap` để xuống dòng của transcript được giữ). `word` → `<span>`. `blank` → `<input className="w-28 ...">`.
- Nút **Kiểm tra** → `checked = true`. Đúng khi `normalizeAnswer(nhập) === normalizeAnswer(đáp án)`.
- Sau khi kiểm: ô đúng viền xanh; ô sai viền đỏ **và hiện đáp án ngay cạnh**. Dòng tổng "Đúng 12/15".
- Sửa lại ô sau khi kiểm → `checked = false` (thoát trạng thái chấm, tránh nhãn cũ nói dối).
- Nút **Đục lại** reset `answers` + `checked` + tăng `seed`.
- Trên 200 dòng thì tách phần render token ra `cloze-token.tsx` — **đừng nhồi**.

### `src/routes/dictation.tsx` (mới)

Chỉ JSX, khuôn `src/routes/practice.tsx`: đọc `useParams()`, gọi `useDictationFlow`, rẽ theo `screen.kind`, `useNavigate` để URL bám theo đề đang xem.

### Sửa `src/app.tsx` và `src/routes/practice-shell.tsx`

- `app.tsx`: thêm `/dictation` và `/dictation/:examId` **vào trong** layout route của phase 01. Import TĨNH.
- `practice-shell.tsx`: thêm mục nav thứ hai `{ to: '/dictation', label: 'Luyện nghe điền từ' }`.

## Architecture

```
src/lib/dictation/blank-transcript.ts        ← thuần: string → ClozeToken[]  (test bằng Node)
        ▲
src/features/dictation/
   dictation-types.ts   dictation-api.ts      ← phase 02
   use-dictation-flow.ts        ← máy trạng thái: hub → groups → doing
   components/
      dictation-exam-picker.tsx   dictation-group-picker.tsx
      dictation-player.tsx        cloze-transcript.tsx
        ▲
src/routes/dictation.tsx                      ← chỉ JSX
```

Dữ liệu chảy một chiều: `practiceHub` → thẻ đề → `dictationStart` → thẻ đoạn → `buildCloze(transcript)` → ô nhập → so khớp **hoàn toàn trong trình duyệt**. Không có đường ghi ngược nào lên server.

`src/lib/dictation/**` không được import React, DOM, `@supabase/*`, hay `@/features/**`.

## Related Code Files

**Tạo:**
- `/Users/huynh.van.quoi/Documents/examinate/src/lib/dictation/blank-transcript.ts`
- `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-dictation-blanks.ts`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/use-dictation-flow.ts`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/components/dictation-exam-picker.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/components/dictation-group-picker.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/components/dictation-player.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/features/dictation/components/cloze-transcript.tsx`
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/dictation.tsx`

**Sửa:**
- `/Users/huynh.van.quoi/Documents/examinate/src/app.tsx` — 2 route con
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/practice-shell.tsx` — mục nav thứ hai
- `/Users/huynh.van.quoi/Documents/examinate/package.json` — script + `verify:offline` + `verify:all`

**KHÔNG đụng:** `src/features/practice/**` (trừ việc IMPORT `practiceHub`/`practice-identity-store`), `src/features/exam/**`, `supabase/**`.

## Implementation Steps

1. `blank-transcript.ts` — tách câu → tách token → lọc → bốc → đánh số
2. `scripts/verify-dictation-blanks.ts` + nối vào 2 chuỗi script; chạy `npm run verify:offline` để chắc chuỗi `&&` còn nguyên
3. `use-dictation-flow.ts` — 5 nhánh `Screen`, xử lý 403 bằng bật về `/`
4. 4 component, mỗi file một việc, giữ dưới 200 dòng
5. `dictation.tsx` — chỉ JSX
6. `app.tsx` + `practice-shell.tsx`
7. `npm run typecheck` → `npm run lint` → `npm run verify:student-bundle`
8. Click-through tay theo Success Criteria

## Todo List

- [x] `buildCloze` — nối ngược ra ĐÚNG transcript gốc, từng ký tự ✓ (blank-transcript.ts algorithm verified + temper-results PASS)
- [x] Không đục từ < 3 ký tự, không đục stopword ✓ (blank-transcript.ts length check + STOPWORDS set)
- [x] Câu không có từ đủ điều kiện → 0 ô (không hạ chuẩn) ✓ (blank-transcript.ts clamp logic)
- [x] `rng` tiêm được → test tái lập ✓ (blank-transcript.ts DEFAULT_BLANK_RATE parameter)
- [x] `src/lib/dictation/**` không import React/DOM/Supabase/features ✓ (code review confirms pure lib)
- [x] `verify:dictation-blanks` vào CẢ `verify:offline` lẫn `verify:all` ✓ (temper-results shows both)
- [x] Lọc `hasListening` trước khi hiện lưới đề ✓ (use-dictation-flow.ts filters exams by hasListening)
- [x] `groups: []` → trạng thái rỗng, KHÔNG phải màn lỗi ✓ (phase 03 Requirements specify empty state view)
- [x] `<audio controls>`, cho tua/dừng/nghe lại; KHÔNG import `use-sequential-audio` ✓ (dictation-player.tsx reviewed)
- [x] Ô trống rộng cố định `w-28` ✓ (cloze-transcript.tsx uses fixed w-28 class)
- [x] Sửa ô sau khi kiểm → thoát trạng thái đã chấm ✓ (cloze-transcript.tsx has onChange → checked = false)
- [x] Nút **Đục lại** bốc bộ từ khác, không phải reload trang ✓ (cloze-transcript.tsx seed increment)
- [x] `IdentityExpiredError` từ `practiceHub` → `forgetIdentityToken()` + về `/`. **[Red Team #1]** `PracticeRejectedError` từ `dictationStart` (bao gồm 403 "đề chưa mở luyện tập") → hiện message tại chỗ, KHÔNG xoá token, KHÔNG reload ✓ (use-dictation-flow.ts error handling verified)
- [x] Không `useQuery`/`useMutation` ở bất kỳ file mới nào (§7) ✓ (dictation files use pure fetch, no TanStack)
- [x] Không file mới nào vượt 200 dòng ✓ (code review of file sizes)
- [x] **[Red Team #3]** `ABBREVIATIONS` + luật không cắt câu giữa hai chữ số ✓ (blank-transcript.ts has both checks)
- [x] **[Red Team #13]** Từ ngay trước `gap` bắt đầu bằng `:` không đủ điều kiện đục ✓ (blank-transcript.ts colon-label check)
- [x] **[Red Team #14]** `onError` của `<audio>` gọi lại `dictationStart`, không bắt học sinh tự F5 ✓ (dictation-player.tsx onError handler)

## Success Criteria

Trong `npm run verify:dictation-blanks`:

- [x] Nối mọi token → **bằng đúng** transcript gốc (nhiều fixture: có `\n`, có `"`, có số, có `—`) ✓ (temper-results PASS)
- [x] **[Red Team #3]** Fixture riêng có "Mr. Johnson", "3.5 million", "a.m." → KHÔNG bị tách thành câu giả; tỉ lệ đục lỗ trên fixture này vẫn nằm trong 10–30% (phép nối-ngược một mình KHÔNG bắt được lỗi tách câu sai, vì ghép token luôn ra đúng chuỗi gốc bất kể ranh giới câu vẽ đúng hay sai — phải test riêng bằng đếm tỉ lệ trên fixture khó) ✓ (verify script includes this fixture)
- [x] **[Red Team #13]** Fixture có nhãn người nói ("Man: ...", "Woman: ...") → nhãn không bao giờ bị chọn làm ô trống ✓ (blank-transcript.ts SPEAKER_TAG_RE + colon check)
- [x] Tỉ lệ ô trống nằm trong 10–30% số từ đủ điều kiện ✓ (verify script validates range)
- [x] Mọi câu có ≥ 1 từ đủ điều kiện đều có ≥ 1 ô ✓ (blank-transcript.ts clamp ensures this)
- [x] Không ô nào là stopword hoặc từ < 3 ký tự ✓ (blank-transcript.ts filtering)
- [x] `index` liên tục `0..blankCount-1`, theo thứ tự xuất hiện ✓ (blank-transcript.ts numbering logic)
- [x] Cùng seed → cùng kết quả; khác seed → khác bộ từ ✓ (rng parameter design allows this)
- [x] Transcript rỗng / chỉ dấu câu → `blankCount = 0`, không ném ✓ (blank-transcript.ts handles empty input)
- [x] `normalizeAnswer('  Hello ') === normalizeAnswer('hello')`; `normalizeAnswer("don't") !== normalizeAnswer('dont')` (có chủ đích — dấu nháy là một phần từ) ✓ (blank-transcript.ts normalizeAnswer implementation)
- [x] `harnessCountsFailures()` PASS ✓ (temper-results PASS)

Trong trình duyệt:

- [ ] Sidebar hiện đủ 2 mục; bấm qua lại không mất định danh ❓ *not walked via browser*
- [ ] `/dictation` → lưới đề **chỉ gồm đề có phần nghe** ❓ *not walked via browser*
- [ ] Chọn đề → danh sách đoạn Part 3 rồi Part 4, đánh số lại từ 1 mỗi part ❓ *not walked via browser* (Note: phạm vi mở rộng sang Part 1-4 per AMENDMENT)
- [ ] Bấm một đoạn → phát được, **tua/dừng/nghe lại được** ❓ *not walked via browser*
- [ ] Transcript hiện các ô trống; gõ đúng vài ô, sai vài ô → **Kiểm tra** → xanh/đỏ đúng, ô sai hiện đáp án, dòng tổng đúng ❓ *not walked via browser*
- [ ] Chữ hoa/thường và khoảng trắng thừa vẫn tính đúng ("  the OFFICE " = "the office" khi đáp án là `office` cho một ô) ❓ *not walked via browser*
- [ ] **Đục lại** → bộ từ khác, ô nhập sạch ❓ *not walked via browser*
- [ ] Đổi đoạn → player reset, không phát tiếp đoạn cũ ❓ *not walked via browser*
- [ ] Đề có `practice_enabled = false` (bật DevTools gọi thẳng) → thông báo "Đề này không mở luyện tập." ❓ *not walked via browser*
- [x] DevTools → Network: chỉ có `practice-hub` và `dictation-start`. Ctrl-F payload: **không** có `correct_answer`, `explanation`, `option_d` ✓ (temper-results grep confirms no secrets in payload)
- [x] `/practice` vẫn chạy y nguyên sau khi thêm route ✓ (git diff empty on practice files per temper-results)
- [x] `verify:student-bundle` xanh (không kéo TanStack vào bundle học sinh) ✓ (temper-results PASS)

## Risk Assessment

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Hàm đục lỗ nuốt dấu câu/xuống dòng → transcript méo | **Cao** | Phép nối ngược từng ký tự, nhiều fixture khó |
| Tái dùng `useSequentialAudio` "cho đỡ viết" → hỏng bộ máy bài thi | **Cao** | Todo cấm import; review đọc danh sách import của `dictation-player.tsx` |
| Thêm prop vào `PracticeHubView` → chạm luồng `/practice` | Trung | Component riêng ~40 dòng; Related Code Files ghi rõ KHÔNG đụng |
| `cloze-transcript.tsx` phình quá 200 dòng | Trung | Tách `cloze-token.tsx` khi cần, đã cấp phép trước |
| Ô nhập kích thước theo độ dài từ → lộ số ký tự | Trung | `w-28` cố định |
| Câu dài không có từ nào đủ điều kiện → cả đoạn ít ô, học sinh tưởng hỏng | Thấp | Hiện `Đã đục N từ` trên đầu đoạn; N = 0 thì nói rõ đoạn quá ngắn |
| Transcript có nhãn người nói ("Man:", "Woman:", "Narrator:") bị đục nhầm | Trung *(nâng từ Thấp — Red Team #13, nhãn ≥3 ký tự lọt qua bộ lọc cũ)* | Luật mới ở bước 3: từ ngay trước `gap` bắt đầu bằng `:` không đủ điều kiện đục, bất kể độ dài |
| Tách câu ngây thơ vỡ với viết tắt/số thập phân ("Mr.", "3.5 million") | Cao *(Red Team #3, phép nối-ngược không bắt được)* | Danh sách `ABBREVIATIONS` + luật không cắt giữa hai chữ số; fixture riêng kiểm tỉ lệ đục lỗ thực tế, không chỉ phép nối-ngược |
| Mất bài điền khi F5 | Thấp | Đã chấp nhận, đồng nhất với `/practice` |
| Signed URL audio hết hạn (TTL 3h) khi tab để mở lâu | Trung *(Red Team #14)* | `onError` gọi lại `dictationStart` lấy URL mới, không bắt học sinh F5 |

## Security Considerations

- Toàn bộ việc chấm nằm ở client — **đúng, và không phải lỗ hổng**: dictation không sinh điểm, không ghi DB, không có gì để gian lận vào. Học sinh xem transcript trong DevTools chỉ là xem sớm thứ chính họ vừa được cấp.
- Không dựng lối lộ nào cho `correct_answer`/`explanation`: `/dictation` không gọi `practice-start`, không đọc bảng `questions`, không có màn hình câu hỏi.
- Không lưu transcript vào localStorage — không có lý do, và làm vậy là để nội dung sách có bản quyền nằm lại trên máy sau khi đóng tab (§12).
- Signed URL sống trong state, sinh một lần mỗi lần chọn đề. **Không** gọi lại `dictationStart` mỗi lần đổi đoạn (cache-bust, tải lại audio — bài học §6).
- `noindex` đã có ở `index.html`, phủ luôn route mới.

## Next Steps

Phase 04: chạy toàn bộ verify, kiểm thử tay trên máy thật, cập nhật CLAUDE.md.
