import "server-only";
// Shared login helpers: user lookup, the auth row, and generic error responses.
import { prisma } from "./prisma";

export const findLoginUser = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email.trim().toLowerCase(), mode: "insensitive" }, active: true, role: { not: "mentor" } } });
export const authRow = async (userId: string) =>
  (await prisma.userAuth.findUnique({ where: { userId } })) ?? (await prisma.userAuth.create({ data: { userId } }));
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
