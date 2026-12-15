// Admins manage logins: list users with password / two-step status, invite (email with a set-password link,
// valid 72 hours), resend, reset two-step verification, activate or deactivate.
import { randomUUID } from "node:crypto";
import { EMAIL } from "@/lib/forms";
import { json } from "@/server/auth-flow";
import { currentUser } from "@/server/auth";
import { baseUrl, mailReady, sendMail } from "@/server/mail";
import { prisma } from "@/server/prisma";
import { clearDbCache } from "@/server/redis";
import { newAuthToken, revokeSessions, sameOrigin } from "@/server/session";

const ROLES = ["admin", "accountant", "startup"] as const;

export async function GET() {
  const me = await currentUser();
  if (me?.role !== "admin") return json({ error: "Only SRIIF admins can manage logins." }, 403);
  const [users, auths, sessions] = await Promise.all([
    prisma.user.findMany({ where: { role: { not: "mentor" } }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
    prisma.userAuth.findMany({ select: { userId: true, passwordHash: true, totpEnabled: true, lockedUntil: true } }),
    prisma.session.groupBy({ by: ["userId"], where: { expiresAt: { gt: new Date() } }, _count: true }),
  ]);
  const a = new Map(auths.map((x) => [x.userId, x])), s = new Map(sessions.map((x) => [x.userId, x._count]));
  return json({ mailReady: mailReady(), users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, startupId: u.startupId, designation: u.designation,
    hasPassword: !!a.get(u.id)?.passwordHash, twoStep: !!a.get(u.id)?.totpEnabled, locked: !!(a.get(u.id)?.lockedUntil && a.get(u.id)!.lockedUntil! > new Date()), sessions: s.get(u.id) ?? 0 })) });
}

async function sendInvite(u: { id: string; name: string; email: string; role: string }, by: string) {
  const token = await newAuthToken(u.id, "invite", 72);
  const what = u.role === "admin" ? "an SRIIF Portal administrator" : u.role === "accountant" ? "SRIIF accounts staff" : "your startup team on the SRIIF Portal";
  await sendMail(u.email, "Your SRIIF Portal invitation", "You're invited to the SRIIF Portal", [`Hello ${u.name},`, `${by} has added you as ${what}.`, "Set your password with the link below. It works once and expires in 72 hours."], { label: "Set your password", url: `${baseUrl()}/set-password?token=${token}` });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const me = await currentUser();
  if (me?.role !== "admin") return json({ error: "Only SRIIF admins can manage logins." }, 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; userId?: string; name?: string; email?: string; role?: string; startupId?: string; designation?: string; active?: boolean };

  if (b.action === "invite") {
    const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200), name = String(b.name ?? "").trim().slice(0, 120);
    const role = ROLES.includes(b.role as (typeof ROLES)[number]) ? (b.role as (typeof ROLES)[number]) : null;
    if (!EMAIL.test(email) || !name || !role) return json({ error: "Enter a name, a valid email and a role." }, 422);
    let startupId: string | null = null;
    if (role === "startup") {
      startupId = String(b.startupId ?? "");
      if (!(await prisma.startup.findUnique({ where: { id: startupId }, select: { id: true } }))) return json({ error: "Choose the startup." }, 422);
    }
    let u = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (u && u.role !== role) return json({ error: `This email already belongs to a ${u.role} account.` }, 409);
    if (!u) u = await prisma.user.create({ data: { id: randomUUID(), name, email, role, startupId, designation: String(b.designation ?? "").slice(0, 120), active: true } });
    else if (!u.active) u = await prisma.user.update({ where: { id: u.id }, data: { active: true } });
    await clearDbCache();
    try { await sendInvite(u, me.name); } catch (e) { return json({ ok: true, warning: `Account saved, but the email could not be sent: ${(e as Error).message}` }); }
    await prisma.auditEntry.create({ data: { at: new Date().toISOString().slice(0, 16).replace("T", " "), by: me.name, action: `Invited ${email} as ${role}` } }).catch(() => null);
    return json({ ok: true });
  }

  const u = b.userId ? await prisma.user.findUnique({ where: { id: String(b.userId) } }) : null;
  if (!u) return json({ error: "User not found." }, 404);
  if (b.action === "resend") { try { await sendInvite(u, me.name); return json({ ok: true }); } catch (e) { return json({ error: (e as Error).message }, 502); } }
  if (b.action === "reset2fa") {
    await prisma.userAuth.upsert({ where: { userId: u.id }, create: { userId: u.id }, update: { totpEnabled: false, totpSecret: null, backupCodes: [] } });
    await prisma.auditEntry.create({ data: { at: new Date().toISOString().slice(0, 16).replace("T", " "), by: me.name, action: `Reset two-step verification for ${u.email}` } }).catch(() => null);
    return json({ ok: true });
  }
  if (b.action === "setActive") {
    if (u.id === me.id) return json({ error: "You cannot deactivate your own account." }, 409);
    if (u.role === "admin" && b.active === false && (await prisma.user.count({ where: { role: "admin", active: true } })) <= 1) return json({ error: "Keep at least one active admin." }, 409);
    await prisma.user.update({ where: { id: u.id }, data: { active: !!b.active } });
    if (!b.active) await revokeSessions(u.id);
    await clearDbCache();
    return json({ ok: true });
  }
  return json({ error: "Unknown action." }, 400);
}
