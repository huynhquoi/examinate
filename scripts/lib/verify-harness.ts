/**
 * Bộ đếm PASS/FAIL dùng chung cho các suite `verify:*`.
 *
 * ─── VÌ SAO LÀ FACTORY, KHÔNG PHẢI BIẾN MODULE ──────────────────────────────
 *
 * HANDOFF §6: "Test chính cái harness. Chèn một kỳ vọng cố tình sai, nó phải FAIL
 * và exit khác 0. Suite luôn-xanh còn tệ hơn không có suite."
 *
 * Làm điều đó bằng tay thì chỉ đúng vào lúc người ta nhớ làm. Muốn nó thành phép
 * thử THƯỜNG TRỰC thì suite phải tự dựng được một harness THỨ HAI, cho nó một kỳ
 * vọng sai, và kiểm rằng bộ đếm nhích lên — mà không làm bẩn bộ đếm thật.
 *
 * Factory + `log` tiêm vào cho phép đúng việc đó: instance thứ hai ghi vào hàm
 * rỗng, nên không in ra dòng `FAIL` nào trong một lần chạy xanh. Dòng `FAIL` giả
 * trong output xanh không chỉ gây hoang mang — nó còn làm mọi phép kiểm CI kiểu
 * `grep FAIL` báo động sai.
 *
 * Ba suite của phase 05 dùng file này. 11 suite trước đó tự đếm tại chỗ và được
 * để nguyên — đổi chúng là refactor code không hỏng.
 */

export type Harness = {
  /** Ghi một phép thử. `detail` để in giá trị thực tế khi cần soi. */
  want: (cond: boolean, label: string, detail?: string) => void
  /** Số phép thử FAIL tới lúc này. */
  failedCount: () => number
  /** In tổng kết rồi trả exit code — 0 nếu sạch. */
  summary: (subject: string) => number
}

export function makeHarness(log: (line: string) => void = console.log): Harness {
  let failed = 0

  return {
    want(cond, label, detail = '') {
      if (!cond) failed++
      log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
    },
    failedCount: () => failed,
    summary(subject) {
      log(failed ? `\n✗ ${failed} phép thử FAIL\n` : `\n✓ ${subject}\n`)
      return failed ? 1 : 0
    },
  }
}

/**
 * Kiểm rằng chính cái harness còn hoạt động.
 *
 * Dựng một harness IM LẶNG, cho nó một kỳ vọng sai và một kỳ vọng đúng, rồi xác
 * nhận bộ đếm nhích đúng một. Gọi hàm này trong mọi suite — nó là thứ chặn được
 * trường hợp `want` bị sửa thành luôn-PASS.
 */
export function harnessCountsFailures(): boolean {
  const probe = makeHarness(() => {})
  probe.want(true, 'kỳ vọng đúng')
  if (probe.failedCount() !== 0) return false // PASS không được tính là FAIL
  probe.want(false, 'kỳ vọng sai')
  return probe.failedCount() === 1
}
