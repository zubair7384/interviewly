// Time-based one-time passwords (RFC 6238, HMAC-SHA1, 30-second steps, 6 digits), for two-factor sign-in.
// Mandatory for admin and support accounts (plan section 13).
import { createHmac, randomBytes } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error('Invalid base32.');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32Encode(randomBytes(20));

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', secret).update(msg).digest();
  const off = h[h.length - 1] & 0x0f;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

export function totp(secretBase32: string, now = Date.now(), step = 30, digits = 6) {
  return hotp(base32Decode(secretBase32), Math.floor(now / 1000 / step), digits);
}

/** Accepts the current code and one step either side, to allow for clock drift. */
export function verifyTotp(secretBase32: string, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return false;
  const secret = base32Decode(secretBase32);
  const counter = Math.floor(now / 1000 / 30);
  return [-1, 0, 1].some((d) => hotp(secret, counter + d) === code);
}

export const otpauthUrl = (secret: string, email: string) =>
  `otpauth://totp/Interviewly:${encodeURIComponent(email)}?secret=${secret}&issuer=Interviewly&algorithm=SHA1&digits=6&period=30`;
