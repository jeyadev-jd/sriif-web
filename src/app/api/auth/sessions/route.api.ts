// Sign out of all other devices.
import { json } from "@/server/auth-flow";
import { currentUser } from "@/server/auth";
import { revokeSessions, sameOrigin } from "@/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const u = await currentUser();
  if (!u) return json({ error: "Please log in." }, 401);
  await revokeSessions(u.id, true);
  return json({ ok: true });
}
