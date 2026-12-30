# Review đợt 4: Phân tích học tập (chưa commit, `feat/phan-tich-hoc-tap`)

**Điểm: 8/10.** Không có lỗi Critical hay High. Không thấy đường lộ đáp án/media cho người ngoài quyền. 3 lỗi Medium nên sửa trước khi merge.

Phạm vi: đọc code, diff, SQL test, verify script; chỉ truy vấn catalog DB (đọc). Không chạy test, không mở trình duyệt, không đo hiệu năng.

## Medium

### M1. Lớp dưới 10 em: chọn "Lần đầu" / "Gần nhất" thì "Câu hỏi cần chữa bài" luôn trống
- `supabase/migrations/20270113090000_class_learning_analytics.sql:157` (`t.answered >= p_min_answered`), `src/features/teacher/stats/stats-schema.ts:19` (`DEFAULT_MIN = '10'`).
- Ở first/latest mỗi em chỉ có 1 câu trả lời mỗi câu, nên `answered` <= số em. Lớp 8 em, cả 8 em sai câu 101, ngưỡng mặc định 10: bảng trống.
- Câu thông báo (`wrong-rate-table.tsx:72`) khuyên "chọn khoảng thời gian dài hơn", vô ích trong trường hợp này.
- Kèm theo: nhãn "Từ N lượt trả lời" thực chất là số em; cột "Lượt sai / đã trả lời" trùng hệt cột "Học viên sai".
- Test SQL dùng `p_min_answered = 1` nên không bắt được.
- Sửa: khi có mode, hạ ngưỡng mặc định (vd 3) và đổi nhãn thành "Từ N học viên trả lời", ẩn cột lượt trùng. Tối thiểu sửa câu thông báo trống.

### M2. Sheet chi tiết câu bị chia 2 cột quá hẹp trên desktop
- `src/features/teacher/stats/sheet-frame.tsx:11` (`lg:w-1/2`), `src/features/result/components/review-group-card.tsx` (`lg:grid-cols-2` theo bề rộng viewport, không theo container).
- Màn 1024px: sheet 512px, trừ padding còn khoảng 210px mỗi cột. Màn 1280px: khoảng 270px. Áp dụng cho mọi nhóm có ảnh hoặc passage (Part 6/7, Part 1, Part 3/4 có graphic): email, bảng biểu trong ảnh khó đọc, 4 đáp án và giải thích bị bóp.
- Số trên là tính từ class, chưa nhìn trên trình duyệt.
- Sửa: cho card một prop xếp 1 cột khi nằm trong sheet (hoặc container query), hoặc nới sheet chi tiết câu (`lg:w-3/4`).

### M3. Tài liệu deploy nói sai phạm vi hỏng khi deploy Vercel trước
- `docs/deployment.md:827`: "thiếu migration thì cả tab báo lỗi".
- Thực tế `scopeArgs` luôn gửi `p_mode` (`use-practice-stats-filtered.ts:54-58`), DB cũ không có tham số đó nên PostgREST không tìm ra hàm. Hỏng cả trang Tổng quan admin (`routes/admin/overview.tsx:29`), tab Tổng quan của lớp (`classes/class-overview-panel.tsx:17,19`) và `/admin/practice`.
- Kịch bản: người vận hành tin chỉ một tab hỏng nên chấp nhận deploy lệch.
- Sửa: ghi đúng danh sách trang. Hoặc chỉ gửi `p_mode` khi có mode (khi đó web mới chạy được với DB cũ ở các trang này).

## Low

1. **Xu hướng điểm thay đổi ngược về quá khứ khi học viên chuyển lớp.** `class_stat_attempts` lọc theo `class_id` hiện tại. Em mới vào lớp kéo theo điểm cũ, các tuần trước của lớp đổi số. Đúng quy tắc thống kê hiện có, nhưng giáo viên sẽ hiểu "xu hướng của lớp" khác. Thêm một câu "Tính theo học viên đang ở lớp" (`class-score-trend.tsx:39`).
2. **Admin chỉ thấy đề mình tạo nhưng tab phân tích không ghi.** Tab Tổng quan có ghi chú (`class-overview-panel.tsx:46`), `practice-stats-panel.tsx` thì không. Admin so ma trận với trang chi tiết học viên sẽ thấy lệch; chú thích ma trận chỉ giải thích bằng câu bỏ trống.
3. **Chữ "Lớp đã chọn"** (`question-detail-sheet.tsx:19`) đọc thành "lớp đang được chọn". Nên là "Lựa chọn của lớp". Sheet chi tiết câu và chi tiết ô cũng không ghi đang ở chế độ Lần đầu/Gần nhất.
4. **Số trong sheet câu có thể cũ hơn bảng.** `use-class-analytics.ts:111` đặt `staleTime` 1 giờ cho cả payload (để giữ URL media). Mở lại trong vòng gcTime 5 phút sau khi có bài nộp mới hoặc admin sửa giải thích thì thấy số/nội dung cũ, trong khi bảng refetch sau 30 giây.
5. **`aria-label` trên `<span>` không có role** (`part-matrix.tsx:100`): nhiều trình đọc màn hình bỏ qua, chỉ đọc "—". Dùng `<span aria-hidden>—</span><span className="sr-only">Chưa có câu trả lời</span>`.
6. **Hiệu năng chưa đo** (mục rủi ro của phase yêu cầu). `class_stat_answers` là plpgsql nên không đẩy được bộ lọc xuống: `class_student_part` (một em, một Part) và `practice_question_choices` (một câu) vẫn dựng toàn bộ câu trả lời của cả lớp/cả đề rồi mới lọc; first/latest còn phải sort. 30 em x 20 full test = 120k hàng mỗi lần gọi. Chi tiết câu gọi 2 RPC như vậy. Đo với lớp thử trước khi deploy (role `authenticated` có statement timeout); nếu chậm thì thêm tham số student/question vào hàm nội bộ.
7. **Thiếu test:**
   - `verify-class-question-detail.ts` chỉ dùng Part 5, nên ký audio/ảnh và transcript chưa được chạy lần nào. Thêm một câu Part 1-4.
   - `verify-role-matrix.ts:24-31` thiếu `class_student_part` trong `CLASS_CALLS` (SQL test đã phủ).

## Đã kiểm, không có vấn đề

- **Cổng quyền:** `requireRole` chạy trước khi đọc body. RPC gọi bằng JWT người dùng và tự gọi `can_manage_class`. Lớp không tồn tại, câu chưa làm, đề của admin khác đều ra cùng một body 403. Nội dung đề chỉ được đọc sau khi cổng qua, chỉ đúng nhóm, chỉ ký media của nhóm.
- **ACL trong DB local:** `class_stat_answers`/`class_stat_attempts` chỉ `postgres`; 5 RPC mới chỉ `authenticated`; không còn overload cũ.
- **Log:** chỉ tên bước và mã lỗi.
- **Web cũ với DB mới:** tham số mới có default, chỉ thêm cột.
- **Số liệu:** first/latest theo em x câu trong khoảng thời gian, tie-break `submitted_at` rồi `id` xác định; mốc tuần/tháng theo giờ VN, mốc trống là null; mỗi em một điểm mỗi mốc; ma trận khớp bảng Part.
- **URL filter** được validate (`mode`, `bucket`); query key đủ scope; loading/error/empty có ở các khối mới.
- **Tài liệu:** đếm 20 function đúng; mô tả cổng thứ năm trong `CLAUDE.md` §8 khớp code.
- **So với phase file:** các yêu cầu chính đều có. `/admin/practice` khi không chọn lớp khác trước ở 2 điểm: bỏ biểu đồ cột (đúng yêu cầu) và đổi tiêu đề cột thành "Lượt sai / đã trả lời". Todo trong phase file chưa tick; "đo với lớp thử" và "kiểm trên trình duyệt" chưa thấy bằng chứng.

## Câu hỏi còn mở

- Ngưỡng mặc định ở chế độ Lần đầu/Gần nhất nên là bao nhiêu học viên?
- Đã xem sheet chi tiết câu trên trình duyệt ở 1024-1440px chưa?

**Status:** DONE_WITH_CONCERNS
**Summary:** Đợt 4 đúng về quyền và số liệu; không có lỗi Critical/High. 3 Medium: bảng câu cần chữa trống với lớp nhỏ ở Lần đầu/Gần nhất, sheet chi tiết câu chật trên desktop, tài liệu deploy nói thiếu trang bị hỏng.
**Concerns/Blockers:** Chưa chạy test/trình duyệt/đo hiệu năng trong review này.

## Kiểm lại sau khi sửa

**Điểm: 9/10. Đủ điều kiện seal.** Không có Critical/High. 3 Medium đã sửa. Không thấy hồi quy do các bản sửa.

### Đã tự chạy (local)

- `test:class-analytics` 67/67, `test:schema` 37/37, `verify:class-question-detail`, `verify:role-matrix`, `verify:class-teaching-hints`, `tsc -b` đạt; eslint các thư mục liên quan không báo gì.
- Bản chép tạm của `verify-class-question-detail.ts` (ngoài repo) có thêm đoạn văn: payload trả đúng đoạn văn.
- Đo hiệu năng trong transaction rồi rollback: 30 em x 20 full test (120k câu trả lời), role `authenticated` của giáo viên. Các RPC 2–75 ms, dưới xa `statement_timeout` 8s.
- Không mở trình duyệt. Kịch bản trình duyệt "43 PASS" là của tác giả, tôi không chạy lại.

### Từng phát hiện

| Mục | Kết quả | Ghi chú |
|---|---|---|
| M1 lớp nhỏ, bảng trống | Đã sửa | Ngưỡng mặc định 3 khi có chế độ, thêm lựa chọn 1, nhãn "học viên trả lời", ẩn cột lượt trùng, sửa câu trống. Lớp dưới 3 em vẫn trống ở mặc định nhưng hạ được về 1 |
| M2 sheet chật | Đã sửa theo code | Prop `stacked`, mặc định `false` nên trang xem lại khác không đổi. Chưa nhìn trên trình duyệt |
| M3 tài liệu deploy | Đã sửa, còn sót một chỗ (N1) | `p_mode` chỉ gửi khi có chế độ, trang Tổng quan và số liệu mọi học viên chạy được với DB cũ (đọc code, chưa thử với DB cũ) |
| Low 1 học viên chuyển lớp | Đã sửa | Thêm "Chỉ tính học viên đang ở lớp" |
| Low 2 ghi chú admin | Đã sửa | Hiện khi là admin, đúng với `class_stat_attempts` |
| Low 3 chữ và chế độ trong sheet | Đã sửa | "Lựa chọn của lớp", `MODE_NOTES` ở cả hai sheet |
| Low 4 số cũ | Đã sửa | `gcTime: 0`, mở lại là tải mới; `staleTime` 1 giờ vẫn giữ audio khi đang mở |
| Low 5 ô trống | Đã sửa | `aria-hidden` + `sr-only` |
| Low 6 hiệu năng | Giải quyết bằng số đo ở trên | Không cần đổi code |
| Low 7 thiếu test | Đã sửa | Có ca Part 2 với audio, ảnh, transcript; `class_student_part` vào ma trận quyền bằng học viên thật trong lớp. Đoạn văn vẫn chưa có trong script của repo |

### Còn lại (Low, không chặn)

- **N1.** Deploy Vercel trước migration: ở tab lớp và `/admin/practice` đã chọn lớp, bảng câu cần chữa vẫn tải (hàm cũ) nhưng cột "Học viên sai" hiện `undefined / undefined`. `docs/deployment.md` chưa ghi. Làm đúng thứ tự trong runbook thì không gặp.
- **N2.** Ở chế độ Lần đầu/Gần nhất, sheet câu vẫn ghi "lượt" ("sai 1 trong 1 lượt", thanh lựa chọn "N lượt") trong khi số đó là số em.
- **N3.** Todo và trạng thái trong phase file đợt 4 chưa cập nhật.

### Câu hỏi còn mở

- Sheet chi tiết câu đã được người xem thật ở 1024–1440px chưa?

**Status:** DONE
