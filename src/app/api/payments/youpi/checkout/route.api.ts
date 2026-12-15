// Start an online payment for one of the logged-in startup's own dues through YouPI.
// The amount is the balance the server computes, never a number from the browser. YouPI returns its hosted
// checkout page; the bill is marked paid only by the signed webhook (see ../route.api.ts).
import { gatewayOn, orderIdFor, paidSoFar } from "@/lib/billing";
import { totalsFor } from "@/lib/gst";
import { currentUser } from "@/server/auth";
import { loadDb } from "@/server/data";
import { rateLimited, sameOrigin } from "@/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Cross-site request blocked." }, { status: 403 });
  const u = await currentUser();
  if (u?.role !== "startup" || !u.startupId) return Response.json({ error: "Please log in with your startup account." }, { status: 401 });
  if (await rateLimited(req, "youpi-checkout", 10, 10 * 60_000)) return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const { iid } = (await req.json().catch(() => ({}))) as { iid?: string };
  const db = await loadDb();
  const b = db.cms.billing;
  // The secret merchant key lives only in the server environment, never in settings or the browser.
  const merchantKey = process.env.YOUPI_MERCHANT_KEY ?? "";
  if (!gatewayOn(b) || merchantKey.length < 16) return Response.json({ error: "Online payment is not switched on." }, { status: 409 });
  const s = db.startups.find((x) => x.id === u.startupId);
  const i = s?.invoices.find((x) => x.id === String(iid ?? ""));
  if (!s || !i) return Response.json({ error: "Bill not found." }, { status: 404 });
  if (i.status !== "Due") return Response.json({ error: "This bill is no longer due." }, { status: 409 });
  const paise = Math.round((totalsFor(b, s, i).total - paidSoFar(i)) * 100);
  if (paise <= 0) return Response.json({ error: "Nothing left to pay on this bill." }, { status: 409 });

  const origin = new URL(req.url).origin;
  let r: Response;
  try {
    r = await fetch(`${b.gateway!.url}/api/v1/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Merchant-Id": b.gateway!.key, "X-Merchant-Key": merchantKey },
      body: JSON.stringify({ orderId: orderIdFor(s.id, i.id, paise), amount: (paise / 100).toFixed(2), currency: "INR", returnUrl: `${origin}/portal/invoices`, metadata: { startup: s.name.slice(0, 80), bill: (i.title || i.period).slice(0, 80) } }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return Response.json({ error: "The payment page is not reachable right now. Pay by UPI or bank transfer instead." }, { status: 502 });
  }
  const j = (await r.json().catch(() => ({}))) as { checkoutUrl?: string; error?: string; message?: string; code?: string };
  // YouPI accepts UPI payments only while its phone observer is online.
  if (j.code === "OBSERVERS_UNHEALTHY") return Response.json({ error: "Online payment is paused right now. Please pay by UPI or bank transfer below; it is the same payment.", fallback: true }, { status: 503 });
  if (!r.ok || !j.checkoutUrl || !/^https?:\/\//.test(j.checkoutUrl)) {
    console.error("[youpi checkout]", r.status, j.error ?? j.message);
    return Response.json({ error: j.message || j.error || "Could not start the online payment." }, { status: 502 });
  }
  return Response.json({ checkoutUrl: j.checkoutUrl });
}
