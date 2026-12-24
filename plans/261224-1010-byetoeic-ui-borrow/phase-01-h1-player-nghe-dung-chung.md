# Phase 01 — H1 Player nghe dùng chung

**Status: Done 2026-12-24 (đợt 1)** · Telex/Windows Alt tay còn cho user

## Context Links
- [plan.md](plan.md) · biên bản §H1 · CLAUDE.md §6 (không ký lại URL; màn làm bài phát tuần tự, không controls), §7, §11
- Chỗ đang có `<audio controls>`: `src/features/dictation/components/dictation-player.tsx:18`,
  `src/features/result/components/review-group-card.tsx:26`
- Mẫu store `safeLocalStorage`: `src/features/vocab/last-vocab-deck-store.ts`, `src/lib/theme/theme-preference-store.ts`
  (`useSyncExternalStore` + sự kiện `storage`); mẫu verify offline: `scripts/verify-practice-step-params.ts`

## Overview
- Priority P2 · Done (đợt 1) · 5h · không phụ thuộc · song song với 02, 04.
- Một component `ListeningPlayer` thay `<audio controls>` ở 2 chỗ trên: phát/dừng, lùi 3s, tốc độ 0.75/1/1.25, lặp
  A-B (đặt A, đặt B, xoá), thanh tua, phím Alt. Phủ: dictation làm bài/kết quả/lịch sử, trang GV xem lượt dictation,
  tab Đáp án, `/history/:id` + sheet chi tiết câu (cả trang GV).

## Key Insights
- `DictationPlayer` dùng ở 4 route (`dictation-group-doing`, `dictation-group-result`, `dictation-attempt`,
  `teacher/teacher-dictation-attempt`). `ReviewGroupCard` dùng ở `exam-answers-tab` + `question-detail-sheet`. Chỉ sửa
  2 file đó là phủ hết. KHÔNG đụng `listening-playback-view.tsx`/`use-listening-playback.ts` (màn `/do`).
- Tab Đáp án có tới 54 player một trang → phím Alt phải nhắm MỘT player: player tương tác gần nhất (bấm nút/phát) còn
  mount; không có thì player duy nhất nếu trang chỉ có 1; còn lại bỏ qua. Phát player này → dừng player khác (tránh 2
  audio chồng nhau).
- Một listener `keydown` duy nhất trên `window`, **capture phase** (chạy trước handler của ô điền), chỉ gắn khi có ≥ 1
  player. Điều kiện: `altKey && !ctrlKey && !metaKey` (AltGr Windows = Ctrl+Alt → bỏ qua, không phá ký tự AltGr),
  `!isComposing`, `!repeat`, `e.code` thuộc bảng phím. Khớp → `preventDefault` (chặn ký tự Option như π/®
  chèn vào ô điền trên macOS).
- Đổi `src` làm trình duyệt reset `playbackRate` → gán cả `defaultPlaybackRate` + `playbackRate` lúc `loadedmetadata`
  và khi tốc độ đổi. Player KHÔNG BAO GIỜ đổi `src`/ký lại URL (§6), chỉ `currentTime`/`playbackRate`/play/pause.
- `onError` phải chuyển tiếp nguyên (`use-dictation-audio-refresh` dựa vào nó để ký lại khi URL hết hạn).
- `preload`: card xem lại giữ `none` (54 file), có `durationHint` = `audio_duration_seconds` để hiện độ dài trước khi
  tải; dictation giữ `metadata`.
- Module thuần (`player-shortcuts.ts`) chỉ dùng import TƯƠNG ĐỐI, không `@/` — để `tsx` script offline import được
  (giống `practice-step-params.ts`). Không có Tooltip trong `ui/` → `title` + `aria-keyshortcuts`.

## Requirements
**Chức năng**
1. Nút: Phát/Dừng · Lùi 3s · thời gian `m:ss / m:ss` · thanh tua `<input type="range">` (step 0.1) · tốc độ 3 nút
   (`aria-pressed`) · A · B · Xoá lặp + nhãn "Lặp 0:12 → 0:20" khi đang lặp.
2. Phím (title mỗi nút ghi kèm, vd "Phát/Dừng (Alt+P)"): `KeyP` toggle · `KeyJ` lùi 3s · `Comma` chậm 1 nấc ·
   `Period` nhanh 1 nấc · `KeyA` đặt A · `KeyB` đặt B · `KeyX` xoá lặp. Né Alt+D/E/F, Alt+mũi tên, Alt+Space, Alt+số.
3. Luật A-B: đặt A → `a = t`, nếu `b ≤ a + 0.5` thì xoá B. Đặt B chỉ khi có A và `t > a + 0.5` (nút B disabled khi
   chưa có A). Đang phát mà VƯỢT B theo chiều tiến (`prev < b ≤ t`) → tua về A, phát tiếp; `ended` khi có lặp → về A
   và phát. Tua tay qua B thì phát bình thường. Đổi `src` → xoá lặp, về 0.
4. Lùi 3s: `max(0, t − 3)`. Tốc độ: nấc trong `[0.75, 1, 1.25]`, kẹp 2 đầu.
5. Tốc độ lưu `safeLocalStorage` key `examinate:playback-rate`; giá trị ngoài allowlist/hỏng → 1; mọi player đang
   mount cập nhật ngay (`useSyncExternalStore`), tab khác qua sự kiện `storage`.

**Phi chức năng:** mỗi file < 200 dòng; touch target `pointer-coarse:min-h-11`; `aria-label` tiếng Việt cho nút chỉ có
icon; range có `aria-valuetext`; không thêm thư viện; comment tiếng Anh một dòng chỉ cho gotcha (capture phase, AltGr,
reset playbackRate).

## Architecture
```
DictationPlayer / ReviewGroupCard
   └─ <ListeningPlayer src preload durationHint onError>
        ├─ useListeningPlayer(audioRef)   state: playing,current,duration,loop{a,b}; rAF khi đang phát
        │     ├─ usePlaybackRate()  ◀── playback-rate-store (safeLocalStorage + useSyncExternalStore)
        │     └─ registerPlayer(id, handle) ── active-player-registry ── window keydown (capture)
        │                                          └─ matchPlayerShortcut(e) → handle.run(cmd)   [player-shortcuts, thuần]
        └─ <audio hidden> + nút + range + <ListeningPlayerLoopControls>
```

## Related Code Files (sở hữu của phase này)
**Tạo** (`src/components/listening-player/`)
- `player-shortcuts.ts` — thuần: `PLAYBACK_RATES`, `PlayerCommand`, `matchPlayerShortcut(e)`, `stepRate(rate, dir)`,
  `sanitizeRate(raw)`, `setLoopPoint(loop, 'a'|'b', t)`, `crossedLoopEnd(prev, t, loop)`, `SHORTCUT_HINT`
- `playback-rate-store.ts` — `usePlaybackRate()`, `setPlaybackRate(rate)`
- `active-player-registry.ts` — `registerPlayer`, `markActive`, `pauseOthers`; một listener capture
- `use-listening-player.ts` — state + handler + rAF + đăng ký registry
- `listening-player.tsx` — UI chính · `listening-player-loop-controls.tsx` — A/B/Xoá + nhãn
- `scripts/verify-listening-player-logic.ts` — verify offline cho `player-shortcuts.ts`

**Sửa:** `src/features/dictation/components/dictation-player.tsx` (giữ khung CARD + câu "chưa có file nghe"),
`src/features/result/components/review-group-card.tsx` (`preload="none"`, `durationHint={group.audio_duration_seconds}`)

**Không đụng:** `listening-playback-view.tsx`, `use-listening-playback.ts`, `src/features/teacher/**`, `package.json` (05).

## Implementation Steps
1. `player-shortcuts.ts` + `scripts/verify-listening-player-logic.ts` (`makeHarness`): đủ 7 phím; Alt+Ctrl, Alt+Meta,
   `isComposing`, `repeat`, không Alt, `KeyD` → null; `stepRate` kẹp; `sanitizeRate('abc'|'2'|null)` → 1; luật A-B
   (B trước A, B ≤ A+0.5, đặt lại A xoá B); `crossedLoopEnd` chỉ đúng khi vượt theo chiều tiến. Chạy
   `npx tsx scripts/verify-listening-player-logic.ts`.
2. `playback-rate-store.ts` theo khuôn theme store (dùng `safeLocalStorage` của `use-answer-store`).
3. `active-player-registry.ts`: `Map<id, handle>`; gắn listener khi size 0→1, gỡ khi 1→0; `unregister` xoá cả
   `activeId`; `pauseOthers(id)` khi player phát.
4. `use-listening-player.ts`: rAF cập nhật `current` + kiểm `crossedLoopEnd` khi đang phát, huỷ khi dừng/unmount;
   `loadedmetadata` → duration + gán rate; `src` đổi → reset; mọi thao tác nút gọi `markActive(id)`.
5. `listening-player.tsx` + `listening-player-loop-controls.tsx` (lucide: Play/Pause/RotateCcw/Repeat/X; class theo
   Button/Badge sẵn có). Bố cục: hàng 1 nút + thời gian + range; hàng 2 tốc độ + A/B/Xoá, `flex-wrap` cho mobile.
6. Thay 2 call site. `npm run typecheck && npm run lint`; `npm run verify:student-bundle`.
7. Test tay (`npm run dev` + `npx supabase functions serve`): dictation làm bài (gõ Telex trong ô + Alt+P/J), tab
   Đáp án (nhiều player, Alt nhắm đúng player vừa bấm, phát cái mới dừng cái cũ), `/history/:id`, tốc độ giữ qua đoạn
   khác + F5; Chrome, Safari, mobile (iOS/Android hoặc DevTools touch). Màn `/do` không đổi gì.
8. Commit `feat: player nghe dùng chung có tốc độ, lùi 3 giây, lặp A-B`. KHÔNG trailer `Co-Authored-By`.

## Todo List
- [x] `player-shortcuts.ts` + verify offline xanh
- [x] `playback-rate-store.ts`, `active-player-registry.ts`
- [x] `use-listening-player.ts`, `listening-player.tsx`, `listening-player-loop-controls.tsx`
- [x] Thay `DictationPlayer`, `ReviewGroupCard`
- [x] typecheck / lint / `verify:student-bundle`
- [ ] Test tay Chrome + Safari + mobile + Telex

## Success Criteria (study-context)
- Player chung thay `<audio controls>` ở DictationPlayer + ReviewGroupCard; tốc độ, lùi 3s, A-B, tua chạy.
- Alt P/J/Comma/Period/A/B/X theo `e.code`, `preventDefault`, bỏ qua `isComposing`; chạy khi đang gõ ô điền, không
  phá Telex. Tốc độ giữ qua đoạn khác + reload. `/practice/:id/do` y nguyên (`git diff` không chạm 2 file màn `/do`).
- `grep -rn "<audio" src --include=*.tsx` chỉ còn `listening-playback-view.tsx`, player mới và màn GV ngoài phạm vi.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Alt+B mở menu Bookmarks (Firefox Windows), Alt khác nhau theo OS/AltGr | TB / TB | capture + `preventDefault`; bỏ Ctrl+Alt; thử Firefox/Chrome Windows nếu có máy, ghi vào Kết quả |
| Bộ gõ Telex nuốt phím / chèn ký tự | TB / Cao | bỏ `isComposing`; test tay Telex macOS (và Unikey/EVKey nếu có) |
| 54 player rò listener/handle | Thấp / TB | registry đếm, gỡ khi unmount; một listener chung |
| Lặp A-B lệch (timeupdate thô) | TB / Thấp | rAF khi đang phát; luật "vượt theo chiều tiến" |
| `preload="none"` không biết độ dài | Cao / Thấp | `durationHint` |

## Security Considerations
- Không dữ liệu mới, không request mới. `localStorage` chỉ lưu một số tốc độ. Không đổi/ký lại URL media (§6, NEVER #3 không
  bị ảnh hưởng). Không TanStack (§7).

## Rollback
- Revert 2 call site về `<audio controls>`; các file mới vô hại. Chỉ frontend → `vercel rollback`.

## Next Steps
- Phase 05 wire `verify:listening-player` vào `verify:offline` + checklist tay đầy đủ.

## Kết quả
- Tester (Chromium headless, 2026-12-24, bằng chứng `evidence/temper-raw.json`): tốc độ nhớ qua F5, A-B lặp, phím Alt trong ô nhập chạy, phát player mới dừng player cũ, màn làm bài không đổi — pass.
- Chưa test: Safari, mobile, Telex, Windows Alt (để user test tay).
