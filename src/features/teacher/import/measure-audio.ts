/**
 * Đo độ dài file audio bằng chính bộ giải mã của trình duyệt.
 *
 * ─── VÌ SAO CẦN, VÀ VÌ SAO NÓ ĐÁNG TIN ─────────────────────────────────────
 *
 * `question_groups.audio_duration_seconds` quyết định deadline phần Nghe
 * (`effectiveListeningSeconds` = min(cấu hình, tổng băng)) và quyết định "reload xong
 * đang ở đoạn nào". Nó PHẢI là độ dài thật của file.
 *
 * CLI dùng `ffprobe`. Edge Function không có process nào để spawn, và browser thì có
 * sẵn bộ giải mã audio — nó đọc metadata của ĐÚNG file GV vừa chọn. Cùng phép đo, khác
 * công cụ.
 *
 * Đây KHÔNG phải vi phạm NEVER #4 ("đừng tin mốc thời gian do client khai"): NEVER #4
 * nói về client của HỌC SINH tự khai lúc làm bài. Đây là máy GIÁO VIÊN đọc metadata
 * file đề, trước khi thi. GV không có động cơ khai sai, và server vẫn kẹp con số này
 * vào bao 1–3600 giây trước khi ghi.
 *
 * ─── LÀM TRÒN LÊN, GIỐNG ffprobe ───────────────────────────────────────────
 *
 * `Math.ceil` để khớp `probeAudioDurationSeconds`. Hai đường nhập cùng một file phải
 * cho cùng một con số — bằng không cùng đề nhập bằng CLI và bằng web sẽ có hai deadline
 * khác nhau, và không có gì báo động.
 */

export class AudioMeasureError extends Error {}

/** Quá ngưỡng này là file lỗi metadata, không phải một đoạn TOEIC. */
const MAX_PLAUSIBLE_SECONDS = 3600

/**
 * Độ dài file, làm tròn LÊN giây.
 *
 * Dùng `<audio>` + `loadedmetadata` chứ không `decodeAudioData`: chỉ cần metadata, còn
 * `decodeAudioData` giải mã toàn bộ waveform vào RAM — với 54 file thì đó là hàng trăm
 * MB không cần thiết.
 */
export function measureAudioSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement('audio')
    el.preload = 'metadata'

    // Dọn `objectURL` ở MỌI đường ra. Không dọn thì 54 file giữ nguyên trong bộ nhớ
    // cho tới khi đóng tab.
    const done = (fn: () => void) => {
      el.removeAttribute('src')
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

/**
 * Đo mọi file audio, trả map `tên file → giây`.
 *
 * Tuần tự, không song song: 54 element audio cùng lúc làm trình duyệt nghẽn, và đây là
 * việc chạy một lần lúc chọn file — không có gì phải tối ưu.
 */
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
