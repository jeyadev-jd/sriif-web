// Cloudflare Pages Function: forwards /api/* to the Supabase Edge Function that runs the portal backend.
// Env (Pages -> Settings -> Variables): API_ORIGIN = https://<project-ref>.supabase.co/functions/v1/api, PROXY_SECRET (secret).
type Env = { API_ORIGIN: string; PROXY_SECRET: string };

export const onRequest = async ({ request, env }: { request: Request; env: Env }) => {
  const url = new URL(request.url);
  const target = env.API_ORIGIN.replace(/\/$/, "") + url.pathname.replace(/^\/api/, "") + url.search;
  const h = new Headers(request.headers);
  h.set("x-proxy-secret", env.PROXY_SECRET);
  h.set("x-public-origin", url.origin);
  h.set("x-client-ip", request.headers.get("cf-connecting-ip") ?? "");
  ["x-forwarded-for", "x-real-ip", "authorization"].forEach((k) => h.delete(k));
  const res = await fetch(target, { method: request.method, headers: h, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
  const out = new Response(res.body, res);
  // Supabase adds its own CORS/runtime headers; the browser only talks to this origin.
  ["access-control-allow-origin", "x-served-by", "sb-gateway-version", "sb-project-ref"].forEach((k) => out.headers.delete(k));
  return out;
};
