import { createClient } from 'npm:@supabase/supabase-js@2'
import { maskMarkedText } from '../../../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../../../src/lib/dictation/resolve-dictation-cloze.ts'
import {
  assertPayloadKeysSubset,
  fetchDictationGroupsIfEnabled,
} from '../_shared/dictation-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { PRACTICE_ERRORS } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { identityToken?: unknown; examId?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, examId } = body
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu hoặc sai định dạng examId.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  try {
    const groups = await fetchDictationGroupsIfEnabled(admin, examId)
    if (groups === null) {
      const closed = PRACTICE_ERRORS.PRACTICE_CLOSED
      return json({ error: closed.error, message: closed.message }, closed.status)
    }

    const mediaPaths = [
      ...groups.map((g) => g.audio_url),
      ...groups.map((g) => g.image_url),
    ].filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    // Do not call assertNoSecretsInPayload here: the payload legitimately carries transcript text.
    const payload = {
      groups: groups.map((g) => {
        const { markedText, blankSource } = resolveMarkedText({
          transcript: g.transcript,
          template: g.dictation_template,
          groupId: g.id,
        })
        const group = {
          id: g.id,
          part: g.part,
          orderIndex: g.order_index,
          // Blanks are masked here; the answers only come back from dictation-submit.
          markedText: maskMarkedText(markedText),
          blankSource,
          imagePath: g.image_url !== null ? (signed.get(g.image_url) ?? null) : null,
          audioPath: g.audio_url !== null ? (signed.get(g.audio_url) ?? null) : null,
          audioDurationSeconds: g.audio_duration_seconds,
        }
        assertPayloadKeysSubset(group, [
          'id',
          'part',
          'orderIndex',
          'markedText',
          'blankSource',
          'imagePath',
          'audioPath',
          'audioDurationSeconds',
        ])
        return group
      }),
    }

    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
