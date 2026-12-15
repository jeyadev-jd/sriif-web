// Two-step verification with an authenticator app (QR code). Setup → confirm with a code → backup codes.
import { authRow, json } from "@/server/auth-flow";
import { currentUser } from "@/server/auth";
import { verifyPassword } from "@/server/passwords";
import { prisma } from "@/server/prisma";
import { rateLimitedKey, sameOrigin } from "@/server/session";
import { newBackupCodes, newTotpSecret, otpauthUri, verifyTotp } from "@/server/totp";

export async function GET() {
  const u = await currentUser();
  if (!u) return json({ error: "Please log in." }, 401);
  const a = await authRow(u.id);
  return json({ enabled: a.totpEnabled, backupLeft: Array.isArray(a.backupCodes) ? a.backupCodes.length : 0, hasPassword: !!a.passwordHash });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Please log in." }, 401);
  if (await rateLimitedKey("2fa", u.id, 15, 15 * 60_000)) return json({ error: "Too many attempts. Try again later." }, 429);
  const { action, code, password } = (await req.json().catch(() => ({}))) as { action?: string; code?: string; password?: string };
  const a = await authRow(u.id);
  if (action === "setup") {
    if (a.totpEnabled) return json({ error: "Two-step verification is already on." }, 409);
    const secret = newTotpSecret();
    await prisma.userAuth.update({ where: { userId: u.id }, data: { totpSecret: secret } });
    return json({ otpauth: otpauthUri(secret, u.email), secret });
  }
  if (action === "enable") {
    if (a.totpEnabled || !a.totpSecret) return json({ error: "Start the setup first." }, 409);
    if (!verifyTotp(a.totpSecret, String(code ?? ""))) return json({ error: "That code is not right. Check the time on your phone and try again." }, 401);
    const { codes, hashes } = newBackupCodes();
    await prisma.userAuth.update({ where: { userId: u.id }, data: { totpEnabled: true, backupCodes: hashes } });
    return json({ ok: true, backupCodes: codes });
  }
  if (action === "disable" || action === "backup") {
    if (!a.totpEnabled || !a.totpSecret) return json({ error: "Two-step verification is off." }, 409);
    if (!(await verifyPassword(String(password ?? ""), a.passwordHash)) || !verifyTotp(a.totpSecret, String(code ?? ""))) return json({ error: "Password or code is wrong." }, 401);
    if (action === "disable") { await prisma.userAuth.update({ where: { userId: u.id }, data: { totpEnabled: false, totpSecret: null, backupCodes: [] } }); return json({ ok: true }); }
    const { codes, hashes } = newBackupCodes();
    await prisma.userAuth.update({ where: { userId: u.id }, data: { backupCodes: hashes } });
    return json({ ok: true, backupCodes: codes });
  }
  return json({ error: "Unknown action." }, 400);
}
