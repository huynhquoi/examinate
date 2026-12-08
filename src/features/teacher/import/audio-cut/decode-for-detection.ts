export class DecodeError extends Error {}

const DETECTION_SAMPLE_RATE = 8000

export type DecodedTape = { samples: Float32Array; sampleRate: number; seconds: number }

export async function decodeForDetection(bytes: ArrayBuffer): Promise<DecodedTape> {
  const Ctx: typeof OfflineAudioContext | undefined =
    globalThis.OfflineAudioContext ??
    (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext
  if (Ctx === undefined) {
    throw new DecodeError('Trình duyệt này không hỗ trợ giải mã audio. Dùng Chrome hoặc Safari bản mới.')
  }

  const ctx = new Ctx(1, 1, DETECTION_SAMPLE_RATE)
  let buffer: AudioBuffer
  try {
    buffer = await ctx.decodeAudioData(bytes)
  } catch (err) {
    throw new DecodeError(
      'Không giải mã được file audio. Kiểm lại xem có đúng .mp3 không, và file có hỏng không. ' +
        `Chi tiết: ${err instanceof Error ? err.message : String(err)}`,
    )
  }

  return {
    samples: buffer.getChannelData(0),
    sampleRate: buffer.sampleRate,
    seconds: buffer.duration,
  }
}
