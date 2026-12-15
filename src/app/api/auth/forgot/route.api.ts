// Forgot password: emails a reset link valid for 30 minutes. Same answer whether or not the email exists.
import { findLoginUser, json } from "@/server/auth-flow";
import { baseUrl, sendMail } from "@/server/mail";
import { newAuthToken, rateLimited, rateLimitedKey, sameOrigin } from "@/server/session";

const GENERIC = { ok: true, message: "If this email is registered, a reset link has been sent." };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Cross-site request blocked." }, 403);
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const e = String(email ?? "").trim().toLowerCase().slice(0, 200);
  if (!e) return json({ error: "Enter your email." }, 400);
  if (await rateLimited(req, "forgot", 10, 60 * 60_000) || await rateLimitedKey("forgot", e, 3, 60 * 60_000)) return json(GENERIC);
  const user = await findLoginUser(e);
  if (user) {
    const token = await newAuthToken(user.id, "reset", 0.5);
    sendMail(user.email, "Reset your SRIIF Portal password", "Reset your password", [`Hello ${user.name},`, "We received a request to reset your SRIIF Portal password. The link below works once and expires in 30 minutes."], { label: "Set a new password", url: `${baseUrl()}/set-password?token=${token}` })
      .catch((err) => console.error("[mail] reset failed", err?.message));
  }
  return json(GENERIC);
}
