# Brainstorm + Plan: Chế độ luyện tập độc lập

**Date**: 2026-08-05 20:37
**Severity**: Không áp dụng (phiên thành công)
**Component**: Practice mode, user request clarification, architecture
**Status**: Resolved

## What Happened

User (GV TOEIC) đề xuất thêm một chế độ "publish đề để ai cũng có thể luyện tập theo từng part, chỉ cần nhập tên học sinh". Đề xuất này nổi lên một hiểu lầm quan trọng về quy mô và mục đích của feature đó. Phiên brainstorm kéo dài để làm sáng tỏ.

## The Brutal Truth

Ban đầu có giây lát không chắc — "ai cũng làm được" có tác động trực tiếp tới mô hình bảo mật toàn cục (CLAUDE.md §1, §12: hệ thống **đóng**, không public). Ngôn ngữ người dùng dùng (public, ai cũng vào được) và thực tế họ muốn (ai trong danh sách lớp cũng vào được) **không phải một thứ**. Dùng AskUserQuestion batch 4 câu, user từ chối và trả lời trực tiếp bằng text thay chọn option — dấu hiệu là cách hỏi đó không khớp với nhịp brainstorm của họ.

Sau khi làm sáng tỏ, không có xung đột nào. Quyết định rành mạch.

## Technical Details

**Hiểu lầm ban đầu:**
- User: "publish đề để ai cũng có thể làm được"
- Thực tế: "ai trong roster (students) cũng gõ tên vào để luyện tập"
- Khác biệt: không phải public internet, không phải một route public mới

**Quyết định kiến trúc:**
1. **Tách biệt hoàn toàn** bảng luyện tập (`practice_attempts`, `practice_answers`, `practice_identity_tokens`) khỏi bảng thi thật (`exam_attempts`, `attempt_answers`). Không dùng flag/mode ở cùng bảng — lý do: luyện tập cho làm lại vô hạn (không cần clamp, stall-credit, grace, resume-by-offset), RLS khác nhau, retention khác nhau.

2. **Route luyện tập là route không-auth thứ ba** (sau `/j/:slug` và `/t/:token`). Credential duy nhất là tên khớp roster — mỏng hơn UUID, nhưng chấp nhận được vì luyện tập không phải kỳ thi tính điểm.

3. **Full-test luyện tập tải cả 200 câu một lần** (không giống thi thật load theo từng part). Hệ quả: HS mở DevTools khi làm Nghe có thể đọc trước text Part 5-7. User xác nhận chấp nhận — lên plan riêng SAU NÀY (không phải scope hiện tại) để cải thiện.

4. **Điểm quy đổi TOEIC chỉ cho full-test.** Một part lẻ không tính điểm quy đổi (che độ dồn toán học). DB CHECK constraint `practice_scaled_only_for_full`.

**Gap phát hiện bởi planner agent** (khi đọc kỹ thay vì chỉ chép quyết định):
- Route luyện tập không có UUID gác → mỏng hơn bảo mật thi thật → cần document rõ ràng
- Tải hết 200 câu một lúc → có thể lộ nội dung (nhưng không lộ đáp án) → chấp nhận bây giờ, refactor sau
- Điểm quy đổi TOEIC toán học chỉ đúng với 100 câu/section → cần CHECK constraint rõ ràng

## What We Tried

1. **AskUserQuestion batch 4 câu** → user từ chối, trả lời trực tiếp. Học được: trong phiên brainstorm nhanh, user thích hỏi-đáp bằng text thường hơn widget.
2. **Theo dõi từng câu hỏi riêng lẻ** (sau khi user từ chối batch) → user trả lời rõ ràng, xác nhận quyết định.

## Root Cause Analysis

Không áp dụng. Phiên này không có lỗi, chỉ có hiểu lầm ngôn ngữ ban đầu được làm sáng tỏ.

## Lessons Learned

1. **"Public" trong ngôn ngữ người dùng có thể có nghĩa khác nhau.** "Public publish" chưa chắc = "public internet". Hỏi lại thay vì giả định.

2. **Tool batch question không phù hợp cho tất cả phiên brainstorm.** User từ chối widget, thích văn bản thường. Lưu preference này vào memory để dùng lại.

3. **Để planner agent đọc kỹ thay vì chỉ sao chép.** Planner tự phát hiện 3 gap quan trọng mà brainstorm không nêu rõ — giá trị của việc yêu cầu planner phân tích kỹ, không chỉ tóm tắt.

4. **Tách biệt bảng + tách biệt RLS là đúng.** Tránh được cái bẫy "hai đường code cho cùng một việc" mà tính năng link-lớp từng từ chối (flag mode nằm ở cùng bảng sẽ lệch lâu dài).

## Next Steps

1. **Planner agent viết plan chi tiết** (đã làm xong, nằm ở `plans/260805-2037-che-do-luyen-tap/`).
2. **Lên kế hoạch sau để load đề theo từng part cho luyện tập** (không phải scope hiện tại) — ghi note ở phase file.
3. **Lưu preference hỏi-đáp của user vào memory** — dùng text thường thay vì batch question ở phiên brainstorm.
4. **Implementation team bắt tay vào phase-01** của plan.

---

**Output:**
- Brainstorm report: `plans/reports/brainstorm-260805-2037-che-do-luyen-tap.md`
- Plan & phases: `plans/260805-2037-che-do-luyen-tap/`
