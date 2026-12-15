import "server-only";
// Sessions, single-use auth links, same-origin checks and rate limits.
// Sessions are server-side: the cookie holds a random token and only its SHA-256 hash is stored, so logout,
// password changes and "sign out everywhere" end sessions immediately.
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "./prisma";
import { hitCount } from "./redis";

const COOKIE = "sriif_session";
const DAYS = 7;
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** Client IP for rate limits. X-Forwarded-For is spoofable: only the entry added by our own proxy hops is trusted.
 *  TRUST_PROXY_HOPS = number of proxies in front of the app (0 = Next.js itself adds the last entry). */
export function clientIp(h: Headers) {
  const list = (h.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const hops = Math.max(0, Number(process.env.TRUST_PROXY_HOPS ?? 0) || 0);
  return list[list.length - 1 - hops] || list[list.length - 1] || h.get("x-real-ip") || "local";
}

export async function setSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  await prisma.session.create({ data: { id: sha(token), userId, expiresAt: new Date(Date.now() + DAYS * 864e5), ip: clientIp(h).slice(0, 64), userAgent: (h.get("user-agent") ?? "").slice(0, 200) } });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400 });
}

export async function clearSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: sha(token) } });
  (await cookies()).delete(COOKIE);
}

/** Ends every session of a user (password change or reset, "sign out everywhere"), optionally keeping the current one. */
export async function revokeSessions(userId: string, keepCurrent = false) {
  const token = keepCurrent ? (await cookies()).get(COOKIE)?.value : undefined;
  await prisma.session.deleteMany({ where: { userId, ...(token ? { NOT: { id: sha(token) } } : {}) } });
}

/** User id from a valid, unexpired session, else null. */
export async function sessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const s = await prisma.session.findUnique({ where: { id: sha(token) } });
  if (!s) return null;
  if (s.expiresAt < new Date()) { await prisma.session.delete({ where: { id: s.id } }).catch(() => null); return null; }
  return s.userId;
}

/** Single-use link token (invite or reset). Returns the raw token for the email; only its hash is stored. */
export async function newAuthToken(userId: string, kind: "invite" | "reset", hours: number) {
  await prisma.authToken.deleteMany({ where: { userId, kind, usedAt: null } }); // only the newest link works
  const token = randomBytes(32).toString("base64url");
  await prisma.authToken.create({ data: { id: sha(token), userId, kind, expiresAt: new Date(Date.now() + hours * 3600_000) } });
  return token;
}
/** Valid unused token → its row (not yet consumed). */
export async function peekAuthToken(token: string) {
  if (!/^[\w-]{20,100}$/.test(token)) return null;
  const t = await prisma.authToken.findUnique({ where: { id: sha(token) } });
  return t && !t.usedAt && t.expiresAt > new Date() ? t : null;
}
export const consumeAuthToken = (id: string) => prisma.authToken.update({ where: { id }, data: { usedAt: new Date() } });

/** Reject cross-site POSTs: JSON body required (forms cannot send it) and Origin, when present, must match Host. */
export function sameOrigin(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return false;
  const o = req.headers.get("origin");
  if (!o) return true;
  try { return new URL(o).host === req.headers.get("host"); } catch { return false; }
}

/** File uploads are multipart, so they cannot use the JSON check: require an Origin header from this host. */
export function sameOriginUpload(req: Request) {
  const o = req.headers.get("origin");
  if (!o) return false;
  try { return new URL(o).host === req.headers.get("host"); } catch { return false; }
}

// Rate limits: shared in Redis across server instances; in-process fallback without Redis.
const hits = new Map<string, number[]>();
async function limited(key: string, max: number, windowMs: number) {
  const shared = await hitCount(key, windowMs);
  if (shared !== null) return shared > max;
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) hits.clear();
  return list.length > max;
}
/** Per client IP. */
export const rateLimited = (req: Request, bucket: string, max: number, windowMs: number) => limited(`${bucket}:${clientIp(req.headers)}`, max, windowMs);
/** Per account (e.g. login or reset attempts for one email), whatever the IP. */
export const rateLimitedKey = (bucket: string, key: string, max: number, windowMs: number) => limited(`${bucket}:k:${sha(key.toLowerCase())}`, max, windowMs);
