"use client";

// Users & access: who can log in, password and two-step status, invitations by email, two-step resets, deactivation.
import { MailPlus, RefreshCw, Search, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Button, Card, cx, Field, Modal, PageTitle } from "@/components/ui";
import { useStore } from "@/lib/store";

type Row = { id: string; name: string; email: string; role: string; active: boolean; startupId: string | null; designation: string; hasPassword: boolean; twoStep: boolean; locked: boolean; sessions: number };
const ROLE: Record<string, string> = { admin: "Admin", accountant: "Accountant", startup: "Startup" };

export default function UsersPage() {
  const { db, user } = useStore();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [mailReady, setMailReady] = useState(true);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("All");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const load = () => fetch("/api/admin/users", { cache: "no-store" }).then((r) => r.json()).then((j) => { setRows(j.users ?? []); setMailReady(!!j.mailReady); });
  useEffect(() => { void load(); }, []);
  const act = async (body: object, ok: string) => {
    setMsg("");
    const r = await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? (j.warning ?? ok) : j.error ?? "Failed."); void load(); return r.ok;
  };
  const startupName = (id: string | null) => db.startups.find((s) => s.id === id)?.name ?? "";
  const shown = (rows ?? []).filter((r) => (role === "All" || r.role === role) && `${r.name} ${r.email} ${startupName(r.startupId)}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageTitle title="Users & access" sub="Admins, accounts staff and startup users. Invitations are emailed with a link to set a password." action={<Button onClick={() => setOpen(true)}><MailPlus size={16} aria-hidden />Invite user</Button>} />
      {!mailReady && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Email is not configured on the server, so invitations cannot be sent.</p>}
      {msg && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm" role="status">{msg}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-60 flex-1"><span className="sr-only">Search</span><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden /><input className="field pl-9" placeholder="Search name, email or startup" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {["All", "admin", "accountant", "startup"].map((r) => <button key={r} onClick={() => setRole(r)} aria-pressed={role === r} className={cx("min-h-10 rounded-full px-4 text-sm ring-1", role === r ? "bg-brand text-white ring-brand" : "bg-white ring-slate-200")}>{r === "All" ? "All" : ROLE[r]}</button>)}
      </div>
      <Card>
        {!rows ? <p className="text-sm text-slate-500">Loading…</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-sm">
            <thead className="text-left text-xs text-slate-500"><tr>{["Name", "Role", "Login", "Two-step", "Sessions", ""].map((h) => <th key={h} className="px-2 py-2 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{shown.map((r) => (
              <tr key={r.id} className={cx(!r.active && "opacity-60")}>
                <td className="px-2 py-2"><b>{r.name}</b>{r.id === user?.id && <span className="ml-1 text-xs text-slate-400">(you)</span>}<span className="block text-xs text-slate-500">{r.email}{r.startupId && ` · ${startupName(r.startupId)}`}</span></td>
                <td className="px-2 py-2">{ROLE[r.role] ?? r.role}</td>
                <td className="px-2 py-2">{!r.active ? <Badge tone="slate">Deactivated</Badge> : r.locked ? <Badge tone="red">Locked</Badge> : r.hasPassword ? <Badge tone="green">Password set</Badge> : <Badge tone="amber">Invited</Badge>}</td>
                <td className="px-2 py-2">{r.twoStep ? <Badge tone="green">On</Badge> : <Badge tone="slate">Off</Badge>}</td>
                <td className="px-2 py-2 text-xs">{r.sessions}</td>
                <td className="px-2 py-2"><span className="flex flex-wrap justify-end gap-1">
                  {r.active && <Button size="sm" variant="outline" onClick={() => act({ action: "resend", userId: r.id }, `Invitation sent to ${r.email}.`)}><RefreshCw size={13} aria-hidden />{r.hasPassword ? "Send reset link" : "Resend invite"}</Button>}
                  {r.twoStep && <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Reset two-step verification for ${r.name}? They will set it up again.`)) void act({ action: "reset2fa", userId: r.id }, "Two-step verification reset."); }}><ShieldOff size={13} aria-hidden />Reset two-step</Button>}
                  {r.id !== user?.id && (r.active
                    ? <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Deactivate ${r.name}? They will be signed out and cannot log in.`)) void act({ action: "setActive", userId: r.id, active: false }, "Deactivated."); }}><UserX size={13} aria-hidden />Deactivate</Button>
                    : <Button size="sm" variant="outline" onClick={() => act({ action: "setActive", userId: r.id, active: true }, "Activated.")}><UserCheck size={13} aria-hidden />Activate</Button>)}
                </span></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </Card>
      <InviteModal open={open} onClose={() => setOpen(false)} startups={db.startups.map((s) => ({ id: s.id, name: s.name }))} onInvite={async (b) => { const ok = await act({ action: "invite", ...b }, `Invitation sent to ${b.email}.`); if (ok) setOpen(false); }} />
    </>
  );
}

function InviteModal({ open, onClose, startups, onInvite }: { open: boolean; onClose: () => void; startups: { id: string; name: string }[]; onInvite: (b: { name: string; email: string; role: string; startupId?: string; designation: string }) => void }) {
  const [f, setF] = useState({ name: "", email: "", role: "admin", startupId: "", designation: "" });
  return (
    <Modal open={open} onClose={onClose} title="Invite a user">
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onInvite({ ...f, startupId: f.role === "startup" ? f.startupId : undefined }); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><input className="field" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email"><input className="field" type="email" required maxLength={200} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Role"><select className="field" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="admin">Admin (full access)</option><option value="accountant">Accountant (billing only)</option><option value="startup">Startup user</option></select></Field>
          {f.role === "startup" ? <Field label="Startup"><select className="field" required value={f.startupId} onChange={(e) => setF({ ...f, startupId: e.target.value })}><option value="">Choose…</option>{startups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            : <Field label="Designation (optional)"><input className="field" maxLength={120} value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></Field>}
        </div>
        <p className="text-xs text-slate-500">They receive an email with a link to set their password (valid 72 hours). Admins have full access to the portal.</p>
        <Button type="submit">Send invitation</Button>
      </form>
    </Modal>
  );
}
