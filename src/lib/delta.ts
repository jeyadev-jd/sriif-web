// Save traffic: the browser sends only what changed since the last state it received, instead of the whole
// database twice. Lists keep only changed, added or removed records (by id); unchanged sections are left out.
// The server rebuilds full base/next pairs from it, so the access rules in sync.ts see the same changes.
import type { DB } from "./types";

export const ID_LISTS = ["startups", "users", "tickets", "requests", "notices", "blocks", "messages", "channels", "inquiries"] as const;
type IdList = (typeof ID_LISTS)[number];
export type Delta = { v: 2; base: Partial<DB>; next: Partial<DB> };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function makeDelta(base: DB, next: DB): Delta {
  const b: Partial<DB> = {}, n: Partial<DB> = {};
  for (const k of ID_LISTS) {
    const before = (base[k] ?? []) as { id: string }[], after = (next[k] ?? []) as { id: string }[];
    const bi = new Map(before.map((x) => [x.id, x])), ni = new Map(after.map((x) => [x.id, x]));
    const bs = before.filter((x) => !ni.has(x.id) || !same(x, ni.get(x.id)));
    const ns = after.filter((x) => !bi.has(x.id) || !same(x, bi.get(x.id)));
    if (bs.length || ns.length) { (b as Record<IdList, unknown>)[k] = bs; (n as Record<IdList, unknown>)[k] = ns; }
  }
  // Audit: only entries added in front since the base.
  const added = Math.max(0, (next.audit?.length ?? 0) - (base.audit?.length ?? 0));
  if (added) { b.audit = []; n.audit = next.audit.slice(0, added); }
  if (!same(base.cms, next.cms)) { b.cms = base.cms; n.cms = next.cms; }
  if (!same(base.facilities, next.facilities)) { b.facilities = base.facilities; n.facilities = next.facilities; }
  return { v: 2, base: b, next: n };
}

/** Full base/next for the server: unchanged lists become empty on both sides; cms and facilities come from `current`. */
export function expandDelta(d: Delta, current: Pick<DB, "cms" | "facilities">): { base: DB; next: DB } {
  const fill = (part: Partial<DB>): DB => {
    const o: Record<string, unknown> = {};
    for (const k of ID_LISTS) o[k] = Array.isArray(part[k]) ? part[k] : [];
    o.audit = Array.isArray(part.audit) ? part.audit : [];
    o.cms = part.cms ?? current.cms;
    o.facilities = part.facilities ?? current.facilities;
    return o as unknown as DB;
  };
  return { base: fill(d.base ?? {}), next: fill(d.next ?? {}) };
}
