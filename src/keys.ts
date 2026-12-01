// A US Mac keyboard: which key types each character, and which keys sit next to each other.

export interface Key {
  code: string;
  /** Windows virtual key code, which Chrome's key events carry. */
  vk: number;
  shift: boolean;
}

export const KEYS = new Map<string, Key>();
for (let i = 0; i < 26; i++) {
  const lower = String.fromCodePoint(97 + i);
  const upper = lower.toUpperCase();
  KEYS.set(lower, { code: `Key${upper}`, vk: 65 + i, shift: false });
  KEYS.set(upper, { code: `Key${upper}`, vk: 65 + i, shift: true });
}
for (const [i, d] of '0123456789'.split('').entries()) KEYS.set(d, { code: `Digit${d}`, vk: 48 + i, shift: false });
for (const [i, s] of ')!@#$%^&*('.split('').entries()) KEYS.set(s, { code: `Digit${i}`, vk: 48 + i, shift: true });
for (const [plain, shifted, code, vk] of [
  ['`', '~', 'Backquote', 192],
  ['-', '_', 'Minus', 189],
  ['=', '+', 'Equal', 187],
  ['[', '{', 'BracketLeft', 219],
  [']', '}', 'BracketRight', 221],
  ['\\', '|', 'Backslash', 220],
  [';', ':', 'Semicolon', 186],
  ["'", '"', 'Quote', 222],
  [',', '<', 'Comma', 188],
  ['.', '>', 'Period', 190],
  ['/', '?', 'Slash', 191],
] as const) {
  KEYS.set(plain, { code, vk, shift: false });
  KEYS.set(shifted, { code, vk, shift: true });
}
KEYS.set(' ', { code: 'Space', vk: 32, shift: false });

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** A letter next to `c` on a QWERTY keyboard, in the same case, for the odd slip of a finger. Null for anything but a letter. */
export function neighbour(c: string, random = Math.random): string | null {
  const lower = c.toLowerCase();
  for (const row of ROWS) {
    const i = row.indexOf(lower);
    if (i < 0) continue;
    const j = i === 0 ? 1 : i === row.length - 1 ? i - 1 : i + (random() < 0.5 ? -1 : 1);
    const n = row.charAt(j);
    return c === lower ? n : n.toUpperCase();
  }
  return null;
}
