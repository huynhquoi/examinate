import { createClient } from 'npm:@supabase/supabase-js@2'
import { assertNoSecretsInPayload } from '../_shared/assert-no-secrets.ts'
import { fetchExamForClient } from '../_shared/exam-payload.ts'
import { LISTENING_PARTS, READING_PARTS, filterToParts } from '../_shared/exam-sections.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const ALL_PARTS = [...LISTENING_PARTS, ...READING_PARTS]

const badRequest = (message: string) => json({ error: 'bad_request', message }, 400)

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    examId?: unknown
    scope?: unknown
    parts?: unknown
    selfTimerSeconds?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, examId, scope, parts, selfTimerSeconds } = body

  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return badRequest('Thiếu hoặc sai định dạng examId.')
  }
  if (typeof scope !== 'string') {
    return badRequest('scope phải là chuỗi.')
  }
  if (
    parts !== undefined &&
    parts !== null &&
    (!Array.isArray(parts) || !parts.every((p) => typeof p === 'number' && Number.isInteger(p)))
  ) {
    return badRequest('parts phải là mảng số nguyên.')
  }
  if (
    scope !== 'full' &&
    selfTimerSeconds !== undefined &&
    selfTimerSeconds !== null &&
    (typeof selfTimerSeconds !== 'number' ||
      !Number.isInteger(selfTimerSeconds) ||
      selfTimerSeconds < 60 ||
      selfTimerSeconds > 10800)
  ) {
    return badRequest('selfTimerSeconds phải trong khoảng 60..10800 giây.')
  }

  const rpcParts = parts === undefined || parts === null ? null : (parts as number[])
  const rpcSelfTimer = selfTimerSeconds === undefined ? null : (selfTimerSeconds as number | null)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  const { data: attemptId, error: rpcError } = await admin.rpc('practice_start_attempt', {
    p_student_id: identity.studentId,
    p_exam_id: examId,
    p_scope: scope,
    p_parts: rpcParts,
    p_self_timer: rpcSelfTimer,
  })

  if (rpcError) {
    const known = practiceErrorResponse(rpcError.message)
    if (known) return known
    console.error(`practice_start_attempt loi: ${rpcError.code ?? '?'} ${rpcError.message ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (typeof attemptId !== 'string') {
    console.error('practice_start_attempt tra ve payload khong phai uuid')
    return json({ error: 'server_error' }, 500)
  }

  const { data: attemptRow, error: readError } = await admin
    .from('practice_attempts')
    .select('started_at, self_timer_seconds')
    .eq('id', attemptId)
    .single()
  if (readError || !attemptRow) {
    console.error(`practice-start: doc lai started_at loi ${readError?.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  try {
    const examData = await fetchExamForClient(admin, examId)
    const filterParts = scope === 'full' ? ALL_PARTS : (rpcParts as number[])
    const visible = filterToParts(examData, filterParts)

    const listeningGroups = visible.groups
      .filter((g) => g.audio_url !== null && g.audio_duration_seconds !== null)
      .sort((a, b) => a.part - b.part || a.order_index - b.order_index)

    const mediaPaths = [
      ...visible.groups.map((g) => g.image_url),
      ...listeningGroups.map((g) => g.audio_url),
    ].filter((u): u is string => u !== null)
    // Sign the whole scope's media in a single call (3h TTL).
    const signed = await signMediaPaths(admin, mediaPaths)

    const groups = visible.groups.map(({ image_url, audio_url: _audio, ...rest }) => ({
      ...rest,
      image_path: image_url !== null ? signed.get(image_url) ?? null : null,
    }))

    const audioSegments = listeningGroups.map((g) => ({
      groupId: g.id,
      part: g.part,
      orderIndex: g.order_index,
      path: signed.get(g.audio_url as string) ?? '',
      durationSeconds: g.audio_duration_seconds as number,
    }))

    const payload = {
      practiceAttemptId: attemptId,
      exam: examData.exam,
      groups,
      questions: visible.questions,
      audioSegments,
      timeLimitSeconds: attemptRow.self_timer_seconds ?? null,
      startedAt: attemptRow.started_at,
      // Server clock elapsed time, so a refresh cannot grant a fresh full-test timer.
      elapsedSeconds: Math.max(0, Math.floor((Date.now() - Date.parse(attemptRow.started_at)) / 1000)),
    }

    // Safety net: the exam payload must never carry answers, explanations or transcripts.
    assertNoSecretsInPayload(payload)
    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
