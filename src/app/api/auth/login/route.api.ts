// Email + password login, with the two-step code when the account has it switched on.
// Failed attempts lock the account for 15 minutes after 5 tries; limits apply per IP and per email.
import { findLoginUser, authRow, json } from "@/server/auth-flow";
import { hashPassword, verifyPassword } from "@/server/passwords";
import { prisma } from "@/server/prisma";
import { rateLimited, rateLimitedKey, sameOrigin, setSession } from "@/server/session";
import { consumeBackupCode, verifyTotp } from "@/server/totp";

const WRONG = "Wrong email or password.";
let dummyHash: Promise<string> | null = null; // equalises timing for unknown emails
const lockFor15 = () => new Date(Date.now() + 15 * 60_000);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const { email, password, code } = (await req.json().catch(() => ({}))) as { email?: string; password?: string; code?: string };
  const e = String(email ?? "").trim().toLowerCase().slice(0, 200), pw = String(password ?? "").slice(0, 200);
  if (!e || !pw) return json({ error: "Enter your email and password." }, 400);
  if (await rateLimited(req, "login", 30, 15 * 60_000) || await rateLimitedKey("login", e, 15, 15 * 60_000)) return json({ error: "Too many attempts. Try again in 15 minutes." }, 429);

  const user = await findLoginUser(e);
  if (!user) { await verifyPassword(pw, await (dummyHash ??= hashPassword("timing-equaliser-1"))); return json({ error: WRONG }, 401); }
  const auth = await authRow(user.id);
  if (auth.lockedUntil && auth.lockedUntil > new Date()) return json({ error: "This account is locked for 15 minutes after several failed attempts." }, 423);
  if (!(await verifyPassword(pw, auth.passwordHash))) {
    const failed = auth.failedLogins + 1;
    await prisma.userAuth.update({ where: { userId: user.id }, data: failed >= 5 ? { failedLogins: 0, lockedUntil: lockFor15() } : { failedLogins: failed } });
    return json({ error: auth.passwordHash ? WRONG : "No password is set for this account yet. Use the invitation email, or Forgot password." }, 401);
  }
  if (auth.totpEnabled && auth.totpSecret) {
    const c = String(code ?? "").trim();
    if (!c) return json({ need2fa: true });
    let ok = verifyTotp(auth.totpSecret, c);
    if (!ok && Array.isArray(auth.backupCodes)) {
      const rest = consumeBackupCode(auth.backupCodes as string[], c);
      if (rest) { ok = true; await prisma.userAuth.update({ where: { userId: user.id }, data: { backupCodes: rest } }); }
    }
    if (!ok) {
      const failed = auth.failedLogins + 1;
      await prisma.userAuth.update({ where: { userId: user.id }, data: failed >= 5 ? { failedLogins: 0, lockedUntil: lockFor15() } : { failedLogins: failed } });
      return json({ error: "Wrong verification code.", need2fa: true }, 401);
    }
  }
  await prisma.userAuth.update({ where: { userId: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await setSession(user.id);
  return json({ ok: true, role: user.role });
}
