# Chẩn đoán: prod không tải được file nghe ở trang luyện tập / dictation

- Phiên: 2026-09-22 17:00 (Asia/Saigon) — TẠM DỪNG, hẹn tiếp tục 2026-09-23 05:00
- Trạng thái: **đang chẩn đoán, CHƯA có thiết kế, CHƯA sửa gì**
- Skill đang chạy: `tkm:brainstorm` (mới xong stage 1 "Read the Workshop")

## Triệu chứng GV báo

> đã có đề thi, đề thi mở cả luyện tập và thi rồi, nhưng khi vào trang luyện tập thì
> không load được file nghe ra, nhiều bài test bị mất file nghe, không luyện tập
> dictation được

## Đã kiểm chứng trên PROD (chỉ đọc, dùng `.env.remote` + `.env.db-remote`)

### 1. Dữ liệu SẠCH — không phải thiếu file

11 đề, mỗi đề **54 group Listening, 54 `audio_url`, 54 `audio_duration_seconds`**,
10/11 đề có đủ 54 `transcript` (chỉ `ETS 2024 T1` = 0 transcript, nhưng đề đó
`practice=false` nên không nằm trong phạm vi lỗi).

| Đề | published | practice | audio_url | transcript | file trong bucket | audio_url trỏ file KHÔNG tồn tại |
|---|---|---|---|---|---|---|
| ETS 2024 T1 | false | false | 54 | 0 | 65 | **0** |
| ETS 2020 T1 | true | true | 54 | 54 | 70 | **0** |
| ETS 2020 Test 2 | true | true | 54 | 54 | 70 | **0** |
| ETS 2020 Test 3 | true | true | 54 | 54 | 72 | **0** |
| ETS 2020 Test 4 | true | true | 54 | 54 | 71 | **0** |
| ETS 2020 Test 5 | true | true | 54 | 54 | 71 | **0** |
| ETS 2020 Test 6 | true | true | 54 | 54 | 71 | **0** |
| ETS 2020 Test 7 | true | true | 54 | 54 | 70 | **0** |
| ETS 2020 Test 8 | true | true | 54 | 54 | 70 | **0** |
| ETS 2020 Test 9 | true | true | 54 | 54 | 69 | **0** |
| ETS 2020 Test 10 | true | true | 54 | 54 | 71 | **0** |

→ Giả thuyết "import hỏng / upload thiếu file" **LOẠI**.

### 2. Đường ký URL CHẠY ĐÚNG

Thử với `ETS 2020 T1` (`9cdaf90b-77fd-4f10-9702-5fdcd233bb45`):
- `createSignedUrls` 70 path → **212ms, error=none, trả đủ 70 hàng, 0 hàng thiếu `signedUrl`**
- `GET` 3 file audio đầu → **200 `audio/mpeg`**, 401KB / 487KB / 411KB, 590–820ms

→ Giả thuyết "signMediaPaths bỏ sót", "TTL", "path sai" **LOẠI (ở phía server)**.

### 3. Con số khác đáng chú ý

- Bucket `exam-media`: **770 file, 497.6 MB**
- Bucket root **KHÔNG có thư mục `_intro/`** → `INTRO_VOLUME_PATH` / `INTRO_DIRECTIONS_PATH`
  (`_shared/signed-urls.ts`) không tồn tại trên prod. `signMediaPaths` bỏ qua im lặng
  nên đề vẫn thi được, nhưng **phần mở đầu bài nghe của đường THI THẬT đang mất**.
  Đây là phát hiện PHỤ, chưa rõ có liên quan triệu chứng chính không.

## Giả thuyết còn sống (xếp theo mức khả dĩ)

1. **Quota Supabase free tier — egress.** Storage 497.6 MB còn dưới hạn 1 GB, nhưng
   **egress** mới là thứ nhân theo lượt nghe. 11 đề × ~21 MB, học sinh luyện lặp đi
   lặp lại → rất dễ vượt 5 GB/tháng. Vượt egress thì Storage bị chặn/throttle **từ
   phía client**, trong khi truy vấn từ máy dev (như test ở trên) vẫn qua. Đây là giả
   thuyết MẠNH NHẤT vì nó giải thích được "server đo thì OK, học sinh thì hỏng".
   → Việc cần làm: mở Supabase Dashboard → Usage, xem Egress tháng này.
2. **Lỗi phía client / mạng học sinh** — CORS, service worker, chặn theo ISP, hoặc
   trình duyệt cụ thể. Cần Network tab của đúng máy học sinh.
3. **`refreshAudioUrls` vòng lặp vô hạn** (`use-dictation-flow.ts`): `<audio onError>`
   → `refreshAudioUrls` → `dictationStart` → URL mới → vẫn lỗi → `onError` lại. Nếu
   file thật sự không GET được thì đây là vòng lặp bắn liên tục vào Edge Function,
   làm triệu chứng nặng thêm (và có thể tự nó đốt quota). **Đây là lỗi thật, độc lập
   với nguyên nhân gốc** — cần chặn retry sau N lần dù nguyên nhân gốc là gì.

## Câu hỏi PHẢI hỏi GV trước khi thiết kế (chưa hỏi được, phiên bị dừng)

1. Triệu chứng CHÍNH XÁC là gì:
   (a) hiện chữ "Đoạn này chưa có file nghe", (b) có thanh phát nhưng bấm không kêu,
   (c) quay vòng mãi không xong, hay (d) báo lỗi đỏ?
2. Đường **THI THẬT** (`/t/:token`, phần Nghe) có nghe được không, hay cũng hỏng?
   → Phân biệt "lỗi riêng luyện tập" với "lỗi chung toàn bộ Storage".
3. Hỏng ở `/practice` (nghe liền mạch), `/dictation` (nghe điền từ), hay cả hai?
4. Console / Network tab trên máy học sinh trả **status code** bao nhiêu cho request
   `.mp3`? (403 / 404 / 429 / 0-CORS là bốn hướng sửa hoàn toàn khác nhau)
5. Supabase Dashboard → Usage: Egress tháng này bao nhiêu / hạn mức bao nhiêu?
6. Hỏng từ bao giờ? Có trùng mốc nào (thêm đề mới, đổi gói, đổi domain Vercel)?

## Bước tiếp theo khi quay lại

- Trả lời 6 câu trên → chốt nguyên nhân gốc → mới sang stage "Present the Paths" của
  `tkm:brainstorm`.
- KHÔNG sửa code trước khi biết status code thật từ máy học sinh.

---

# Phiên tiếp 2026-09-23 05:03 — SERVER ĐÃ ĐƯỢC CHỨNG MINH LÀ KHOẺ

## Đã đo thêm (chỉ đọc, trên prod thật)

### A. Bundle production trỏ đúng chỗ
- `https://examinate.vercel.app/assets/index-CFeAiI8D.js` chứa
  `https://qufximgmstophbdysilg.supabase.co` — **khớp `.env.remote`, KHÔNG có dấu `/` thừa**.
- → Giả thuyết "Vercel env var sai / thừa dấu gạch chéo → URL hai dấu `//`" **LOẠI**.

### B. Tái hiện ĐÚNG đường đi của học sinh (dùng anon key + Origin của prod)

Dùng token định danh CÓ SẴN trong `practice_identity_tokens` (không tạo mới):

| Lời gọi | Kết quả |
|---|---|
| `practice-hub` | **200** — 10 đề, cả 10 `hasListening=true` |
| `dictation-start` (ETS 2020 Test 10) | **200** — 54 group, **`audioPath === null`: 0** |
| `GET` audio (kèm `Origin` + `Range`) | **206 Partial Content**, `audio/mpeg`, `access-control-allow-origin: *` |
| `practice-start` (`scope=part`, `parts=[1]`) | **200** — 6 `audioSegments`, **0 path rỗng** |
| `GET` segment[0] | **200** `audio/mpeg` |

→ **Range request chạy (206). CORS mở (`*`). Egress KHÔNG bị chặn** (nếu vượt quota thì
chính request này đã hỏng).
→ Giả thuyết #1 **quota egress LOẠI**. Giả thuyết "CORS" **LOẠI**.

### C. Con số đáng chú ý
`practice_identity_tokens` chỉ có **1 hàng** — mới đúng MỘT người từng vào luyện tập.
Nghĩa là "nhiều bài test bị mất file nghe" nhiều khả năng là quan sát của chính GV trên
một thiết bị, không phải báo cáo từ nhiều học sinh.

## Kết luận: lỗi nằm ở TẦNG CLIENT. Hai khiếm khuyết cụ thể, đều có thật trong code.

### Lỗi 1 — `/practice`: nút "Bắt đầu" có thể KHOÁ VĨNH VIỄN (không có timeout)

`src/features/exam/audio/use-audio-preload.ts` đặt `ready=true` ở ĐÚNG hai sự kiện:
`canplaythrough` và `error`. **Không có timeout.** `listening-playback-view.tsx:63`:

```
<Button onClick={playback.start} disabled={!playback.preload.ready}>
```

Trình duyệt nào không bắn cả hai sự kiện đó → `ready` kẹt `false` **mãi mãi** → học
sinh thấy "đang tải…" và nút Bắt đầu mờ, không bấm được. Đây khớp CHÍNH XÁC câu
"không load được file nghe ra".

Ai không bắn? **iOS Safari là ca kinh điển**: `new Audio()` + `preload="auto"` ngoài
user gesture bị iOS từ chối nạp — không `canplaythrough`, cũng không `error`, chỉ im
lặng. Chế độ tiết kiệm dữ liệu / Low Power Mode trên Android cũng vậy.

Ghi chú: hook này DÙNG CHUNG với bài thi thật (`src/features/exam/audio/`), nên nếu
đúng là lỗi này thì phần Nghe của đường THI THẬT cũng hỏng y hệt trên cùng thiết bị.
**Đây là phép thử phân biệt rẻ nhất** — xem câu hỏi 2 bên dưới.

### Lỗi 2 — `/dictation`: vòng lặp `onError` → `refreshAudioUrls` không có phanh

`dictation-player.tsx` gắn `onError={onAudioError}` cho cả `<img>` lẫn `<audio>`;
`use-dictation-flow.ts` → `refreshAudioUrls` gọi lại `dictationStart` rồi thay URL mới.
URL mới vẫn lỗi (vì nguyên nhân không phải URL hết hạn) → `onError` lại → lặp vô hạn,
bắn liên tục vào Edge Function. Không có bộ đếm, không có cầu dao.

Lỗi này **không phải nguyên nhân gốc** (server khoẻ), nhưng nó biến một lỗi thoáng qua
thành treo vĩnh viễn, và tự nó đốt invocation. Cần sửa bất kể nguyên nhân gốc là gì.

## Câu hỏi CÒN LẠI cho GV (đã rút từ 6 xuống 3)

1. **Thiết bị + trình duyệt nào?** iPhone/iPad Safari, Android Chrome, hay máy tính?
   (Đây là câu quan trọng nhất — Lỗi 1 phụ thuộc hẳn vào thiết bị.)
2. **Phần Nghe của đường THI THẬT (`/t/:token`) trên CÙNG thiết bị đó có chạy không?**
   - Cũng hỏng → Lỗi 1 (`useAudioPreload`, dùng chung).
   - Chạy được → lỗi nằm riêng ở nhánh luyện tập, phải soi tiếp.
3. **Triệu chứng chính xác:** (a) nút "Bắt đầu" mờ + chữ "đang tải…" không dứt,
   (b) bấm được nhưng im lặng, (c) `/dictation` có thanh phát nhưng bấm không kêu,
   hay (d) chữ "Đoạn này chưa có file nghe"?
   - (d) đã bị dữ liệu loại trừ — nếu GV thấy (d) thì giả định của tôi sai ở đâu đó.

## Đã LOẠI TRỪ dứt điểm (đừng đào lại)
- Thiếu file trong bucket / `audio_url` trỏ sai — 0 ca, 11/11 đề.
- `createSignedUrls` / TTL / `signMediaPaths` bỏ sót — 0 ca.
- Quota egress Supabase — request thật trả 200/206.
- CORS — `access-control-allow-origin: *`.
- Range request — 206, tua được.
- Vercel env var / URL hai dấu gạch chéo — bundle prod sạch.

---

# NGUYÊN NHÂN GỐC — ĐÃ CHỐT (2026-09-23 09:00)

## GV trả lời
1. Chrome trên máy tính Windows
2. Chưa kiểm thử đường thi thật
3. **"Ngay ở màn hình chọn phần để luyện tập đã không show ra các part audio để chọn"**

Câu 3 lật hướng: **KHÔNG phải lỗi phát audio.** Lỗi ở dữ liệu dựng màn hình chọn part.
Hai giả thuyết client tôi nêu tối qua (`useAudioPreload` treo, vòng lặp `refreshAudioUrls`)
đều KHÔNG phải nguyên nhân — chúng vẫn là lỗi thật nhưng nằm sau màn hình này.

## Nguyên nhân: PostgREST cắt ở 1000 hàng, `practice-hub` không phân trang

`supabase/functions/practice-hub/index.ts:57`

```ts
admin.from('questions').select('exam_id, part').in('exam_id', examIds)
```

Không `.range()`, không `.limit()`. PostgREST trả **tối đa 1000 hàng**.
10 đề × 200 câu = **2000 hàng** → mất đúng một nửa, im lặng, không lỗi, không log.

`partsByExam` vì thế chỉ dựng được cho các đề nằm trong 1000 hàng đầu.

### Đo trên prod

| Đề | `parts` trả về | Thực tế |
|---|---|---|
| ETS 2020 Test 10 | `[]` | **hỏng hoàn toàn** |
| ETS 2020 Test 9 | `[]` | **hỏng hoàn toàn** |
| ETS 2020 Test 8 | `[]` | **hỏng hoàn toàn** |
| ETS 2020 Test 7 | `[]` | **hỏng hoàn toàn** |
| ETS 2020 Test 6 | `[3,4]` | **hỏng một nửa** (mất Part 1,2 + toàn bộ Đọc) |
| Test 5, 4, 3, 2, T1 | `[1..7]` | ✓ |

- `questions` query trả về **1000** hàng / **2000** hàng thật → chỉ **6/10** đề có mặt.
- `question_groups` (dựng `hasListening`) chỉ **540** hàng → **dưới trần**, nên
  `hasListening=true` đúng cho cả 10 đề. Đây là lý do triệu chứng gây hiểu nhầm:
  đề vẫn hiện ở danh sách, chỉ là mở ra thì trống.

### Vì sao khớp mọi triệu chứng
- "nhiều bài test bị mất file nghe" → đúng **5/10 đề** hỏng, không phải tất cả.
- "ngay màn hình chọn part đã không show" → `parts=[]` thì
  `practice-exam-detail.tsx:86` cho `listeningParts=[]`, khối "Nghe" không render.
- Không chỉ Nghe: **phần Đọc và nút "Thi thử full" cũng mất** trên các đề đó
  (`showFullTest = hasListening && readingParts.length > 0`). GV mới chỉ nhận ra phần Nghe.
- Server trả 200, dữ liệu sạch — nên mọi phép đo tầng dưới của tôi đều xanh.

### Bug này TO DẦN
Trần 1000 chia cho 200 câu/đề = **5 đề**. Đề thứ 6 trở đi bắt đầu mất. Thêm đề là thêm hỏng.

## Phạm vi: CHỈ một chỗ

Rà toàn bộ `.in(...)` và `from('questions')`:

| Nơi | Phạm vi | An toàn? |
|---|---|---|
| `practice-hub/index.ts:57` | **đa đề** — 2000 hàng | ❌ **LỖI** |
| `_shared/exam-payload.ts:120,187` | `.eq('exam_id')` — 200 hàng | ✓ |
| `_shared/result-payload.ts:83` | `.eq('exam_id')` — 200 hàng | ✓ |
| `_shared/attempt-answers.ts:47` | `.eq('exam_id')` — 200 hàng | ✓ |
| `practice-history/list-action.ts:69` | `.in('id', examIds)` — bảng `exams`, nhỏ | ✓ |
| `teacher/use-results.ts:67,88` | `.in('id', attemptIds)` — nhỏ | ✓ |

→ `practice-hub` là nơi DUY NHẤT một truy vấn cắt ngang nhiều đề trên bảng cấp-câu-hỏi.

## Hai lỗi client nêu tối qua — VẪN CÒN, nhưng KHÔNG phải nguyên nhân này
1. `use-audio-preload.ts` không có timeout → nút "Bắt đầu" khoá vĩnh viễn nếu trình
   duyệt không bắn `canplaythrough` lẫn `error`. Chưa gặp trên Chrome/Windows.
2. `use-dictation-flow.ts` `refreshAudioUrls` không có phanh → lặp vô hạn khi audio
   lỗi dai dẳng.
   Cả hai nằm NGOÀI phạm vi sửa lần này trừ khi GV muốn gộp.

## Đã xác nhận bằng ảnh chụp + GV (2026-09-23 09:05)
- GV gửi ảnh `/practice` → **ETS 2020 Test 9**, tab "Luyện tập": card TRỐNG HOÀN TOÀN,
  chỉ còn nút mờ "Chọn ít nhất một part". Test 9 đúng là 1 trong 4 đề đo được `parts=[]`.
  → Nguyên nhân gốc khớp 100%, không cần đo thêm.
- GV đính chính: **`/dictation` ĐỦ bài nghe, không lỗi.** Khớp phân tích: `hasListening`
  dựng từ `question_groups` (540 hàng, dưới trần 1000) nên đúng cả 10 đề; chỉ `parts`
  dựng từ `questions` (2000 hàng, quá trần) là hỏng. `/dictation` không đọc `parts`.

---

# TRẠNG THÁI TRIỂN KHAI (2026-09-23 09:50) — CÒN ĐÚNG MỘT BƯỚC

## Đã xong
- Commit `5546ed7` fix + `68ed501` docs (gitleaks sạch).
- **Migration ĐÃ áp lên prod**: `20260923090000` có trong
  `supabase_migrations.schema_migrations`; hàm `practice_hub_exam_parts(p_exam_ids uuid[])`
  tồn tại, `security definer`, EXECUTE chỉ `service_role` + `postgres`
  (KHÔNG `anon`, KHÔNG `authenticated` → allow-list `schema-invariants.sql` không phải sửa).
- Kiểm local: `test:practice` 99/99 · `test:schema` 31/31 · `verify:practice-fn` mọi
  assertion `practice-hub` cũ PASS · `verify:offline` xanh · lint + `deno check` 0 lỗi.
- Guard mới `verify:row-cap` đã thử cho ĐỎ bằng file mồi mang đúng hình dạng code cũ.

## CÒN LẠI — 1 lệnh
```
npx supabase functions deploy practice-hub --project-ref qufximgmstophbdysilg
```
Bị chặn vì `SUPABASE_ACCESS_TOKEN` trong `.env` trả **401**, và máy không có
`~/.supabase/access-token`. Lấy token mới ở https://supabase.com/dashboard/account/tokens
rồi cập nhật `.env`, hoặc `npx supabase login`.

**Trạng thái prod hiện tại AN TOÀN, không nửa vời:** hàm SQL mới đã có nhưng chưa ai gọi
→ hành vi không đổi. Đo lúc 09:45 xác nhận vẫn đúng 5/10 đề hỏng như trước khi sửa
(Test 7/8/9/10 `parts=[]`, Test 6 `parts=[3,4]`). Không hỏng thêm.

## Xác minh SAU KHI deploy
Gọi `practice-hub` bằng token định danh có sẵn → cả 10 đề phải trả `parts=[1,2,3,4,5,6,7]`
và `hasListening=true`. Rồi mở `/practice` → chọn một đề trong nhóm Test 7–10 → khối "Nghe"
và "Đọc" phải hiện đủ (ảnh chụp lỗi gốc là Test 9).

## VIỆC BẢO MẬT — độc lập, không chặn deploy
Trong phiên này mật khẩu DB prod bị lọt vào argv của `supabase db push` và bị `pgrep -fl`
in ra, nên nó nằm trong transcript phiên. Không lọt vào git. **Nên đổi mật khẩu**
(Dashboard → Settings → Database → Reset database password), xong cập nhật
`SUPABASE_DB_URL` trong `.env.db-remote`.

Bài học cho lần sau: không truyền connection string có mật khẩu qua `--db-url`; mọi tiến
trình trên máy đọc được argv. Dùng driver trong Node đọc mật khẩu từ file vào biến
(cách `.mig-check.mts` đã làm) hoặc `supabase login` + `--linked`.

## Hai lỗi client CHƯA sửa (có thật, không phải nguyên nhân sự cố này)
1. `src/features/exam/audio/use-audio-preload.ts` — không timeout; nếu trình duyệt không
   bắn cả `canplaythrough` lẫn `error` thì `ready` kẹt `false`, nút "Bắt đầu" khoá vĩnh
   viễn. Dùng CHUNG với đường thi thật.
2. `src/features/dictation/use-dictation-flow.ts` — `refreshAudioUrls` không có bộ đếm;
   `<audio onError>` lỗi dai dẳng → lặp vô hạn vào Edge Function.
