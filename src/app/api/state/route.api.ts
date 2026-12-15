import { createHash } from "node:crypto";
import { nowStamp } from "@/lib/store-utils";
import { type Delta, expandDelta } from "@/lib/delta";
import type { DB } from "@/lib/types";
import { currentUser } from "@/server/auth";
import { cachedDb, loadDb, persist } from "@/server/data";
import { prisma } from "@/server/prisma";
import { cacheAfterWrite } from "@/server/redis";
import { serialWrite } from "@/server/write-queue";
import { rateLimited, sameOrigin } from "@/server/session";
import { apply, scope } from "@/server/sync";


export async function GET(req: Request) {
  const user = await currentUser();
  const db = await cachedDb();
  // Fingerprint of exactly what this user may see: an unchanged state is answered with 304 and no body.
  const body = JSON.stringify({ userId: user?.id ?? null, db: scope(db, user) });
  const etag = `"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: etag, Vary: "Cookie" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Cross-site request blocked." }, { status: 403 });
  let body: { base?: DB; next?: DB } | Delta;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const isDelta = (body as Delta).v === 2;
  if (!body.base || !body.next) return Response.json({ error: "base and next are required." }, { status: 400 });
  const user = await currentUser();
  // Visitors can only send website forms: 5 per 10 minutes per IP.
  if (!user && await rateLimited(req, "public", 5, 10 * 60_000)) return Response.json({ error: "Too many messages. Try again later." }, { status: 429 });
  const run = serialWrite(async () => {
    {
      // Writes always start from Postgres, never from the cache.
      const cur = await loadDb();
      // Files a startup may attach: only its own uploads.
      const owned = user?.role === "startup" && user.startupId ? new Set((await prisma.storedFile.findMany({ where: { startupId: user.startupId }, select: { id: true } })).map((f) => f.id)) : new Set<string>();
      // A delta carries only what changed; unchanged sections are filled from the current state on both sides.
      const { base, next } = isDelta ? expandDelta(body as Delta, cur) : { base: body.base as DB, next: body.next as DB };
      const merged = apply(cur, base, next, user, nowStamp(), owned);
      await persist(cur, merged);
      // The merged state is exactly what was written, so it is served and cached without reading Postgres again.
      await cacheAfterWrite(JSON.stringify(merged));
      return scope(merged, user);
    }
  });
  try {
    return Response.json({ userId: user?.id ?? null, db: await run }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/state] save failed", e);
    return Response.json({ error: "Could not save. Try again." }, { status: 500 });
  }
}
