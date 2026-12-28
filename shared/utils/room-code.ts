// Room codes: 6 chars, no ambiguous glyphs (no I/L/O/0/1).
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`)

export function isRoomCode(value: string): boolean {
  return ROOM_CODE_PATTERN.test(value)
}

// What a clipboard holds when a diver was invited: the bare code, or the invite
// link that ends in it.
export function roomCodeFrom(text: string): string | null {
  const linked = text.match(/\/dive\/([A-Za-z0-9-]+)/)?.[1]
  const code = (linked ?? text).trim().toUpperCase()
  return isRoomCode(code) ? code : null
}
