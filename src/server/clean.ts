// Server-side cleaning of records a startup sends for its own profile: only known fields, bounded text,
// finite numbers in range, enum values, and links that cannot run script (http(s) or site-relative only).
import { safeUrl } from "@/lib/safe-url";
import type { Award, FundingEntry, ProgressReport, Startup } from "@/lib/types";

const s = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const n = (v: unknown, min: number, max: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : 0; };
const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export { safeUrl };

export const cleanAward = (x: Partial<Award>): Award => ({
  id: s(x.id, 40),
  kind: pick(x.kind, ["Award", "Achievement", "Media", "Association"] as const, "Award"),
  title: s(x.title, 200), org: s(x.org, 200), year: s(x.year, 10), category: s(x.category, 100),
  ...(x.link ? { link: safeUrl(x.link) } : {}),
});

export const cleanFunding = (x: Partial<FundingEntry>, proofId?: string): FundingEntry => ({
  id: s(x.id, 40),
  amount: n(x.amount, 0, 1e12),
  currency: pick(x.currency, ["INR", "USD"] as const, "INR"),
  type: pick(x.type, ["Grant", "Angel", "VC", "Debt", "CSR", "Bootstrapped"] as const, "Grant"),
  source: s(x.source, 200),
  date: DATE.test(String(x.date)) ? String(x.date) : "",
  round: pick(x.round, ["Pre-seed", "Seed", "Series A", "Series B+", "Not applicable"] as const, "Not applicable"),
  ...(x.proof ? { proof: s(x.proof, 200) } : {}),
  ...(proofId ? { proofId } : {}),
});

export const cleanReport = (x: Partial<ProgressReport>): Omit<ProgressReport, "custom"> => ({
  id: s(x.id, 40), period: s(x.period, 40), milestones: s(x.milestones, 4000),
  users: n(x.users, 0, 1e9), revenue: n(x.revenue, 0, 1e12), pilots: n(x.pilots, 0, 1e6), partnerships: n(x.partnerships, 0, 1e6),
  challenges: s(x.challenges, 4000), support: s(x.support, 4000),
  submittedOn: DATE.test(String(x.submittedOn)) ? String(x.submittedOn) : "", submittedBy: s(x.submittedBy, 120),
});

/** Profile links of a startup, whoever edited them. */
export function cleanStartupLinks(st: Startup) {
  if (st.website) st.website = safeUrl(st.website);
  if (st.linkedin) st.linkedin = safeUrl(st.linkedin);
  st.awards = (st.awards ?? []).map((a) => (a.link ? { ...a, link: safeUrl(a.link) } : a));
}
