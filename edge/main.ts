// Supabase Edge Function entry: runs the portal's Next.js API route handlers without Next.js.
// Only the Cloudflare Pages proxy (functions/api/[[path]].ts) may call it: it must send PROXY_SECRET.
import { timingSafeEqual } from "node:crypto";
import { newCtx, reqStore } from "./next-headers-shim";
import { routes } from "./routes.gen";

function match(path: string[]) {
  for (const r of routes) {
    if (r.segs.length !== path.length) continue;
    const params: Record<string, string> = {};
    if (r.segs.every((s, i) => (s.startsWith("[") ? ((params[s.slice(1, -1)] = decodeURIComponent(path[i])), true) : s === path[i]))) return { r, params };
  }
  return null;
}

function okSecret(got: string | null) {
  const want = Buffer.from(process.env.PROXY_SECRET ?? ""), g = Buffer.from(got ?? "");
  return want.length >= 16 && g.length === want.length && timingSafeEqual(g, want);
}

export async function handle(req: Request): Promise<Response> {
  if (!okSecret(req.headers.get("x-proxy-secret"))) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const i = url.pathname.indexOf("/api/");
  const path = (i >= 0 ? url.pathname.slice(i + 5) : "").split("/").filter(Boolean);
  // Present the request as the browser sent it to the public site (same-origin checks, client IP for rate limits).
  const h = new Headers(req.headers);
  const origin = h.get("x-public-origin") ?? url.origin;
  h.set("x-forwarded-for", h.get("x-client-ip") ?? "unknown");
  h.set("host", new URL(origin).host);
  h.delete("x-proxy-secret");
  const pub = new Request(origin + "/api/" + path.join("/") + url.search, { method: req.method, headers: h, body: req.body, duplex: "half" } as RequestInit);
  const m = match(path);
  if (!m) return Response.json({ error: "Not found" }, { status: 404 });
  const fn = m.r.mod[req.method] as ((r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>) | undefined;
  if (typeof fn !== "function") return new Response("Method Not Allowed", { status: 405 });
  const c = newCtx(pub);
  return reqStore.run(c, async () => {
    let res: Response;
    try { res = await fn(pub, { params: Promise.resolve(m.params) }); }
    catch (e) { console.error(e); res = Response.json({ error: "Server error" }, { status: 500 }); }
    if (!c.out.length) return res;
    const out = new Response(res.body, res);
    c.out.forEach((v) => out.headers.append("set-cookie", v));
    return out;
  });
}

(globalThis as unknown as { Deno: { serve(h: (r: Request) => Promise<Response>): void } }).Deno.serve(handle);
