export const canSpeak = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

export function speakWord(word: string): void {
  if (!canSpeak()) return
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.lang = 'en-US'
  // A queued utterance can stall iOS Safari; drop it so each tap speaks now.
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}
