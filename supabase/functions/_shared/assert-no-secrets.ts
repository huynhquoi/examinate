const FORBIDDEN_KEYS = ['correct_answer', 'explanation', 'transcript', 'answer_key']

// Only for practice-start; answer/transcript payloads (practice-exam answers, dictation-start) must not call this.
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
