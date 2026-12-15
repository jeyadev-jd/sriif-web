import "server-only";
// Two-step verification codes (TOTP, RFC 6238: 6 digits, 30 s, SHA-1) compatible with Google Authenticator,
// Microsoft Authenticator, Authy and others. Backup codes are single-use and stored hashed.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newTotpSecret() {
  const bytes = randomBytes(20);
  let bits = "", out = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function b32decode(s: string) {
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) { const v = B32.indexOf(c); if (v < 0) continue; bits += v.toString(2).padStart(5, "0"); }
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
export function totpAt(secret: string, counter: number) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
/** Accepts the current code and one step either side (clock drift). */
export function verifyTotp(secret: string, code: string, now = Date.now()) {
  const c = String(code).replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return false;
  const t = Math.floor(now / 30000);
  return [-1, 0, 1].some((d) => { const want = Buffer.from(totpAt(secret, t + d)); return timingSafeEqual(want, Buffer.from(c)); });
}
export const otpauthUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`SRIIF Portal:${email}`)}?secret=${secret}&issuer=${encodeURIComponent("SRIIF Portal")}&algorithm=SHA1&digits=6&period=30`;

const hashCode = (c: string) => createHash("sha256").update(c.replace(/[\s-]/g, "").toUpperCase()).digest("hex");
export function newBackupCodes() {
  const codes = Array.from({ length: 8 }, () => randomBytes(5).toString("hex").toUpperCase().replace(/(.{5})/, "$1-"));
  return { codes, hashes: codes.map(hashCode) };
}
/** Returns the remaining hashes if the code matched one, else null. */
export function consumeBackupCode(hashes: string[], code: string) {
  const h = hashCode(code);
  return hashes.includes(h) ? hashes.filter((x) => x !== h) : null;
}
