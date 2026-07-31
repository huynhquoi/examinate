/**
 * Lưới an toàn cuối cho MỌI payload gửi về client — NEVER #1.
 *
 * Tách riêng khỏi `exam-payload.ts` vì hai lý do: file đó vượt 200 dòng khi phase 09
 * thêm danh sách cột review, và hàm này không phải chuyện "đọc cột nào" — nó là phép
 * kiểm cuối, dùng bởi cả `session-payload` (đang thi) lẫn `result-payload` (nhánh
 * KHOÁ của trang kết quả).
 *
 * Chi phí gần bằng 0 so với một round-trip DB, và nó bắt được cả trường hợp đáp án
 * lọt qua đường không ai ngờ — ví dụ một cột mới tên `answer_key`, hoặc một
 * `select('*')` ai đó thêm vào ở phiên sau.
 *
 * KHÔNG gọi hàm này ở nhánh MỞ của trang xem lại: nhánh đó CỐ Ý chứa đúng những
 * khoá này (§8, sau khi GV mở `review_unlocked_at`).
 */
const FORBIDDEN_KEYS = ['correct_answer', 'explanation', 'transcript', 'answer_key']

export function assertNoSecretsInPayload(payload: unknown): void {
  const json = JSON.stringify(payload)
  const found = FORBIDDEN_KEYS.filter((k) => json.includes(`"${k}"`))
  if (found.length > 0) {
    throw new Error(
      `PAYLOAD CHỨA KHOÁ BÍ MẬT: ${found.join(', ')}. ` +
        'Đây là lỗi lập trình, không phải lỗi dữ liệu — xem NEVER #1 và exam-payload.ts.',
    )
  }
}
