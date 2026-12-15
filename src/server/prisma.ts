import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const make = (max: number) => new PrismaClient({ adapter: new PrismaPg({
  // SUPABASE_DB_URL is provided automatically inside Supabase Edge Functions.
  connectionString: process.env.DATABASE_URL || process.env.SUPABASE_DB_URL!,
  // Small pool: Supabase's pooler (Supavisor) multiplexes connections; free tier allows few direct ones.
  max,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
}) });

// Cloudflare Workers cannot reuse a socket opened by another request, so there each request gets its own
// client (keyed by its ExecutionContext). Node (dev, Docker) keeps one client per process.
const onWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const perRequest = new WeakMap<object, PrismaClient>();
const g = globalThis as unknown as { prisma?: PrismaClient };

function client(): PrismaClient {
  if (onWorkers) {
    const key = (globalThis as unknown as Record<symbol, { ctx?: object } | undefined>)[Symbol.for("__cloudflare-context__")]?.ctx;
    if (key) {
      let c = perRequest.get(key);
      if (!c) { c = make(1); perRequest.set(key, c); }
      return c;
    }
    return make(1);
  }
  return (g.prisma ??= make(Number(process.env.DB_POOL_MAX ?? 5)));
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const c = client();
    const v = Reflect.get(c, prop, c);
    return typeof v === "function" ? v.bind(c) : v;
  },
});
