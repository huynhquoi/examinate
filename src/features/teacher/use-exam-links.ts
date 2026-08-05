/**
 * CRUD link lớp bằng TanStack Query — CHỈ trong subtree `/teacher` (CLAUDE.md §7).
 *
 * KHÔNG cần Edge Function: GV là `authenticated`, và RLS trên `exam_links`
 * (migration `20260805170000`) cho toàn quyền trên link thuộc đề của mình. Thêm một
 * function ở đây là một lớp không làm gì — cùng lý do đã ghi ở đầu `use-attempts.ts`.
 *
 * Đường của HỌC SINH thì ngược lại: nó đi qua `join-exam` + RPC, vì nó cần đọc
 * `students` và ghi `exam_attempts` mà không có tài khoản nào.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { LinkRow } from './exam-link-status'

const linksKey = (examId: string) => ['teacher', 'exam-links', examId] as const

/**
 * Preset hạn link. Mặc định NGẮN NHẤT — GV phải chủ động chọn dài hơn (§9).
 *
 * CHUYỂN TỪ `use-attempts.ts` SANG ĐÂY: hạn là thuộc tính của LINK, không phải của
 * lượt thi. Từ khi có link lớp thì `exam_attempts.expires_at` do RPC tự tính theo
 * thời lượng đề, không ai chọn nữa.
 */
export const EXPIRY_PRESETS = [
  { label: '1 giờ', hours: 1 },
  { label: '6 giờ', hours: 6 },
  { label: '1 ngày', hours: 24 },
] as const

export function useExamLinks(examId: string | null) {
  return useQuery({
    queryKey: linksKey(examId ?? ''),
    enabled: examId !== null,
    queryFn: async (): Promise<LinkRow[]> => {
      const { data, error } = await supabase
        .from('exam_links')
        .select('id, slug, label, class_label, expires_at, max_uses, uses, revoked_at, created_at')
        .eq('exam_id', examId as string)
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as LinkRow[]
    },
  })
}

export type CreateLinkInput = {
  label: string | null
  classLabel: string | null
  hours: number
  maxUses: number
}

export function useCreateLink(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateLinkInput): Promise<void> => {
      if (examId === null) throw new Error('Thiếu mã đề.')

      // `slug` để DB tự sinh (`default gen_random_uuid()`) — cùng lý do như `token`:
      // `crypto.randomUUID()` phía trình duyệt phụ thuộc môi trường ta không kiểm
      // soát, và một client bị sửa có thể chọn slug trùng ý muốn.
      const { error } = await supabase.from('exam_links').insert({
        exam_id: examId,
        label: input.label,
        class_label: input.classLabel,
        expires_at: new Date(Date.now() + input.hours * 3600_000).toISOString(),
        max_uses: input.maxUses,
      })
      if (error) throw new Error(translateLinkError(error))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey(examId ?? '') }),
  })
}

/**
 * CHẶN link. KHÔNG xoá — bài đang làm dưới link đó phải sống tiếp.
 *
 * RPC kiểm `revoked_at` TRƯỚC mọi thứ khác, nên link chết ngay với người chưa vào;
 * còn em đã có attempt thì vẫn resume được qua bất kỳ link nào của cùng đề.
 */
export function useBlockLink(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (linkId: string): Promise<void> => {
      const { error } = await supabase
        .from('exam_links')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', linkId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey(examId ?? '') }),
  })
}

/**
 * MỞ LẠI một link đã chặn hoặc đã hết hạn — CÙNG slug, nên link đã phát cho lớp
 * dùng lại được.
 *
 * Gỡ chặn và gia hạn trong MỘT lần ghi, có chủ đích: chỉ gỡ chặn thì link hết hạn vẫn
 * chết, và hết hạn là cách link chết phổ biến nhất (GV đặt 1 giờ theo mặc định §9).
 * Hai nút riêng thì GV bấm cái thứ nhất, thấy vẫn không vào được, rồi tưởng là hỏng.
 *
 * `expires_at` MỚI KHÔNG cộng thêm giờ làm bài cho ai: hạn của link chỉ gác việc VÀO,
 * còn deadline từng section tính từ `listening_started_at` / `reading_started_at` của
 * chính attempt đó (`attempt_deadlines`). Em nào đang làm không bị ảnh hưởng gì.
 *
 * KHÔNG chạm `max_uses`: link "hết lượt" thì mở lại cũng vẫn hết lượt — `canReopen`
 * tắt nút ở đó thay vì để nó hứa hão.
 */
export function useReopenLink(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { linkId: string; hours: number }): Promise<void> => {
      const { error } = await supabase
        .from('exam_links')
        .update({
          revoked_at: null,
          expires_at: new Date(Date.now() + input.hours * 3600_000).toISOString(),
        })
        .eq('id', input.linkId)
      if (error) throw new Error(translateLinkError(error))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey(examId ?? '') }),
  })
}

/**
 * Xoá cứng — chỉ đi được khi link CHƯA sinh attempt nào.
 *
 * FK `exam_attempts.link_id ... on delete restrict` tự cưỡng chế; việc của hook này
 * chỉ là dịch `23503` thành câu GV hiểu được, đúng khuôn `useDeleteStudent`.
 */
export function useDeleteLink(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (linkId: string): Promise<void> => {
      const { error } = await supabase.from('exam_links').delete().eq('id', linkId)
      if (error) throw new Error(translateLinkError(error))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey(examId ?? '') }),
  })
}

const LINK_HAS_ATTEMPTS =
  'Link này đã có lượt thi nên không xoá được — chỉ chặn được. ' +
  'Chặn link thì em nào đang làm vẫn thi và nộp bình thường, và mở lại được sau.'

function translateLinkError(error: { code?: string; message: string }): string {
  // FK restrict: xoá link còn attempt.
  if (error.code === '23503') return LINK_HAS_ATTEMPTS
  // CHECK `max_uses between 1 and 200` hoặc `uses_within_cap`.
  if (error.code === '23514') return 'Số lượt phải trong khoảng 1–200.'
  return error.message
}
