// Delta saves give the same result as full saves; security fixes from the pentest stay fixed. Run: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expandDelta, makeDelta } from "@/lib/delta";
import { safeUrl } from "@/lib/safe-url";
import { seed } from "@/lib/seed";
import type { DB } from "@/lib/types";
import { cleanFunding } from "./clean";
import { apply, scope } from "./sync";

const now = "2026-12-03 10:00";
const admin = seed.users.find((u) => u.role === "admin")!;
const founder = seed.users.find((u) => u.role === "startup" && u.startupId === "s1")!;
const viaDelta = (cur: DB, base: DB, next: DB, u = admin) => { const e = expandDelta(makeDelta(base, next), cur); return apply(cur, e.base, e.next, u, now); };

describe("delta saves", () => {
  it("send only what changed", () => {
    const base = structuredClone(seed), next = structuredClone(base);
    next.messages.push({ id: "m-new", startupId: "s1", by: "x", role: "admin", text: "hi", at: now, read: false });
    const d = makeDelta(base, next);
    assert.deepEqual(Object.keys(d.next), ["messages"]);
    assert.equal(d.next.messages!.length, 1);
    assert.ok(JSON.stringify(d).length < JSON.stringify({ base, next }).length / 20);
  });
  it("give the same result as a full save for admin edits, removals and settings", () => {
    const cur = structuredClone(seed), next = structuredClone(cur);
    next.startups[1].name = "Renamed"; next.notices = next.notices.slice(1); next.cms.billing.dueDay = 7;
    next.audit.unshift({ at: now, by: admin.name, action: "Did things" });
    assert.deepEqual(viaDelta(cur, cur, next), apply(cur, cur, next, admin, now));
  });
  it("give the same result for a startup's own edits, and still block others", () => {
    const cur = structuredClone(seed), base = scope(cur, founder), next = structuredClone(base);
    next.startups.find((s) => s.id === "s1")!.oneLiner = "New pitch";
    next.startups.find((s) => s.id === "s1")!.status = "Graduated";
    const a = viaDelta(cur, base, next, founder), b = apply(cur, base, next, founder, now);
    assert.deepEqual(a, b);
    assert.equal(a.startups.find((s) => s.id === "s1")!.oneLiner, "New pitch");
    assert.notEqual(a.startups.find((s) => s.id === "s1")!.status, "Graduated");
  });
});

describe("pentest fixes", () => {
  it("links only allow http(s) or site paths", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x", " javascript:x"]) assert.equal(safeUrl(bad), "");
    for (const ok of ["https://sriif.in", "http://a.b/c?d=1", "/events"]) assert.equal(safeUrl(ok), ok);
  });
  it("a startup cannot store a script link in awards or its website", () => {
    const cur = structuredClone(seed), base = scope(cur, founder), next = structuredClone(base);
    const s = next.startups.find((x) => x.id === "s1")!;
    s.website = "javascript:alert(1)";
    s.awards = [...s.awards, { id: "a-x", kind: "Award", title: "t", org: "o", year: "2026", category: "c", link: "javascript:alert(1)" }];
    const out = apply(cur, base, next, founder, now).startups.find((x) => x.id === "s1")!;
    assert.ok(!/javascript:/i.test(out.website ?? ""));
    assert.ok(!out.awards.some((a) => /javascript:/i.test(a.link ?? "")));
  });
  it("funding records are bounded and typed; unknown fields are dropped", () => {
    const f = cleanFunding({ id: "f", amount: 1e18, currency: "BTC" as never, type: "Grant", source: "x".repeat(999), date: "soon", round: "Seed", evil: 1 } as never);
    assert.equal(f.amount, 1e12); assert.equal(f.currency, "INR"); assert.equal(f.source.length, 200); assert.equal(f.date, "");
    assert.ok(!("evil" in f));
  });
});
