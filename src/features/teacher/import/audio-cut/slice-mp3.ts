export class Mp3ParseError extends Error {}

export type Mp3Frame = {
  offset: number
  length: number
  startSample: number
  samples: number
  sampleRate: number
}

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
const SAMPLE_RATES: Record<number, number[]> = {
  3: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  0: [11025, 12000, 8000],
}

function skipId3(bytes: Uint8Array): number {
  if (bytes.length < 10) return 0
  const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
  if (!isId3) return 0
  // ID3v2 size is a 4-byte syncsafe integer: only the low 7 bits of each byte count.
  const size = (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]
  return 10 + size
}

function isHeaderOnlyFrame(bytes: Uint8Array, frame: Mp3Frame): boolean {
  const from = frame.offset + 4
  const to = Math.min(frame.offset + 44, frame.offset + frame.length, bytes.length - 4)
  for (let i = from; i <= to; i++) {
    const tag = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3])
    if (tag === 'Xing' || tag === 'Info' || tag === 'VBRI') return true
  }
  return false
}

export function parseMp3Frames(bytes: Uint8Array): Mp3Frame[] {
  const frames: Mp3Frame[] = []
  let pos = skipId3(bytes)
  let startSample = 0

  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff || (bytes[pos + 1] & 0xe0) !== 0xe0) {
      pos++
      continue
    }
    const versionBits = (bytes[pos + 1] >> 3) & 0x03
    const layerBits = (bytes[pos + 1] >> 1) & 0x03
    const bitrateIndex = (bytes[pos + 2] >> 4) & 0x0f
    const rateIndex = (bytes[pos + 2] >> 2) & 0x03
    const padding = (bytes[pos + 2] >> 1) & 0x01

    const rates = SAMPLE_RATES[versionBits]
    if (layerBits !== 1 || rates === undefined || rateIndex === 3 || bitrateIndex === 0 || bitrateIndex === 15) {
      pos++
      continue
    }
    const sampleRate = rates[rateIndex]
    const isMpeg1 = versionBits === 3
    const bitrate = (isMpeg1 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bitrateIndex] * 1000
    const samples = isMpeg1 ? 1152 : 576
    const length = Math.floor((samples / 8) * (bitrate / sampleRate)) + padding
    if (length <= 4 || pos + length > bytes.length) break

    frames.push({ offset: pos, length, startSample, samples, sampleRate })
    startSample += samples
    pos += length
  }

  // Drop the Xing/Info/VBRI frame, or players report the whole tape length for slice 1.
  if (frames.length > 1 && isHeaderOnlyFrame(bytes, frames[0])) {
    frames.shift()
    const base = frames[0].startSample
    for (const f of frames) f.startSample -= base
  }

  if (frames.length === 0) {
    throw new Mp3ParseError(
      'Không tìm thấy frame MP3 nào trong file. Đường cắt trên web chỉ nhận .mp3 — ' +
        'với .m4a/.wav thì dùng dòng lệnh: npm run cut:audio',
    )
  }
  return frames
}

export type Mp3Slice = { blob: Blob; seconds: number }

export function sliceMp3(
  bytes: Uint8Array,
  frames: Mp3Frame[],
  fromSeconds: number,
  toSeconds: number,
): Mp3Slice {
  const rate = frames[0].sampleRate
  const fromSample = Math.max(0, Math.round(fromSeconds * rate))
  const toSample = Math.round(toSeconds * rate)

  // Select frames by sample position; VBR makes byte offsets non-proportional to time.
  let first = frames.findIndex((f) => f.startSample + f.samples > fromSample)
  if (first < 0) first = frames.length - 1
  let lastExclusive = frames.findIndex((f) => f.startSample >= toSample)
  if (lastExclusive < 0) lastExclusive = frames.length
  if (lastExclusive <= first) lastExclusive = first + 1

  const startByte = frames[first].offset
  const endFrame = frames[lastExclusive - 1]
  const endByte = endFrame.offset + endFrame.length

  const sampleCount = endFrame.startSample + endFrame.samples - frames[first].startSample
  return {
    blob: new Blob([bytes.slice(startByte, endByte)], { type: 'audio/mpeg' }),
    seconds: sampleCount / rate,
  }
}

export function totalSeconds(frames: Mp3Frame[]): number {
  const last = frames[frames.length - 1]
  return (last.startSample + last.samples) / last.sampleRate
}
