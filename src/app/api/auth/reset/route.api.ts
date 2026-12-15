// Set a password from an invitation or reset link (GET checks the link; POST sets the password).
import { passwordProblems } from "@/lib/password-policy";
import { json } from "@/server/auth-flow";
import { hashPassword } from "@/server/passwords";
import { prisma } from "@/server/prisma";
import { peekAuthToken, rateLimited, revokeSessions, sameOrigin, setSession, consumeAuthToken } from "@/server/session";

export async function GET(req: Request) {
  if (await rateLimited(req, "reset-peek", 30, 15 * 60_000)) return json({ valid: false }, 429);
  const t = await peekAuthToken(new URL(req.url).searchParams.get("token") ?? "");
  const u = t ? await prisma.user.findUnique({ where: { id: t.userId } }) : null;
  return json(u && u.active ? { valid: true, kind: t!.kind, email: u.email, name: u.name } : { valid: false });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  if (await rateLimited(req, "reset", 10, 15 * 60_000)) return json({ error: "Too many attempts. Try again later." }, 429);
  const { token, password } = (await req.json().catch(() => ({}))) as { token?: string; password?: string };
  const t = await peekAuthToken(String(token ?? ""));
  const u = t ? await prisma.user.findUnique({ where: { id: t.userId } }) : null;
  if (!t || !u || !u.active) return json({ error: "This link is invalid or has expired. Ask for a new one." }, 400);
  const pw = String(password ?? "");
  const problems = passwordProblems(pw, u.email);
  if (problems.length) return json({ error: `Password: ${problems.join(", ")}.` }, 422);
  const passwordHash = await hashPassword(pw);
  await prisma.userAuth.upsert({ where: { userId: u.id }, create: { userId: u.id, passwordHash, passwordChangedAt: new Date() }, update: { passwordHash, passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } });
  await consumeAuthToken(t.id);
  await revokeSessions(u.id);
  const auth = await prisma.userAuth.findUnique({ where: { userId: u.id } });
  // With two-step verification on, the user logs in normally (code required) instead of being signed in here.
  if (!auth?.totpEnabled) await setSession(u.id);
  return json({ ok: true, signedIn: !auth?.totpEnabled, role: u.role });
}
