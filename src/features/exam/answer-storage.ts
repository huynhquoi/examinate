/**
 * Kiểu dữ liệu đáp án học sinh chọn. FILE LÁ — không import gì.
 *
 * Dùng chung bởi các phiên luyện tập (`practice-session.tsx`,
 * `practice-two-phase-session.tsx`, `practice-listening.tsx`,
 * `listening-playback-view.tsx`) — mỗi phiên giữ map này trong React state THUẦN,
 * KHÔNG localStorage (khác trang thi cũ): làm lại vô hạn, mất giữa chừng thì làm
 * phát khác, không có gì để mà đồng bộ lại.
 */

export type AnswerOption = 'A' | 'B' | 'C' | 'D'
export type AnswerMap = Record<string, AnswerOption>
