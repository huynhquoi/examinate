import type { SupabaseClient } from '@supabase/supabase-js'
import { createUserWithRole, signInAs } from './role-fixtures.ts'

export type StudentAccount = { id: string; userId: string; email: string; password: string; token: string }

// Placeholder roster names with a per-run suffix so a crashed run never leaves a duplicate name behind.
const RUN = Date.now().toString(36)

// Students who sign in with a password; `token` is the access token to send as Bearer.
export function makeStudentAccounts(
  admin: SupabaseClient,
  env: { apiUrl: string; anonKey: string },
  teacherId: string,
) {
  const cleanups: Array<() => Promise<{ error: { message: string } | null }>> = []

  return {
    async mk(label: string): Promise<StudentAccount> {
      const user = await createUserWithRole(admin, 'student')
      cleanups.push(user.cleanup)
      const { data, error } = await admin
        .from('students')
        .insert({ full_name: `Verify ${label} ${RUN}`, created_by: teacherId, user_id: user.id })
        .select('id')
        .single()
      if (error || !data) throw new Error(`tạo học sinh thất bại: ${error?.message}`)
      cleanups.push(async () => ({ error: (await admin.from('students').delete().eq('id', data.id)).error }))
      const { token } = await signInAs(env, user)
      return { id: data.id, userId: user.id, email: user.email, password: user.password, token }
    },
    async cleanup() {
      for (const undo of cleanups.splice(0).reverse()) {
        const { error } = await undo()
        if (error) console.warn(`  ⚠ dọn học sinh thất bại: ${error.message}`)
      }
    },
  }
}
