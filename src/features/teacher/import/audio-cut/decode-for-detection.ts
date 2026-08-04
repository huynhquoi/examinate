/**
 * Giải mã file audio thành mẫu PCM để DÒ khoảng lặng.
 *
 * ─── GIẢI MÃ Ở 8kHz MONO, CỐ Ý ────────────────────────────────────────────
 *
 * Băng 45 phút ở 44.1kHz stereo float32 chiếm ~950 MB trong RAM — đủ để tab chết trên
 * máy 8 GB. Nhưng việc ở đây chỉ là "chỗ này to hay nhỏ", không phải phát lại: 8kHz
 * mono thừa sức, và chỉ còn ~86 MB.
 *
 * `OfflineAudioContext` tự lấy mẫu lại về sampleRate của context, nên chỉ cần khai
 * context ở 8kHz là xong — không phải tự viết bộ lấy mẫu lại.
 *
 * File CẮT RA không đi qua đây: nó là bytes gốc được lát theo frame (`slice-mp3.ts`),
 * nên chất lượng audio học sinh nghe KHÔNG bị 8kHz này ảnh hưởng.
 */

export class DecodeError extends Error {}

/** Đủ để phân biệt tiếng nói với im lặng; không dùng để phát lại. */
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

  // `length: 1` là tối thiểu cho phép; `decodeAudioData` không dùng nó, nó chỉ lấy
  // sampleRate của context để lấy mẫu lại.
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
    // Kênh 0 là đủ: băng thi là speech, hai kênh gần như trùng nhau.
    samples: buffer.getChannelData(0),
    sampleRate: buffer.sampleRate,
    seconds: buffer.duration,
  }
}
