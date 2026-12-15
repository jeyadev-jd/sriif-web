// Bootstrap admin logins from the terminal (no email is sent): creates or activates the admin and prints a
// single-use set-password link valid for 72 hours.  Usage: npx tsx scripts/admin-invite.ts <email> "<Name>" [--link]
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "redis";
import { PrismaClient } from "../src/generated/prisma/client";

process.loadEnvFile?.(".env");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
async function main() {
const [email, name, flag] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { console.error("Usage: tsx scripts/admin-invite.ts <email> \"<Name>\" [--link]"); process.exit(1); }
const e = email.toLowerCase();
let u = await prisma.user.findFirst({ where: { email: { equals: e, mode: "insensitive" } } });
if (u && u.role !== "admin") u = await prisma.user.update({ where: { id: u.id }, data: { role: "admin", startupId: null, active: true } });
if (!u) u = await prisma.user.create({ data: { id: randomUUID(), name: name || e.split("@")[0], email: e, role: "admin", designation: "SRIIF Admin", active: true } });
else if (!u.active) u = await prisma.user.update({ where: { id: u.id }, data: { active: true } });
await prisma.userAuth.upsert({ where: { userId: u.id }, create: { userId: u.id }, update: {} });
console.log(`Admin ready: ${u.name} <${u.email}>`);
if (flag === "--link") {
  const token = randomBytes(32).toString("base64url");
  await prisma.authToken.deleteMany({ where: { userId: u.id, kind: "invite", usedAt: null } });
  await prisma.authToken.create({ data: { id: createHash("sha256").update(token).digest("hex"), userId: u.id, kind: "invite", expiresAt: new Date(Date.now() + 72 * 3600_000) } });
  console.log(`Set-password link (single use, 72 h): ${(process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "")}/set-password?token=${token}`);
}
// Drop the server's cached data snapshot so the new or changed account is visible immediately.
if (process.env.REDIS_URL) {
  const r = createClient({ url: process.env.REDIS_URL });
  await r.connect().then(() => r.multi().incr("sriif:db:version").del("sriif:db:snapshot").exec()).catch(() => null);
  await r.quit().catch(() => null);
}
await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
