"use client";

// Demo data store. Everything lives in the browser (localStorage) until a real backend exists.
//
// It is an external store read with useSyncExternalStore: while React hydrates prerendered HTML
// (including Suspense boundaries that hydrate late), components get the server snapshot (seed
// data, no user, no date), so the markup always matches; afterwards they switch to browser data.
import { makeDelta } from "./delta";
import { useSyncExternalStore, type ReactNode } from "react";
import { seed } from "./seed";
import { nowStamp } from "./store-utils";
import type { DB, Role, Startup, User } from "./types";

const KEY = "sriif-demo-v9"; // bump when the data shape or seed media changes
const SESSION = "sriif-session-v1";
/** NEXT_PUBLIC_API=1: data comes from the Postgres-backed API instead of browser storage. */
export const API = process.env.NEXT_PUBLIC_API === "1";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** Public preview (GitHub Pages): no server, so nobody can sign in and portal pages stay closed. */
export const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";
export const LIVE_LOGIN = "https://sriif-portal.pages.dev/login/";

type State = {
  ready: boolean;
  /** Today's ISO date, or "" during prerender (dates must not be read while prerendering). */
  day: string;
  db: DB;
  userId: string | null;
  /** Last save error from the server, shown in the portal. */
  error: string;
};

const SERVER: State = { ready: false, day: "", db: seed, userId: null, error: "" };
let state: State = SERVER;
let loaded = false;
const listeners = new Set<() => void>();

/** Fill fields that older saved data may lack. */
const withDefaults = (saved: Partial<DB>): DB => {
  const cms = { ...seed.cms, ...saved.cms };
  if (saved.cms?.billing) cms.billing = { ...seed.cms.billing, ...saved.cms.billing, bank: { ...seed.cms.billing.bank, ...saved.cms.billing.bank } };
  // Older saved data had fewer impact numbers: add the missing default cards so admins can edit them.
  if (saved.cms?.kpis) cms.kpis = [...saved.cms.kpis, ...seed.cms.kpis.filter((k) => !saved.cms!.kpis.some((x) => x.id === k.id))];
  return { ...seed, ...saved, channels: saved.channels ?? seed.channels, cms };
};

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  if (API) { void refresh(); return; }
  let db = seed;
  let userId: string | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) db = withDefaults(JSON.parse(raw) as Partial<DB>);
    userId = PREVIEW ? null : localStorage.getItem(SESSION);
    if (PREVIEW) localStorage.removeItem(SESSION);
  } catch {
    /* corrupted storage: keep seed */
  }
  state = { ...state, ready: true, day: today(), db, userId };
}

function set(next: Partial<State>) {
  const prevDb = state.db;
  state = { ...state, ...next };
  if (!API && state.db !== prevDb) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state.db));
    } catch {
      console.warn("Browser storage is full: large uploads are not saved in this demo.");
    }
  }
  listeners.forEach((l) => l());
}

// ── API mode: the server keeps the data; the browser holds the last state it received (base). ──
let base: DB = seed;
let dirty = false;
let flushing = false;

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${BASE_PATH}/api/${path}`, body === undefined ? { cache: "no-cache" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `Request failed (${r.status})`);
  return j as T;
}

async function refresh() {
  try {
    const r = await api<{ userId: string | null; db: DB }>("state");
    base = withDefaults(r.db);
    set({ ready: true, day: today(), db: base, userId: r.userId, error: "" });
  } catch (e) {
    set({ ready: true, day: today(), error: (e as Error).message });
  }
}

/** Send local edits; while a save is running, further edits are batched into the next one. */
async function flush() {
  if (flushing) return;
  flushing = true;
  while (dirty) {
    dirty = false;
    try {
      // Only the changes since the last saved state go to the server (see lib/delta.ts).
      const r = await api<{ userId: string | null; db: DB }>("state", makeDelta(base, state.db));
      base = withDefaults(r.db);
      if (!dirty) set({ db: base, userId: r.userId, error: "" });
    } catch (e) {
      set({ db: base, error: (e as Error).message }); // roll back to the last saved state
    }
  }
  flushing = false;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => {
  load();
  return state;
};
const getServerSnapshot = () => SERVER;

function update(fn: (d: DB) => void, auditAction?: string) {
  const next = structuredClone(state.db);
  fn(next);
  if (auditAction) {
    const by = state.db.users.find((u) => u.id === state.userId)?.name ?? "system";
    next.audit.unshift({ at: nowStamp(), by, action: auditAction });
  }
  set({ db: next });
  if (API) { dirty = true; void flush(); }
}

/** Email + password sign-in. Returns the user, { need2fa } when the authenticator code is needed, or an error. */
async function signIn(email: string, password: string, code?: string): Promise<User | { need2fa: true; error?: string } | string> {
  if (API) {
    const r = await fetch(`${BASE_PATH}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, code }) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; need2fa?: boolean; error?: string };
    if (j.need2fa) return { need2fa: true, error: j.error };
    if (!r.ok || !j.ok) return j.error ?? `Login failed (${r.status}).`;
    await refresh();
    return state.db.users.find((u) => u.id === state.userId) ?? "Login failed.";
  }
  if (PREVIEW) return `Portal login is only available on the live site: ${LIVE_LOGIN}`;
  // Local build without a server (development): there are no passwords, accounts are picked by email.
  return login(email) ?? "This email is not registered.";
}

/** Sends a password reset link. Always resolves with a neutral message unless the request itself failed. */
async function forgotPassword(email: string): Promise<string> {
  try { const r = await api<{ message?: string }>("auth/forgot", { email }); return r.message ?? "If this email is registered, a reset link has been sent."; }
  catch (e) { return (e as Error).message; }
}

function login(email: string) {
  if (PREVIEW) return null;
  const u = state.db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.active && x.role !== "mentor") ?? null;
  if (u) {
    localStorage.setItem(SESSION, u.id);
    set({ userId: u.id });
  }
  return u;
}

function logout() {
  if (API) { void api("auth/logout", {}).finally(refresh); set({ userId: null }); return; }
  localStorage.removeItem(SESSION);
  set({ userId: null });
}

const reset = () => { if (!API) set({ db: structuredClone(seed) }); };
const clearError = () => set({ error: "" });

/** Kept so the layout tree stays unchanged; the store itself is module-level. */
export function StoreProvider({ children }: { children: ReactNode }) {
  return children;
}

export function useStore() {
  const s = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const user = s.db.users.find((u) => u.id === s.userId && u.active && u.role !== "mentor") ?? null;
  return { ready: s.ready, day: s.day, db: s.db, user, error: s.error, login, logout, update, reset, signIn, forgotPassword, clearError };
}

/** The startup a page should show. Startup users are locked to their own startup. */
export function useStartup(id?: string): Startup | null {
  const { db, user } = useStore();
  const sid = user?.role === "startup" ? user.startupId : id;
  return db.startups.find((s) => s.id === sid) ?? null;
}

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : role === "accountant" ? "/accounts" : "/portal";
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const today = () => new Date().toISOString().slice(0, 10);
export { nowStamp };

/** Days from now until the given ISO date (negative = past). */
export function daysUntil(iso: string) {
  return (new Date(iso).getTime() - Date.now()) / 864e5;
}

export function inr(v: number) {
  return "₹" + Math.round(v).toLocaleString("en-IN");
}

// Fixed month names: Intl output differs between Node and browsers (e.g. "Sept" vs "Sep"),
// which would break hydration of prerendered pages.
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-10" → "10 Dec 2026" (year optional). Reads the ISO string directly, so no timezone shift. */
export function fmtDate(iso?: string, withYear = true) {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${withYear ? ` ${m[1]}` : ""}`;
}

export { invoiceTotals, totalsFor } from "./gst";

/** Events on or after today, soonest first. */
export function upcomingEvents<T extends { date: string }>(events: T[], day: string) {
  return events.filter((e) => e.date >= day).sort((a, b) => a.date.localeCompare(b.date));
}
