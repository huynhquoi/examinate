export type Harness = {
  want: (cond: boolean, label: string, detail?: string) => void
  failedCount: () => number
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

export function harnessCountsFailures(): boolean {
  const probe = makeHarness(() => {})
  probe.want(true, 'kỳ vọng đúng')
  if (probe.failedCount() !== 0) return false
  probe.want(false, 'kỳ vọng sai')
  return probe.failedCount() === 1
}
