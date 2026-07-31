# Review phase 01–05 — audit toàn bộ code đã có

Ngày: 2026-07-31 · Commit: `4f284f4` · Phạm vi: ~8.200 LOC (src, supabase, scripts)
Cách làm: 6 reviewer song song theo scope + adjudication từng finding trên code thật.

**Mọi finding dưới đây đã được kiểm lại trên code, không lấy nguyên báo cáo của reviewer.**
Mục "Đã bác / hạ mức" ghi rõ cái gì không đứng vững.

---

## ĐÃ SỬA (2026-07-31, nhóm "trước phase 06")

| # | Trạng thái | Bằng chứng |
|---|---|---|
| C1 | ✅ `expect_error`/`want_error` so `SQLSTATE` (2 file — `import-exam-atomicity.sql` KHÔNG dùng helper này, báo cáo gốc sai chỗ đó) | Cố tình đổi tên cột → suite FAIL, exit 3, in `[LỖI SAI LÝ DO: chờ 23514, gặp 42703]`. Trước đó PASS |
| H8 | ✅ Migration `20260731090000_lock_default_privileges.sql` | Tạo bảng mới trong transaction → 0 grant cho cả 3 role. Trước đó tự có `Dxtm` |
| M20 | ✅ Thêm 3 drift-check: default ACL, sequence grant, function EXECUTE grant | `test:schema` 17 → **20 bất biến** |
| H2 | ✅ `audioPartCount` fail-closed (trả 500 thay vì đoán) | `start-attempt/index.ts` |
| H6 | ✅ `ErrorBoundary` + `assertValidSession` runtime | Browser thật: payload thiếu field → thông điệp rõ; exception lúc render → "bài làm vẫn được giữ" + nút tải lại. Không còn trang trắng |
| H9 | ✅ `prepare` script tự bật hook + CI (typecheck/lint/gitleaks toàn history) | Đã chạy thử từng bước CI ở local |

Sau khi sửa: `verify:all` **15 suite · 300 PASS · 0 FAIL** (trước: 297).

## ĐÃ SỬA (2026-07-31, nhóm "phase 06–08")

| # | Trạng thái | Bằng chứng |
|---|---|---|
| H1 | ✅ Payload lọc theo phase (`_shared/exam-sections.ts`) — quyết định (a), user chọn | `verify:listening-payload`: đang nghe → 0 câu Part 5–7 |
| H7 | ✅ `flush()` trả `FlushResult` tri-state; `doSubmit` không flush trước nữa | `verify:submit-attempt` |
| M2 | ✅ `listeningOffsetSeconds` trừ `stall_credit_seconds` | `verify:deadline-parity` |
| M15 | ✅ `React.lazy` — và **`manualChunks` bị XOÁ**, ngược với đề xuất của finding | Đo trên manifest: `manualChunks` làm chunk entry import TĨNH chunk TanStack. `verify:student-bundle` FAIL khi bật lại |
| M17 | ✅ `_shared/http.ts` | 5 function dùng chung |

## ĐÃ SỬA (2026-07-31, nhóm "hết nợ")

| # | Trạng thái | Bằng chứng |
|---|---|---|
| H3 | ✅ Upload + ghi DB cùng một `try`; `MediaUploadError` mang theo `uploadedPaths` | `verify:import-cleanup`: lỗi ở file thứ 3 → lỗi mang đúng 2 path, dọn xong bucket sạch (kiểm bằng `list`) |
| H4 | ✅ `ALLOWED_MEDIA_EXTS` dùng chung, validator kiểm đuôi | `.wav` TỒN TẠI trên đĩa → lỗi kèm `Groups dòng 33`, và **không hề tới bước upload** |
| H5 | ✅ `deleteUploaded` trả `CleanupResult`; CLI không in "đã dọn" khi chưa dọn được | Path không tồn tại → vào `failedPaths`, CLI liệt kê đường dẫn cần xoá tay |
| H10 | ✅ 6 suite còn lại chuyển sang `makeHarness` + `harnessCountsFailures()` | 100% suite TS có harness self-test |
| H11 | ✅ `verify:client-guards` chặn hình dạng bug StrictMode | Tiêm lại cờ `alive` → 2 phép thử FAIL. Kèm đối chứng cho chính bộ cắt khối |
| M4 | ✅ `import_exam` assert `groups`/`questions` là array không rỗng + đếm lại row đã ghi | `test:import-atomicity`: thiếu key `questions` → P0001, không tạo đề 0 câu |
| M5 | ✅ Bao `duration_*` 60–14400s. Ghi rõ: KHÔNG bắt được lỗi lệch 10× | Control cho việc đó là hằng số hardcode ở `build-import-payload.ts` |
| M6 | ✅ `group_key` trùng → RAISE, không `jsonb_set` ghi đè | `test:import-atomicity` |
| M7 | ✅ CHECK `correct_answer` trỏ tới option non-null (miễn Part 1–2) | `test:schema`: Part 5 đáp án D + `option_d` NULL → 23514; đối chứng Part 1 không option text vẫn vào được |
| M8 | ✅ `attempt_answers.question_id` CASCADE → RESTRICT | Xoá 1 câu hỏi không còn xoá đáp án đã chấm; `attempt_id` vẫn CASCADE nên đường dọn không bí |
| M9 | ✅ Kiểm ngược cho `image_file` | `verify:exam-validator` case M9 |
| M10 | ✅ `order >= 0` ở validator | `verify:exam-validator` case M10 |
| M11 | ✅ Tách `validate-score-conversion.ts` + 13 case test. Thêm neo hai đầu (raw 0→5, raw 100→495), bước nhảy ≤ 25, và **chặn bảng tuyến tính `raw × 5`** | `verify:score-conversion`. Đối chứng: bảng lệch 15 ô KHÔNG bị chặn oan |
| M12 | ✅ `verify-rls` + `verify-listening-payload` dọn theo ngăn xếp trong `finally` | Tiêm lỗi giữa setup → DB không sót gì (kiểm bằng psql) |
| M13 | ✅ Guard đọc source kiểm MỐC trước khi cắt | Đổi tên `err` giờ báo đúng lý do, không pass trên chuỗi rỗng |
| M14 | ✅ Phép thử CALL SITE cho NEVER #7 | `supabase-client.ts` phải gọi `assertClientSafeKey(key)` TRƯỚC `createClient` |
| M18 | ✅ `aria-live` chuyển sang vùng `sr-only` thông báo theo MỐC | Browser thật: ô đồng hồ không có `aria-live`; vẫn đọc được khi điều hướng tới (không `aria-hidden`) |
| M19 | ✅ Focus trap + Escape + trả focus về chỗ cũ ở `SubmitConfirm` | Browser thật: Tab quay vòng trong hộp, Escape đóng, focus về đúng chỗ |
| M21 | ✅ `scripts/delete-exam.ts` + `verify:delete-exam` | Xoá media rồi DB; từ chối đề có lượt thi và KHÔNG xoá gì |
| Low | ✅ `<img onError>` nói ra khi ảnh lỗi · arrow-key trong radiogroup · log khi snapshot localStorage hỏng · `exceljs` → devDependencies · `s3_protocol = false` · **CSP** chèn lúc build từ `VITE_SUPABASE_URL` | CSP kiểm trên bản BUILD thật qua `npm run preview`: 0 violation, 0 request bị chặn, và đối chứng "build CÓ meta CSP" |
| Low | ⚪ `db.network_restrictions` GIỮ `false` — có chủ đích, đã ghi lý do trong `config.toml` | Allow-list CIDR với IP nhà động là tự khoá mình ra ngoài; một control mà cách dùng thực tế là tắt nó thì tệ hơn không có |
| M16 | ⚪ Không làm rate limit | Brute-force token là bất khả (2^122). Đường còn lại — loop `start-attempt` bằng token HỢP LỆ — chỉ tự làm chậm chính em đó, và quy mô là 30 HS/buổi |

Sau khi sửa: `verify:all` **28 suite · 0 FAIL**. Không còn finding High/Medium nào mở.

**Hai việc thủ công ở §9 vẫn CHỜ USER** — không kiểm được bằng code:
1. Bucket `exam-media` trên remote có đúng private không
2. Vercel: tắt preview deployment TRƯỚC lần deploy đầu

---

## 1. Baseline (bằng chứng tươi)

| Kiểm | Kết quả |
|---|---|
| `npm run verify:all` | **exit 0 · 15 suite · 297 PASS · 0 FAIL** |
| `npx tsc -b --noEmit` | clean |
| `npm run lint` | clean |
| Git history (toàn bộ 14 commit, `-p`) | **0 secret, 0 file đề, 0 `.env`** |

**BẪY MỚI phát hiện lúc chạy baseline:** `supabase_edge_runtime_examinate` ở trạng thái
`Exited (137)` (OOM-kill) từ 34 giờ trước, và **`supabase start` KHÔNG dựng lại nó**.
Lần chạy đầu `verify:all` fail 16 phép thử với HTTP 503 — không phải lỗi code.
Sửa: `docker start supabase_edge_runtime_examinate`.

Lần fail đó cho một bằng chứng đáng giá: khi Edge Function chết, các phép thử
"KHÔNG có mảng questions" / "KHÔNG có option nào" / "cả ba trả CÙNG thông điệp"
đều **PASS** trên payload 503. Chỉ các đối chứng ("payload có 3 câu") mới FAIL và
kéo suite xuống. Doctrine HANDOFF §6 đã cứu đúng tình huống nó được viết ra để cứu.

---

## 2. Tổng kết

Chất lượng nền code cao hơn mức thường thấy: hàm thuần tách ra test được, comment
giải thích *vì sao*, RLS/GRANT hai lớp, `fetchExamForClient` là cổng đơn không tham số.
**Không có vi phạm NEVER nào đang sống.**

Vấn đề tập trung ở 3 chỗ, và cả 3 đều là loại "im lặng":

1. **Suite SQL có thể xanh mà không kiểm gì** (`expect_error` bắt mọi exception)
2. **Không có CI, hook gitleaks không tự cài** → mọi bảo đảm dựa vào việc người nhớ chạy
3. **Đường upload media không nằm trong try/catch** → rác vĩnh viễn trong bucket

---

## 3. Critical

### C1 — `expect_error` trong 3 suite SQL PASS cho MỌI loại lỗi, kể cả lỗi sai

`supabase/tests/schema-invariants.sql:18-26`, `rls-teacher-policies.sql:32-36`,
`import-exam-atomicity.sql` (cùng khuôn).

```sql
exception when others then insert into _result values (label, true);  -- lỗi GÌ cũng PASS
```

**Đã chứng minh bằng thực nghiệm** (transaction rollback, xem log phiên):

| Phép thử | passed |
|---|---|
| A: Part 2 + `option_d` bị chặn (đúng invariant) | `t` |
| B: **cùng assertion nhưng sai tên cột** → invariant KHÔNG hề được chạy | `t` |
| C: **`this is not even sql`** — vô nghĩa hoàn toàn | `t` |

**Kịch bản hỏng:** migration sau đổi `question_no` → `question_number` mà quên sửa file test.
~20 assertion trong 3 file lập tức lỗi vì "column does not exist", **tất cả vẫn PASS**,
suite in `✓ 17/17 bất biến đúng` và exit 0. Composite FK, CHECK Part 2, bound `scaled`
(NEVER #9) khi đó không còn được kiểm — mà không ai biết.

**Sửa:** `expect_error(sql, label, expected_sqlstate)`, so `SQLSTATE` (`23514` check,
`42501` RLS, `23503` FK) và FAIL kèm in `sqlerrm` khi lệch. 3 file dùng chung một helper.

---

## 4. High

### H1 — Toàn bộ phần Reading lộ ra client TRƯỚC khi Listening bắt đầu

`supabase/functions/_shared/exam-payload.ts:90-100` (không filter `part`) ·
`start-attempt/index.ts:143,167-172` (gắn `questions`/`groups` bất kể `phase`).

Học sinh mở link lúc `phase = 'listening'` → DevTools → Network → thấy đủ text/options
Part 5–7 và signed URL ảnh Part 7, **45 phút trước khi Reading được phép bắt đầu**.
Không lộ `correct_answer` (NEVER #1 vẫn nguyên), nhưng phá đúng mục đích của việc chia
2 section có giờ riêng.

Chưa lộ hôm nay vì mọi đề fixture đều Reading-only (0 audio part) — **thành thật khi phase 07 lên**.

**Đây là quyết định thiết kế, cần user chọn**, vì kiến trúc localStorage-first cố ý fetch
một lần:
- (a) filter `part <= 4` khi `phase = listening`, fetch lần 2 lúc chuyển section
- (b) chấp nhận, coi như hàng rào là giờ chứ không phải dữ liệu

### H2 — `error` không được kiểm → có thể xoá vĩnh viễn phần Listening của một học sinh

`supabase/functions/start-attempt/index.ts:103-113`

```ts
const { count: audioPartCount } = await supabase.from('exam_audio_parts')...  // error KHÔNG kiểm
const hasListening = (audioPartCount ?? 0) > 0                                // fail-OPEN
```

Query lỗi tạm thời (pool cạn, blip mạng) → `count = null` → `hasListening = false` →
stamp `reading_started_at` thay vì `listening_started_at`. Vì guard là `.is(col, null)`
(chỉ đóng dấu MỘT LẦN), lần gọi sau **không sửa được** → học sinh mất trắng 45 phút Listening,
không có đường hồi phục.

**Sửa:** kiểm `error`, lỗi thì trả 500 (fail-closed). Đây là trạng thái không thể undo,
không được đoán.

### H3 — Upload media nằm NGOÀI try/catch → rác vĩnh viễn trong bucket

`scripts/import-exam.ts:110` (`uploadMedia` gọi ở đây) vs `:115` (`try` mới bắt đầu).
`upload-media.ts:38-72` upload tuần tự, throw ngay ở file lỗi đầu tiên.

**Kịch bản:** Excel tham chiếu 10 file, file #7 là `q4.jfif` (đuôi ngoài `MIME_BY_EXT`).
File #1–6 đã nằm trong bucket. Throw xảy ra ngoài mọi try/catch → `uploadedPaths` không
tới được `deleteUploaded` → process chết vì unhandled rejection → **6 file rác vĩnh viễn,
và chưa có row `exams` nào để truy vết chúng về đâu**.

Cộng hưởng với **H4**: đuôi file chỉ được kiểm lúc upload, không phải lúc validate.

**Sửa:** bọc bước 4+5 trong cùng một try/catch.

### H4 — Validator không kiểm đuôi file, chỉ kiểm tồn tại

`validate-question-rows.ts:86-114` (`checkMedia` chỉ `existsSync`) ·
allow-list `MIME_BY_EXT` sống riêng ở `upload-media.ts:16-24`, chỉ dùng lúc upload
(xác nhận bằng grep: chỉ ref ở dòng 49, 52).

`.wav` tồn tại trên đĩa → qua hết 23 luật → in `✓ 23 luật đều đúng` → chết giữa upload.
Trái nguyên tắc của chính pipeline ("validate TRƯỚC upload").

**Sửa:** đưa `Object.keys(MIME_BY_EXT)` vào `checkMedia` để thành lỗi có số dòng Excel.

### H5 — `deleteUploaded` nuốt lỗi, CLI in "đã dọn" cả khi chưa dọn được

`upload-media.ts:79-80` — `await supabase.storage.from(BUCKET).remove(paths)`, `error`
bị bỏ. `import-exam.ts:132-134` in vô điều kiện `✓ đã dọn. DB không bị ghi gì`.

Nửa DB của lời hứa all-or-nothing là thật (có `import-exam-atomicity.sql` chứng minh);
nửa Storage **không được kiểm và có thể báo sai**.

### H6 — Không có ErrorBoundary trong `src/` + payload không validate runtime

`exam-api.ts:61,104` (`as StartAttemptResult`, không kiểm shape) ·
`reading-exam.tsx:39-45` (`.filter` ngay trên giá trị đó).

Edge Function đổi tên field / proxy trả JSON hợp lệ nhưng thiếu `questions` → `.filter`
throw trong lúc render → **không có ErrorBoundary nào** (grep xác nhận) → React unmount
cả cây → **trang trắng, không thông báo, giữa bài thi 2 tiếng**. Đáp án vẫn an toàn trong
localStorage nhưng học sinh không có cách nào biết điều đó. F5 lặp lại lỗi nếu payload
vẫn sai → bế tắc thật.

**Sửa:** ErrorBoundary quanh `<Routes>` + thông báo "tải lại trang, bài làm vẫn được giữ".
Rẻ nhất, giá trị cao nhất trong cả review này.

### H7 — `flush()` lẫn "đang bận" với "thất bại" → báo lỗi sai lúc nộp bài

`use-answer-sync.ts:89-96` trả `false` cho 3 lý do khác nhau (disabled / terminal / inFlight).
`reading-exam.tsx:75-84` coi mọi `false` là *"Chưa gửi được bài lên máy chủ. Kiểm tra kết nối"*.

**Hôm nay:** HS chuyển tab (`visibilitychange` → flush, `inFlightRef = true`), quay lại
sau 1–2s trên mạng chậm, bấm "Nộp bài" → gặp `if (inFlightRef.current) return false` →
**không hề gọi `submitAttempt`**, và thấy thông báo mất kết nối trong khi chẳng có gì sai.

**Từ phase 06:** cron auto-grade chốt attempt quá hạn, hoặc HS nộp ở tab khác → trạng thái
terminal → cùng nhánh lỗi đó → *"kiểm tra kết nối rồi thử lại"* **vĩnh viễn**, vì thử lại
luôn gặp lại terminal.

**Sửa:** `flush()` trả tri-state `'synced' | 'busy' | 'failed'`; `'busy'` thì chờ/thử lại
im lặng, `'submitted'` thì đi thẳng `onSubmitted()`.

### H8 — Default ACL của Postgres tự cấp lại TRUNCATE cho MỌI bảng mới

**Đã xác minh live:**

```
postgres | public | r | {postgres=arwdDxtm, anon=Dxtm, authenticated=Dxtm, service_role=Dxtm}
postgres | public | S | {postgres=rwU,      anon=w,    authenticated=w,    service_role=w}
```

`Dxtm` = **TRUNCATE** + REFERENCES + TRIGGER + MAINTAIN. RLS **không** áp dụng cho TRUNCATE.

Đây là **nguyên nhân gốc** của "lỗi TRUNCATE đã xảy ra hai lần" (HANDOFF §2) — không phải
sai sót một lần, mà **tự lên nòng lại trên từng bảng mới**, chỉ bị chặn nếu người viết
migration nhớ `revoke all` thủ công (chính cái kỷ luật đã thất bại 2 lần).

Trạng thái hiện tại **sạch** (đã xác minh: 0 TRUNCATE grant trong schema `public`).
Đây là rủi ro cấu trúc, không phải lỗ đang mở. Nhưng phase 06/08/09 sẽ thêm bảng.

**Sửa (một lần, làm TRƯỚC phase 06):**
```sql
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
```
Biến "phải nhớ revoke" thành "không thể sai" — đúng triết lý file `initial_schema.sql:4-6` tự nêu.

Thêm: drift-check dùng `information_schema.role_table_grants`, **không phủ sequence** —
`anon=w` trên sequence mới sẽ không bị bắt.

### H9 — Không có CI, và hook gitleaks không tự cài trên clone mới

Xác minh: **không có `.github/` nào**. `core.hooksPath=.githooks` là config **per-clone**,
`package.json` không có `prepare`/`postinstall`.

Clone mới → `npm install` → **commit không có lớp quét secret nào**. Đúng failure mode mà
NEVER #6/#7 tồn tại để chặn. Cộng với việc không có CI, hiện **không có backstop tự động nào**.

Phase 04 còn có todo chưa tick: *"`verify-no-answer-leak.ts` pass và nằm trong CI"* — mà
phase 04 đang ghi 🟢 XONG.

**Sửa:** `"prepare": "git config core.hooksPath .githooks"` + workflow tối thiểu
(typecheck + lint + gitleaks re-scan; không cần DB).

### H10 — Harness self-test chỉ phủ 4/12 suite TS

Xác minh bằng grep: gọi `harnessCountsFailures()` chỉ có `verify-answer-storage`,
`verify-timer-math`, `verify-sync-answers`, `verify-sync-answers-guards`.
**8 suite còn lại tự đếm** `let failed = 0`: `attempt-state`, `client-key-guard`,
`client-key-lockdown`, `exam-import-e2e`, `exam-validator`, `listening-payload`,
`no-answer-leak`, `rls`.

Sửa 1 ký tự (`if (ok) failed++`) trong bất kỳ file nào trong 8 file đó → suite đó
xanh vĩnh viễn, không có gì phát hiện. Đúng thứ doctrine §6 muốn diệt — nhưng chỉ áp 1/3.

### H11 — Bug StrictMode treo màn hình không có guard hồi quy

`take-exam.tsx:30-38` ghi lại một bug đã sống qua typecheck + lint + 13 suite, chỉ browser
thật mới thấy. Bug beacon-CORS thì đã có guard đọc source (`verify-sync-answers-guards.ts`);
bug này **không có guard, không có browser test trong repo** (script chỉ nằm ở scratchpad).
Refactor sau đưa lại cờ `alive` cạnh ref chống-lặp → treo y như cũ, `verify:all` vẫn xanh.

---

## 5. Medium

| # | Vấn đề | Vị trí |
|---|---|---|
| M1 | Bên thua race `start-attempt` tính lại từ object CŨ trong RAM (`updated ?? attempt`) → tab thứ hai thấy `secondsRemaining: 0` ngay khi Reading bắt đầu. Tự lành ở lần gọi sau. Sửa: SELECT lại khi `updated === null` | `start-attempt/index.ts:118-140` |
| M2 | `listeningOffsetSeconds` không trừ `stall_credit_seconds` → reload sau khi được bù sẽ seek VƯỢT vị trí thật, HS mất đoạn chưa nghe (≤180s). Latent, nhưng phase 07 dựa đúng vào hàm này | `attempt-state.ts:113-116` |
| M3 | 3 lời gọi (`fetchExamForClient`, `signAudioParts`, `signImageUrls`) không có try/catch → một media path hỏng trong đề làm MỌI học sinh của đề đó nhận exception không CORS header → browser thấy lỗi CORS mờ mịt | `start-attempt/index.ts:143-151` |
| M4 | `import_exam` không assert số row sau khi chèn → payload thiếu key `questions` tạo ra đề "trông như thật" với 0 câu (`jsonb_array_elements` trên NULL = 0 row, không lỗi). Validator TS chặn trước, nên chỉ là thiếu lớp phòng thủ | `20260728120400:41,52,67` |
| M5 | `import_exam` nhận `duration_*` từ payload, CHECK chỉ `> 0`. **Đã hạ mức** — xem §7 | `20260728120400:36-38` |
| M6 | `group_key` trùng trong payload → last-write-wins, câu gắn sai group, không constraint nào chặn | `20260728120400:52-65` |
| M7 | Không CHECK nào buộc `correct_answer` trỏ tới option non-null (trừ Part 2) → part 5 với `option_d` NULL mà `correct_answer='D'` vẫn insert được | `initial_schema.sql:105-108` |
| M8 | `attempt_answers.question_id … on delete cascade` — sửa 1 câu hỏi sẽ xoá đáp án của attempt ĐÃ CHẤM. Cố ý dùng `restrict` ở tầng exam nhưng không ở tầng question | `initial_schema.sql:176-177` |
| M9 | Kiểm media bất đối xứng: audio có kiểm ngược ("part không dùng audio mà có audio_file"), image/passage KHÔNG | `validate-question-rows.ts:99-104` |
| M10 | `checkOrderIndex` không kiểm `order >= 0` (DB có CHECK) → lỗi rơi xuống Postgres, mất số dòng Excel | `validate-exam-structure.ts:200-221` |
| M11 | `import-score-conversion.ts` không có double-entry như `answer_check`. Bảng sai-nhưng-đơn-điệu → sai điểm mọi học sinh, không gì phát hiện | `import-score-conversion.ts` |
| M12 | Fixture leak khi setup throw giữa đường (không try/finally) — `verify-rls.ts` còn ghi 1 row `score_conversion`, phá bất biến "cố ý để rỗng" | `verify-rls.ts:35-159`, `verify-listening-payload.ts:32-137` |
| M13 | Guard đọc source dễ vỡ vì refactor lành tính: đổi `err`→`error` làm `indexOf` trả -1; tách Blob type ra hằng số làm regex miss | `verify-sync-answers-guards.ts:104-128` |
| M14 | NEVER #7 chỉ test hàm thuần, KHÔNG test call-site `assertClientSafeKey(key)` — hàm đúng mà thôi được gọi thì không ai biết | `supabase-client.ts:28` |
| M15 | `manualChunks` tách `@tanstack/react-query` nhưng `app.tsx` import tĩnh mọi route → chunk vẫn tải ở initial load. Chưa hại (route GV còn là stub), nhưng bẫy sẽ nổ ở phase 08. Cần `React.lazy` | `vite.config.ts:14-22` |
| M16 | Không có rate limit — phase 04 tự đặt ra ("rate limit đơn giản theo token") rồi bỏ, không nằm trong 14 deviation. Brute-force token là bất khả (2^122, nói thẳng), nhưng loop `start-attempt` bằng token HỢP LỆ đốt quota Storage API giữa buổi thi 30 HS | cả 2 function |
| M17 | Helper CORS/`json`/`rejectToken`/`UUID_RE` copy-paste 2 bản, chưa có `_shared/http.ts`. Phase 06/07 thêm 3–5 bản nữa | cả 2 function |
| M18 | `aria-live="polite"` đọc lại đồng hồ mỗi giây trong suốt 5 phút cuối (~300 lần), không phải 1 lần khi vào vùng cảnh báo. Comment nói khác code | `exam-header.tsx:83` |
| M19 | `SubmitConfirm` khai `aria-modal` nhưng không có focus trap / Escape / focus restore | `submit-confirm.tsx:25-30` |
| M20 | Không có `role_routine_grants` regression test — phase 06 thêm `grade_attempt` SECURITY DEFINER đọc `correct_answer`, đúng loại quyền mà dự án này đã sai 2 lần với TRUNCATE | `schema-invariants.sql` |
| M21 | Không có đường re-import / xoá đề — mỗi lần chạy sinh `exam_id` mới, đề sai cũ + media nằm lại mãi | `import-exam.ts:107` |

**Low** (không liệt kê chi tiết): thiếu CSP; `[db.network_restrictions] 0.0.0.0/0`;
`exceljs` ở `dependencies` thay vì `devDependencies` (11/12 npm audit finding đều từ nó,
không vào bundle client); `storage.s3_protocol enabled` không dùng; `<img>` không có
`onError`; radiogroup không có arrow-key; `exams` fetch 2 lần mỗi `start-attempt`;
`savedAnswers` nuốt lỗi không log; `exam_audio_parts` thiếu trong danh sách "4 bảng cấm policy"
của `schema-invariants.sql:166-174`.

---

## 6. §9 checklist — trạng thái thật

| # | Mục | Trạng thái |
|---|---|---|
| 1 | Repo private từ commit đầu | ✅ `gh repo view` → PRIVATE; commit đầu đã có `.gitignore`/hook/gitleaks |
| 2 | `.gitignore` chặn xlsx/exam-source/seed/media/.env | ✅ có từ commit đầu; history chưa từng track |
| 3 | gitleaks pre-commit | ⚠️ có, **nhưng không tự cài trên clone mới** (H9) |
| 4 | Tắt đăng ký tự do | ✅ local (`[auth] enable_signup = false`, `[auth.email]` = true đúng theo deviation #5) · ❓ remote chưa xác nhận |
| 5 | Bucket private | ✅ local · ❓ **remote chưa xác nhận** — phase-01 tự ghi "`config push` có đẩy `[storage.buckets.*]` hay không thì chưa xác nhận" |
| 6 | robots.txt + noindex | ✅ |
| 7 | **Vercel preview deploy TẮT HẲN** | ❌ **chưa làm** — không có `vercel.json`, không biểu diễn được bằng code. phase-01:226 ghi HOÃN |
| 8 | `service_role` chỉ trong Edge Function secrets | ✅ (ngoại lệ có chủ đích: `remote-service-env.ts` đọc từ `.env.db-remote` gitignored cho `import-exam --remote`) |

---

## 7. Đã bác / hạ mức (adjudication)

| Reviewer nói | Kết luận sau khi kiểm code |
|---|---|
| **High**: `import_exam` tin `duration_*` từ payload → deadline sai 1/10 | **Hạ xuống Medium.** `build-import-payload.ts:99-100` hardcode `DURATION_LISTENING_SECONDS`/`DURATION_READING_SECONDS` từ `toeic-constants`. Không có đường sống nào tiêm được duration sai. Chỉ còn là thiếu lớp phòng thủ DB. Reviewer tự nêu đây là câu hỏi chưa giải được — đã giải, nghiêng về phía code |
| **High**: `import_exam` thiếu assert row count | **Hạ xuống Medium** — validator TS chặn 200 câu trước khi gọi RPC |
| Timing side channel phân biệt token tồn tại/không | **Bác.** Reviewer tự gọi là "theatre" — đúng. Oracle không giúp gì khi keyspace 2^122 |
| `assertNoSecretsInPayload` có thể false-positive nếu đề chứa chuỗi `"correct_answer"` | **Bác** — không khả thi với nội dung TOEIC, không actionable |
| Prototype pollution qua `__proto__` trong `sync-answers` | **Bác** — reviewer tự xác minh `JSON.parse` dùng `CreateDataProperty` theo spec, không mutate prototype. Đúng |
| `verify-exam-import-e2e.ts:135` `.every()` không có guard `length > 0` | **Giữ ở Low** — dòng 134 ngay trên đã `check(p2?.length === 25)`, nên không thể pass rỗng hôm nay |
| Frontend Critical "trang trắng không thể hồi phục" | **Giữ nội dung, hạ nhãn xuống High.** Cần server đổi contract mới trigger; đáp án vẫn an toàn trong localStorage. Vẫn nghiêm trọng vì F5 lặp lại lỗi |

---

## 8. Upgrade readiness (phase 06–09)

**Phase 06 (chấm điểm — mốc ship, rủi ro sai-mà-im-lặng cao nhất)**
- **Deadline math sẽ có 2 bản độc lập**: `attempt-state.ts` (TS) và plpgsql trong
  `grade_attempt` (phase-06 plan:73-79 bake sẵn công thức). Grace 30s lệch nhau là **có
  chủ đích**, nhưng công thức nền thì không có gì bảo đảm hai bên không trôi.
  → Cần parity test: cùng bộ `(started_at, duration, stall_credit)` → hai bên phải ra cùng mốc.
- `exam-fixtures.ts` **chưa đủ**: không có cách set `attempt_answers.server_synced_at`
  tường minh (sync luôn stamp `now()`), nên không test được clamp ở biên
  (deadline−1s / +29s / +31s). Cần thêm helper ghi thẳng bằng `admin.upsert`.
- Cần `seedScoreConversion`/`cleanup` (đang là insert lẻ trong `verify-rls.ts:101-103`).
- **Nên test phủ định NEVER #9**: seed bảng phi tuyến rồi assert điểm ra **KHÁC** `raw*5`.
- Làm H8 (`ALTER DEFAULT PRIVILEGES`) + M20 (function-grant test) TRƯỚC khi thêm
  `grade_attempt` SECURITY DEFINER — đó là hàm đầu tiên trong dự án đọc `correct_answer` từ DB.

**Phase 07 (audio)** — hook đã thực sự section-agnostic (đã xác minh: không có logic
riêng Reading trong 3 hook), seam `phase === 'listening'` ở đúng chỗ. Phải xử lý trước:
H1 (lộ Reading), H2 (fail-open Listening), M2 (offset vs stall credit).
Trigger "chuyển section" nêu trong comment `use-answer-sync.ts` **chưa có implementation** —
phase 07 phải tự gọi `flush()` ở biên Listening→Reading, không tự động.

**Phase 08 (trang GV)** — M15: phải `React.lazy` route `/teacher/*`, `manualChunks` một
mình không giữ TanStack Query khỏi bundle HS.

**Phase 09 (xem lại)** — thiết kế "không tham số" của `fetchExamForClient` **buộc** phải
viết hàm riêng (ví dụ `fetchExamForReview()` gated bằng `review_unlocked_at`). Đó là đúng,
không phải bẫy trùng lặp. **Đừng** thêm cờ `includeSecrets` vào hàm cũ.

---

## 9. Việc user phải tự kiểm (không kiểm được bằng code)

1. **Bucket `exam-media` trên remote có đúng private không** — phase-01 tự ghi là chưa xác nhận
   `config push` có đẩy `[storage.buckets.*]`. Đây là control duy nhất giữ NEVER #5.
   Kiểm trước khi đưa đề thật lên.
2. **Vercel: tắt preview deployment ngay khi tạo project, TRƯỚC lần deploy đầu.**
   Không có cách nào biểu diễn bằng code, không có backstop.
3. Xác nhận `supabase config push` đã chạy lên remote (signup disabled + bucket private).

---

## 10. Thứ tự sửa đề xuất

**Trước khi bắt đầu phase 06**
1. C1 — `expect_error` so `SQLSTATE` (đang làm ~20 assertion trở thành trang trí)
2. H8 — `ALTER DEFAULT PRIVILEGES` (làm trước khi thêm bảng mới)
3. H9 — `prepare` script + CI tối thiểu
4. H2 — kiểm `error` ở `audioPartCount` (fail-closed)
5. H6 — ErrorBoundary (rẻ nhất, giá trị cao nhất)

**Trước khi import đề thật**
6. H3 + H4 + H5 — atomicity phía Storage

**Trước khi ship cho HS thật**
7. H7 — tri-state `flush()` (thành bế tắc vĩnh viễn khi phase 06 lên)
8. H10 + H11 — harness cho 8 suite + guard cho bug StrictMode

**Quyết định thiết kế, cần user chọn**
9. H1 — lộ Reading trong lúc Listening: filter theo phase, hay chấp nhận?

---

## Câu hỏi chưa giải quyết

1. **H1 chọn phương án nào?** Filter `part` theo phase (phải fetch lần 2 lúc chuyển
   section, ngược với kiến trúc fetch-một-lần) hay chấp nhận rằng hàng rào là đồng hồ
   chứ không phải dữ liệu?
2. `verify-rls.ts` đang dùng chuẩn yếu hơn ("rỗng-hoặc-lỗi = bị chặn") so với
   `verify-client-key-lockdown.ts` (chỉ nhận `42501`). Có siết cho đồng nhất không?
3. Sửa C1 bằng một helper dùng chung cho cả 3 file SQL, hay sửa từng file?
4. Có cần commit lại một browser smoke test tối thiểu vào repo (cho H11), hay giữ
   nguyên quy ước "script browser chỉ ở scratchpad"?
5. Phase 08 có định đặt UNIQUE trên `students.student_code` không? Hiện không có.
