const PREFIX = 'PHÁT HIỆN KEY SAI:'

export function assertClientSafeKey(key: string): void {
  // The browser must only ever hold a publishable/anon key; a secret key bypasses all RLS.
  if (key.startsWith('sb_secret_')) {
    throw new Error(
      `${PREFIX} sb_secret_* trong biến môi trường của frontend. ` +
        'Key này bypass toàn bộ RLS. Đổi sang sb_publishable_* NGAY, ' +
        'và rotate key đã lộ trong Supabase dashboard.',
    )
  }

  if (key.startsWith('sb_publishable_')) return

  const parts = key.split('.')
  if (parts.length !== 3) return

  let role: string | undefined
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    role = (JSON.parse(atob(base64)) as { role?: string }).role
  } catch {
    return
  }

  // Legacy JWT-style keys carry the role in the payload; service_role must never reach the browser.
  if (role === 'service_role') {
    throw new Error(
      `${PREFIX} service_role JWT trong biến môi trường của frontend. ` +
        'Key này bypass toàn bộ RLS và đọc được cột correct_answer. ' +
        'Đổi sang sb_publishable_* NGAY, và rotate key đã lộ trong Supabase dashboard.',
    )
  }
}