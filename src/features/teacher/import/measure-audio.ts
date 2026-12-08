export class AudioMeasureError extends Error {}

const MAX_PLAUSIBLE_SECONDS = 3600

export function measureAudioSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement('audio')
    el.preload = 'metadata'

    const done = (fn: () => void) => {
      el.removeAttribute('src')
      // Always release the object URL, otherwise every probed file stays in memory.
      URL.revokeObjectURL(url)
      fn()
    }

    el.addEventListener('loadedmetadata', () => {
      const seconds = el.duration
      if (!Number.isFinite(seconds) || seconds <= 0) {
        done(() =>
          reject(
            new AudioMeasureError(
              `Không đọc được độ dài "${file.name}" (nhận ${seconds}). File có hỏng không?`,
            ),
          ),
        )
        return
      }
      if (seconds > MAX_PLAUSIBLE_SECONDS) {
        done(() =>
          reject(
            new AudioMeasureError(
              `"${file.name}" dài ${Math.round(seconds)}s — quá dài cho một đoạn TOEIC. ` +
                'Có phải đây là file cả part, chưa cắt theo từng câu?',
            ),
          ),
        )
        return
      }
      // Round up to match the ffprobe-based CLI import so both paths store the same duration.
      done(() => resolve(Math.ceil(seconds)))
    })

    el.addEventListener('error', () => {
      done(() =>
        reject(
          new AudioMeasureError(
            `Trình duyệt không giải mã được "${file.name}". Phải là mp3/m4a/aac thật.`,
          ),
        ),
      )
    })

    el.src = url
  })
}

export async function measureAll(
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ durations: Record<string, number>; errors: string[] }> {
  const audio = files.filter((f) => /\.(mp3|m4a|aac)$/i.test(f.name))
  const durations: Record<string, number> = {}
  const errors: string[] = []

  for (const [i, file] of audio.entries()) {
    try {
      durations[file.name] = await measureAudioSeconds(file)
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
    onProgress?.(i + 1, audio.length)
  }

  return { durations, errors }
}
