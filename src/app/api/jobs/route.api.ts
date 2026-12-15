import { timingSafeEqual } from "node:crypto";
import { runDueJobs } from "@/server/jobs";

// Cloudflare Cron Trigger (cf-worker.ts) calls this every minute; Node servers use instrumentation.ts instead.
export async function POST(req: Request) {
  const want = Buffer.from(process.env.CRON_SECRET ?? "");
  const got = Buffer.from(req.headers.get("x-cron-secret") ?? "");
  if (want.length < 16 || got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Forbidden", { status: 403 });
  await runDueJobs();
  return Response.json({ ok: true });
}
