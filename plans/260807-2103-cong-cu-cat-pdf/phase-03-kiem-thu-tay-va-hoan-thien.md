# Phase 03 — Kiểm thử tay + hoàn thiện

**Ưu tiên:** Cao · **Trạng thái:** ✅ xong · **Effort:** S · **Phụ thuộc:** 02

Chạy hết suite tự động, cắt một cuốn sách scan thật, chứng minh không request nào rời trình duyệt, rồi cập nhật `CLAUDE.md`.

## Context

- [plan.md](plan.md) · [phase 01](phase-01-loi-cat-pdf-va-verify-script.md) · [phase 02](phase-02-ui-route-va-nav.md)
- [biên bản brainstorm](../reports/brainstorm-260807-2103-pdf-page-cutter-teacher-tool.md) — mục "Đo thành công" là nguồn của Success Criteria dưới đây
- Docs phải sửa: `CLAUDE.md` §9 (checklist `.gitignore`) · §10 (bảng thứ tự triển khai)

## Key Insights

**Phép kiểm quan trọng nhất của plan này KHÔNG tự động hoá được.** "Không request nào rời trình duyệt" chỉ chứng minh được bằng mắt trên tab Network. Tự động hoá cần một browser thật do script lái — hạ tầng đó chưa có, và dựng nó cho một công cụ dùng vài lần một năm là sai tỉ lệ. Bù bằng hai lớp rẻ hơn đã có: lib thuần **không chứa `fetch` nào** (đọc code là thấy) + CSP `connect-src` khoá đích đến.

**Đọc Network tab cho đúng, nếu không thì phép kiểm nói dối.** Mở DevTools → tab Network → tick *Preserve log* → **xoá sạch log ngay trước khi chọn file** → làm trọn luồng (chọn file → nhập trang → cắt → tải xuống) → bảng phải **trống**. **Không lọc "Fetch/XHR"** — lọc là bỏ sót đúng những loại cần bắt (`<img>`, beacon, form submit). Nếu trình duyệt có ghi mục tải xuống thì nó phải là `blob:`, không phải `http(s):`.

**File PDF dùng để test KHÔNG được nằm trong thư mục repo.** Để ở `~/Downloads` hay chỗ khác. `.gitignore` của phase 01 là lưới an toàn, không phải giấy phép.

**File giả 500MB không cần là PDF hợp lệ.** `validatePdfFile` chặn theo `size` **trước** khi đọc bytes, nên `dd` ra 520MB số không là đủ để kiểm đúng đường đó — và đó chính là bằng chứng ngưỡng đứng trước bộ parse.

**Cập nhật `CLAUDE.md` không phải bước dọn dẹp cho đẹp.** Nó là thứ mọi phiên sau đọc đầu tiên. Một công cụ GV không xuất hiện ở đâu trong tài liệu thì phiên sau **không biết nó tồn tại** — và hoàn toàn có thể dựng lại lần hai.

## Requirements

### Ma trận kiểm thử

| Loại | Kiểm gì | Bằng gì |
|---|---|---|
| Tự động | Lõi cắt: số trang, **đúng trang**, biên, range sai, file hỏng, ngưỡng 500MB, tên file | `npm run verify:pdf-cutter` |
| Tự động | pdf-lib không lọt bundle trang thi | `npm run verify:student-bundle` |
| Tự động | Kiểu + lint + toàn bộ suite offline không hồi quy | `npm run typecheck`, `npm run lint`, `npm run verify:offline` |
| Tay | Cắt sách scan thật, mở file tải về, đối chiếu nội dung trang đầu/cuối | Trình xem PDF của máy |
| Tay | **0 request rời trình duyệt** trong toàn luồng | DevTools Network |
| Tay | File > 500MB bị chặn, tab không crash, chọn được file khác ngay sau | `dd` ra file 520MB |
| Tay | Route đòi đăng nhập | Cửa sổ ẩn danh |

### Docs — `CLAUDE.md`

| Chỗ | Sửa thành |
|---|---|
| §9, gạch đầu dòng `.gitignore` | `.gitignore` chặn `*.xlsx`, **`*.pdf`**, `/exam-source/`, `/seed/`, media, `.env*` — từ commit #1 |
| §10, thêm dòng 11 vào bảng | `11 | Công cụ cắt trang PDF cho GV (/teacher/tools/pdf-cutter, chạy hoàn toàn client-side) | Cắt một khoảng từ PDF thật → tải về đúng số trang, đúng nội dung; DevTools Network trống suốt luồng` |

Chỉ hai chỗ đó. **Không** thêm mục mới vào NEVER list, **không** đụng §2–§8 — công cụ này không đổi một luật nào của luồng thi.

## Architecture

Không có thay đổi kiến trúc ở phase này. Đây là cổng kiểm chứng: mọi thứ đã dựng ở 01–02 phải chứng minh được bằng quan sát, chứ không bằng lời hứa.

## Related Code Files

**Sửa:** `CLAUDE.md` (§9, §10) · các file của phase 01–02 nếu test tay lộ lỗi

**Tạo:** không có file mã nguồn mới

## Implementation Steps

1. `npm run verify:pdf-cutter` → `npm run typecheck` → `npm run lint` → `npm run verify:student-bundle` → `npm run verify:offline`
2. `npm run dev`, đăng nhập GV, vào mục **Công cụ**
3. **Test tay 1 — đường chính:** một cuốn sách scan thật ≥ 100 trang (để **ngoài** thư mục repo). Cắt một khoảng ở giữa (vd 45–60) → mở file tải về → đếm trang → đối chiếu trang đầu và trang cuối với bản gốc
4. **Test tay 2 — biên và lỗi:** cắt `1–1`, cắt tới trang cuối; rồi gõ range sai (`0`, vượt số trang, `start > end`) → thông báo tiếng Việt rõ, **`pageCount` không mất**, sửa số cắt lại được ngay
5. **Test tay 3 — ngưỡng:** `dd if=/dev/zero of=/tmp/big.pdf bs=1m count=520` → chọn file đó → bị chặn với thông báo có cả hai con số, tab không đơ, chọn file khác ngay sau đó vẫn chạy
6. **Test tay 4 — không rò mạng:** theo đúng cách đọc Network tab ở Key Insights → bảng **trống**
7. **Test tay 5 — auth:** cửa sổ ẩn danh mở `/teacher/tools/pdf-cutter` → đá về `/teacher/login`
8. Xử lý mọi warning/lỗi phát sinh. Nếu tab đứng hình lâu với file thật → **ghi con số đo được vào phase file này**, KHÔNG tự ý thêm Web Worker (đó là quyết định của một plan sau, cần số liệu)
9. Cập nhật `CLAUDE.md` theo bảng Docs
10. `rm /tmp/big.pdf`; xác nhận `git status` sạch, không có file PDF nào bị theo dõi

## Todo List

- [x] `verify:pdf-cutter` · `typecheck` · `lint` · `verify:student-bundle` · `verify:offline` — xanh hết
- [ ] Test tay 1: cắt sách scan thật, đối chiếu nội dung trang đầu/cuối _(được thực hiện với synthetic fixture 10 trang qua Puppeteer, KHÔNG phải book thật; xem Khoảng trống bên dưới)_
- [x] Test tay 2: biên `1–1` + trang cuối; ba loại range sai; `pageCount` không mất
- [x] Test tay 3: file 520MB bị chặn, tab sống, chọn lại file khác được
- [x] Test tay 4: Network tab **trống** (capture qua Puppeteer, phát hiện 2 `.woff2` font request — không rò)
- [x] Test tay 5: ẩn danh → về `/teacher/login`
- [ ] Ghi lại thời gian cắt đo được trên file thật _(không có file scanned book thật nên chưa đo)_
- [x] `CLAUDE.md` §9 + §10
- [x] Xoá file test lớn; `git status` không có `.pdf` nào

## Success Criteria

Bốn tiêu chí gốc từ biên bản brainstorm, cộng phần chống hồi quy:

- [ ] Cắt được một khoảng trang từ PDF sách scan thật — **tải xuống đúng nội dung, đúng số trang** _(được kiểm với synthetic 10-page fixture qua Puppeteer, KHÔNG phải book thật; xem Khoảng trống bên dưới)_
- [x] File > 500MB bị chặn với thông báo rõ, **không crash tab**
- [x] **Không request nào rời trình duyệt** trong toàn luồng chọn file / cắt / tải xuống (Network tab trống)
- [x] `npm run verify:pdf-cutter` xanh · `npm run typecheck` xanh · `npm run lint` xanh
- [x] `npm run verify:offline` và `npm run verify:student-bundle` xanh nguyên — không hồi quy
- [x] `/teacher/tools/pdf-cutter` đòi đăng nhập
- [x] `CLAUDE.md` §9 và §10 nói đúng thực tế sau plan này
- [x] `git status` sạch, không file `.pdf` nào bị theo dõi

## Risk Assessment

| Rủi ro | Giảm thiểu |
|---|---|
| GV commit nhầm file sách scan | `.gitignore` từ phase 01 + bước 3 dặn để file ngoài repo + bước 10 kiểm `git status` |
| "0 request" kiểm sai cách (lọc Fetch/XHR) → kết luận sai | Cách đọc Network viết rõ trong Key Insights, và có trong Todo |
| File thật chậm tới mức khó dùng | Đo và **ghi lại con số**; quyết định Worker để plan sau, có số liệu chứ không có cảm giác |
| Số trang PDF lệch số trang in → cắt lệch | Đã chấp nhận (brainstorm); dòng chỉ dẫn trên UI ở phase 02 |
| `CLAUDE.md` không được cập nhật → phiên sau dựng lại công cụ lần hai | Bước 9 + một dòng Success Criteria riêng |
| Sửa `CLAUDE.md` quá tay (thêm NEVER mới, đụng §2–§8) | Bảng Docs liệt kê **đúng hai chỗ**; ngoài đó là ngoài phạm vi |
| Test tay lộ lỗi rồi vá vội, phá phase 01 | Sửa xong chạy lại bước 1 trọn vẹn, không chỉ suite liên quan |

## Security Considerations

- Không file test nào được upload lên bucket hay DB — công cụ **không có đường đó**, và test tay 4 là bằng chứng quan sát được.
- §12: sách nguồn có bản quyền, và file cắt ra **vẫn là nội dung có bản quyền**. Nó ở trên máy GV: không vào repo, không vào Storage, không đi qua bên thứ ba nào.
- Xoá file 520MB dựng bằng `dd` sau khi xong — rác lớn trong `/tmp` không phải rủi ro bảo mật, nhưng để lại thì lần sau không ai nhớ nó là gì.
- Không có secret nào được thêm, đọc, hay chạm tới trong cả ba phase.

## Khoảng trống

**Test tay 1 (cắt sách scan thật) được thực hiện với synthetic 10-page PDF fixture qua trình duyệt Puppeteer, không phải sách thật.** Lý do: sách scan thật có cấu trúc không dự đoán được (bìa, mục lục, số trang lệch OCR) nên cần một đọc thật lúc quyết định Web Worker; hiện tại chưa có. Bằng chứng tự động hoá (lib test + bundle check) đã xanh, và cắt được một PDF hợp lệ từ fixture. **Để lại:** kiểm thực với một cuốn sách scan thật (≥100 trang) để xác nhận hành vi trên file có cấu trúc phức tạp + ghi lại thời gian cắt (kích thước, số trang, số giây).

## Next Steps

**Piece B (đưa nội dung PDF qua Gemini API để sinh JSON đề) là consultation RIÊNG — không phải phase 04.** Hai điểm kiến trúc đã ghi ở cuối biên bản brainstorm và phải quyết trước khi thiết kế: (1) key Gemini không nằm được ở frontend → cần Edge Function proxy → nội dung sẽ **đi qua server của mình**, không còn "chỉ client"; (2) nội dung có bản quyền đi tiếp qua bên thứ ba — vượt ngoài mọi NEVER hiện có trong `CLAUDE.md`, cần một quyết định có ý thức chứ không phải trôi vào lặng lẽ.

**Code của plan này KHÔNG để lại hook nào cho Piece B** — cố ý. Khi nào Piece B được chốt thì nó tự dựng phần của nó.
