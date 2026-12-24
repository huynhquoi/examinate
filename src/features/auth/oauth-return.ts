export const ACCOUNT_NOT_PROVISIONED = 'Email này chưa được cấp tài khoản. Liên hệ giáo viên.'

// Google sends the failure back in the query or the hash, depending on where it happened.
export function parseOAuthError(search: string, hash: string): string | null {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const read = (key: string) => query.get(key) ?? fragment.get(key)
  if (read('error') === null) return null
  return read('error_code') === 'signup_disabled'
    ? ACCOUNT_NOT_PROVISIONED
    : 'Đăng nhập Google không thành công. Thử lại.'
}
