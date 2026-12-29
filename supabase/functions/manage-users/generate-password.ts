// No 0/O, 1/l/I: teachers read these passwords out loud or copy them by hand.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const LENGTH = 10

export function generatePassword(): string {
  // Bytes past the last full multiple of the alphabet are dropped, or early letters would be more likely.
  const limit = 256 - (256 % ALPHABET.length)
  let out = ''
  while (out.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH * 2))) {
      if (byte < limit && out.length < LENGTH) out += ALPHABET[byte % ALPHABET.length]
    }
  }
  return out
}
