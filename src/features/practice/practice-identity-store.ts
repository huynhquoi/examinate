import { safeLocalStorage } from '@/features/exam/use-answer-store'

// Leftover key from the time students identified themselves by name.
export function forgetIdentityToken(): void {
  try {
    safeLocalStorage()?.removeItem('examinate:practice-identity')
  } catch {
    // Ignore: nothing else to clean up.
  }
}
