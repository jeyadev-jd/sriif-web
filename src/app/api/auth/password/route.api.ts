// Change password while signed in. Ends all other sessions.
import { passwordProblems } from "@/lib/password-policy";
import { authRow, json } from "@/server/auth-flow";
import { currentUser } from "@/server/auth";
import { hashPassword, verifyPassword } from "@/server/passwords";
import { prisma } from "@/server/prisma";
import { rateLimitedKey, revokeSessions, sameOrigin } from "@/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Please log in." }, 401);
  if (await rateLimitedKey("pwchange", u.id, 10, 15 * 60_000)) return json({ error: "Too many attempts. Try again later." }, 429);
  const { current, next } = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
  const auth = await authRow(u.id);
  if (!(await verifyPassword(String(current ?? ""), auth.passwordHash))) return json({ error: "Current password is wrong." }, 401);
  const problems = passwordProblems(String(next ?? ""), u.email);
  if (problems.length) return json({ error: `New password: ${problems.join(", ")}.` }, 422);
  await prisma.userAuth.update({ where: { userId: u.id }, data: { passwordHash: await hashPassword(String(next)), passwordChangedAt: new Date() } });
  await revokeSessions(u.id, true);
  return json({ ok: true });
}
