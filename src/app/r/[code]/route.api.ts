// Short links: /r/<code>?via=wa → the form/event page. Counts clicks per channel for Analytics.
import { getFormByShort, patchForm } from "@/server/forms";
import { rateLimited } from "@/server/session";
import { serialWrite } from "@/server/write-queue";

const CHANNELS = new Set(["wa", "li", "x", "fb", "tg", "email", "qr", "chat", "notice", "web", "copy"]);

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.replace(/[^a-z0-9]/gi, "").slice(0, 12);
  const f = code ? await getFormByShort(code) : null;
  const to = new URL(f ? `/e?s=${f.slug}` : "/e", req.url);
  // One counted click per visitor per form per day (a cookie), so reloading cannot inflate analytics.
  const seen = f ? (req.headers.get("cookie") ?? "").includes(`sriif_r_${f.short}=1`) : true;
  if (f && !seen && !(await rateLimited(req, "short", 30, 60_000))) {
    const via = new URL(req.url).searchParams.get("via") ?? "";
    const k = CHANNELS.has(via) ? via : "direct";
    void serialWrite(() => patchForm(f.id, (d) => { d.clicks[k] = (d.clicks[k] ?? 0) + 1; }));
  }
  const res = new Response(null, { status: 302, headers: { Location: to.toString() } });
  if (f && !seen) res.headers.append("Set-Cookie", `sriif_r_${f.short}=1; Max-Age=86400; Path=/r; HttpOnly; SameSite=Lax`);
  return res;
}
