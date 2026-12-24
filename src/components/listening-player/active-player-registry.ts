import { matchPlayerShortcut, type PlayerCommand } from './player-shortcuts'

export type PlayerHandle = { run: (cmd: PlayerCommand) => void; pause: () => void }

const players = new Map<string, PlayerHandle>()
let activeId: string | null = null

function targetPlayer(): PlayerHandle | null {
  if (activeId !== null) return players.get(activeId) ?? null
  if (players.size === 1) return players.values().next().value ?? null
  return null
}

function onKeyDown(e: KeyboardEvent): void {
  const cmd = matchPlayerShortcut(e)
  if (cmd === null) return
  const target = targetPlayer()
  if (target === null) return
  // Block the Option-key character (π, ®…) from landing in a focused input.
  e.preventDefault()
  target.run(cmd)
}

export function registerPlayer(id: string, handle: PlayerHandle): () => void {
  // Capture phase: runs before an input's own keydown handler.
  if (players.size === 0) window.addEventListener('keydown', onKeyDown, true)
  players.set(id, handle)
  return () => {
    players.delete(id)
    if (activeId === id) activeId = null
    if (players.size === 0) window.removeEventListener('keydown', onKeyDown, true)
  }
}

export function markActive(id: string): void {
  activeId = id
}

export function pauseOthers(id: string): void {
  for (const [otherId, handle] of players) if (otherId !== id) handle.pause()
}
