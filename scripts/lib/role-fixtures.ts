import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type AppRole = 'admin' | 'teacher' | 'student'

const PASSWORD = 'verify-only-not-a-real-account'

export type RoleUser = {
  id: string
  email: string
  password: string
  cleanup: () => Promise<{ error: { message: string } | null }>
}

// role = null leaves the account without a profiles row.
export async function createUserWithRole(
  admin: SupabaseClient,
  role: AppRole | null,
  options: { label?: string; isDisabled?: boolean } = {},
): Promise<RoleUser> {
  const email = `${options.label ?? role ?? 'no-profile'}-${crypto.randomUUID()}@test.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error || !data.user) throw new Error(`tạo user ${email} thất bại: ${error?.message}`)
  const id = data.user.id
  const cleanup = async () => ({ error: (await admin.auth.admin.deleteUser(id)).error })

  if (role !== null) {
    const { error: profileError } = await admin
      .from('profiles')
      .insert({ user_id: id, role, is_disabled: options.isDisabled ?? false })
    if (profileError) {
      await cleanup()
      throw new Error(`tạo profile ${role} thất bại: ${profileError.message}`)
    }
  }
  return { id, email, password: PASSWORD, cleanup }
}

export async function signInAs(
  env: { apiUrl: string; anonKey: string },
  user: Pick<RoleUser, 'email' | 'password'>,
): Promise<{ client: SupabaseClient; token: string }> {
  const client = createClient(env.apiUrl, env.anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  if (error || !data.session) throw new Error(`đăng nhập ${user.email} thất bại: ${error?.message}`)
  return { client, token: data.session.access_token }
}
