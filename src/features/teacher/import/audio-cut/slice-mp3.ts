/**
 * Cắt MP3 bằng cách LÁT các frame gốc — không giải mã, không encode lại. HÀM THUẦN.
 *
 * ─── VÌ SAO KHÔNG ENCODE LẠI ──────────────────────────────────────────────
 *
 * Browser không có bộ encode MP3 (`MediaRecorder` chỉ ra webm/opus). Muốn encode phải
 * kéo vào một encoder viết bằng JS, chạy chậm, và encode lại lần hai làm giảm chất
 * lượng — trong bài thi nghe thì đó là giảm điểm oan.
 *
 * Nhưng MP3 là chuỗi frame, mỗi frame tự mang header và cố định số mẫu. Cắt đúng biên
 * frame rồi nối lại cho ra MP3 hợp lệ, bytes Y NGUYÊN bản gốc: không mất chất lượng,
 * không cần thư viện, và nhanh vì chỉ đọc header chứ không giải mã.
 *
 * Đánh đổi: mốc cắt bám vào biên frame, sai số một frame ≈ 26ms ở 44.1kHz. Không đáng
 * kể — khoảng nghỉ trả lời dài 5–8 giây.
 *
 * ─── VÌ SAO PHẢI CHÍNH XÁC VỀ ĐỘ DÀI ─────────────────────────────────────
 *
 * §6 dựng timeline bằng phép CỘNG DỒN độ dài từng đoạn, nên độ dài mỗi file phải đúng
 * bằng thứ importer ghi vào `audio_duration_seconds`. Vì thế hàm này trả về cả số
 * mẫu thật của mỗi đoạn, không để ai phải đoán lại.
 */

export class Mp3ParseError extends Error {}

export type Mp3Frame = {
  offset: number
  length: number
  /** Số mẫu tính từ đầu file tới đầu frame này. */
  startSample: number
  samples: number
  sampleRate: number
}

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
const SAMPLE_RATES: Record<number, number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000], // MPEG 2.5
}

/** Bỏ qua thẻ ID3v2 ở đầu file — nó không phải frame audio. */
function skipId3(bytes: Uint8Array): number {
  if (bytes.length < 10) return 0
  const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
  if (!isId3) return 0
  // Kích thước là 4 byte "syncsafe": mỗi byte chỉ dùng 7 bit thấp.
  const size = (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]
  return 10 + size
}

/**
 * Frame đầu file có phải frame HEADER (Xing / Info / VBRI) không.
 *
 * LAME và phần lớn encoder ghi một frame giả ở đầu, chứa TỔNG SỐ FRAME của cả file.
 * Nó trông y như frame audio nên parser dễ nhận lẫn — và nếu nó lọt vào đoạn cắt đầu
 * tiên thì trình phát đọc "tổng số frame" đó rồi báo độ dài CẢ BĂNG.
 *
 * Hậu quả nếu bỏ sót: đoạn 1 vào DB với `audio_duration_seconds` = 45 phút, và timeline
 * (§6, cộng dồn độ dài) vỡ ngay từ câu đầu. `verify:browser-audio-cut` đã bắt bug này
 * bằng cách ffprobe lại từng đoạn — phép tính nói 8s, ffprobe nói 940s.
 *
 * Chỉ quét ~40 byte đầu payload: Xing/Info nằm ngay sau side info, VBRI ở offset 36.
 * Quét cả frame thì dữ liệu audio ngẫu nhiên cũng có thể trùng chuỗi.
 */
function isHeaderOnlyFrame(bytes: Uint8Array, frame: Mp3Frame): boolean {
  const from = frame.offset + 4
  const to = Math.min(frame.offset + 44, frame.offset + frame.length, bytes.length - 4)
  for (let i = from; i <= to; i++) {
    const tag = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3])
    if (tag === 'Xing' || tag === 'Info' || tag === 'VBRI') return true
  }
  return false
}

/** Danh sách frame AUDIO trong file. Ném nếu không tìm được frame nào (không phải MP3). */
export function parseMp3Frames(bytes: Uint8Array): Mp3Frame[] {
  const frames: Mp3Frame[] = []
  let pos = skipId3(bytes)
  let startSample = 0

  while (pos + 4 <= bytes.length) {
    // Sync: 11 bit 1.
    if (bytes[pos] !== 0xff || (bytes[pos + 1] & 0xe0) !== 0xe0) {
      pos++
      continue
    }
    const versionBits = (bytes[pos + 1] >> 3) & 0x03
    const layerBits = (bytes[pos + 1] >> 1) & 0x03
    const bitrateIndex = (bytes[pos + 2] >> 4) & 0x0f
    const rateIndex = (bytes[pos + 2] >> 2) & 0x03
    const padding = (bytes[pos + 2] >> 1) & 0x01

    // Chỉ nhận Layer III (layerBits = 1); version 1 (bit 3) không hợp lệ.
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

  // Bỏ frame header rồi đánh lại mốc mẫu — bằng không mọi mốc lệch đi một frame.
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

/**
 * Lát ra một đoạn từ `fromSeconds` tới `toSeconds`.
 *
 * Chọn frame theo mẫu, không theo byte: bitrate có thể thay đổi (VBR) nên byte-offset
 * không tỉ lệ với thời gian.
 */
export function sliceMp3(
  bytes: Uint8Array,
  frames: Mp3Frame[],
  fromSeconds: number,
  toSeconds: number,
): Mp3Slice {
  const rate = frames[0].sampleRate
  const fromSample = Math.max(0, Math.round(fromSeconds * rate))
  const toSample = Math.round(toSeconds * rate)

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

/** Tổng độ dài file theo frame — không cần giải mã. */
export function totalSeconds(frames: Mp3Frame[]): number {
  const last = frames[frames.length - 1]
  return (last.startSample + last.samples) / last.sampleRate
}
