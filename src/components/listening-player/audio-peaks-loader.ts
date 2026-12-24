import { computePeaks } from './audio-peaks'

const MAX_CACHED = 64
// Long review pages mount dozens of players; two decodes at a time keeps low-end phones responsive.
const MAX_PARALLEL = 2

type Entry = {
  promise: Promise<number[] | null>
  controller: AbortController
  users: number
  settled: boolean
}

const cache = new Map<string, Entry>()
const waiting: Array<() => void> = []
let running = 0

function acquire(): Promise<void> {
  if (running < MAX_PARALLEL) {
    running++
    return Promise.resolve()
  }
  return new Promise((resolve) => waiting.push(resolve))
}

function release(): void {
  const next = waiting.shift()
  // Hand the slot straight to the next job so a new caller cannot slip in and exceed the cap.
  if (next) next()
  else running--
}

function decodeContext(): OfflineAudioContext {
  // A low rate keeps the decoded buffer small; engines that refuse it get the standard rate.
  try {
    return new OfflineAudioContext(1, 1, 8000)
  } catch {
    return new OfflineAudioContext(1, 1, 44100)
  }
}

async function load(src: string, signal: AbortSignal): Promise<number[] | null> {
  await acquire()
  try {
    if (signal.aborted) return null
    const res = await fetch(src, { signal })
    if (!res.ok) return null
    const audio = await decodeContext().decodeAudioData(await res.arrayBuffer())
    return computePeaks(audio.getChannelData(0))
  } catch {
    // CORS refusal, network loss, abort or an undecodable file: the player falls back to flat bars.
    return null
  } finally {
    release()
  }
}

// One download per signed URL per page session, failures included (no retry storm).
export function subscribeAudioPeaks(src: string): { peaks: Promise<number[] | null>; unsubscribe: () => void } {
  let entry = cache.get(src)
  if (!entry) {
    const oldest = cache.keys().next()
    if (cache.size >= MAX_CACHED && !oldest.done) cache.delete(oldest.value)
    const controller = new AbortController()
    const created: Entry = { promise: Promise.resolve(null), controller, users: 0, settled: false }
    created.promise = load(src, controller.signal).finally(() => {
      created.settled = true
    })
    cache.set(src, created)
    entry = created
  }
  const e = entry
  e.users++
  let left = false
  return {
    peaks: e.promise,
    unsubscribe: () => {
      if (left) return
      left = true
      e.users--
      // Nobody waits for it any more: drop the queued/in-flight download so a later view starts afresh.
      if (e.users === 0 && !e.settled) {
        e.controller.abort()
        if (cache.get(src) === e) cache.delete(src)
      }
    },
  }
}
