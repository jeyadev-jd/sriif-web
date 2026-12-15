// Stand-in for next/headers when the API runs outside Next.js (Supabase Edge Function).
// Each request runs inside reqStore.run(); cookies set during the request are copied onto the response.
import { AsyncLocalStorage } from "node:async_hooks";

type Ctx = { req: Request; jar: Map<string, string>; out: string[] };
export const reqStore = new AsyncLocalStorage<Ctx>();
const ctx = () => { const c = reqStore.getStore(); if (!c) throw new Error("no request context"); return c; };

export function newCtx(req: Request): Ctx {
  const jar = new Map<string, string>();
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) jar.set(part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim()));
  }
  return { req, jar, out: [] };
}

type Opts = { httpOnly?: boolean; sameSite?: string; secure?: boolean; path?: string; maxAge?: number };
export async function headers() { return ctx().req.headers; }
export async function cookies() {
  const c = ctx();
  return {
    get: (name: string) => (c.jar.has(name) ? { name, value: c.jar.get(name)! } : undefined),
    set(name: string, value: string, o: Opts = {}) {
      c.jar.set(name, value);
      c.out.push([`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? "/"}`, o.maxAge !== undefined ? `Max-Age=${o.maxAge}` : "",
        o.httpOnly ? "HttpOnly" : "", o.secure ? "Secure" : "", o.sameSite ? `SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}` : ""].filter(Boolean).join("; "));
    },
    delete(name: string) { c.jar.delete(name); c.out.push(`${name}=; Path=/; Max-Age=0`); },
  };
}
