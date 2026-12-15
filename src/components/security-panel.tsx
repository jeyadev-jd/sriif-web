"use client";

// Account security for every role: change password, two-step verification with an authenticator app (QR code),
// backup codes, and signing out of other devices.
import { KeyRound, LogOut, ShieldCheck, ShieldOff } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { PasswordInput } from "./password-input";
import { Badge, Button, Card, Field, Modal } from "./ui";

const post = async (path: string, body: unknown) => {
  const r = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, ...(j as Record<string, unknown>) } as { ok: boolean; error?: string; otpauth?: string; secret?: string; backupCodes?: string[] };
};

export function SecurityModal({ open, onClose, email }: { open: boolean; onClose: () => void; email: string }) {
  const [st, setSt] = useState<{ enabled: boolean; backupLeft: number } | null>(null);
  const load = () => fetch("/api/auth/2fa", { cache: "no-store" }).then((r) => r.json()).then(setSt).catch(() => setSt(null));
  useEffect(() => { if (open) void load(); }, [open]);
  return (
    <Modal wide open={open} onClose={onClose} title="Security">
      <div className="grid gap-5">
        <TwoStep st={st} reload={load} />
        <ChangePassword email={email} />
        <Card title={<span className="flex items-center gap-2"><LogOut size={18} className="text-brand" aria-hidden />Other devices</span>}>
          <SignOutOthers />
        </Card>
      </div>
    </Modal>
  );
}

function TwoStep({ st, reload }: { st: { enabled: boolean; backupLeft: number } | null; reload: () => void }) {
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<"" | "disable" | "backup">("");
  const [err, setErr] = useState("");
  const start = async () => {
    setErr(""); const r = await post("2fa", { action: "setup" });
    if (!r.ok || !r.otpauth) return setErr(r.error ?? "Could not start setup.");
    setSetup({ qr: await QRCode.toDataURL(r.otpauth, { margin: 1, width: 220 }), secret: r.secret ?? "" });
  };
  const enable = async () => { setErr(""); const r = await post("2fa", { action: "enable", code }); if (!r.ok) return setErr(r.error ?? "Wrong code."); setCodes(r.backupCodes ?? []); setSetup(null); setCode(""); reload(); };
  const confirm = async () => { setErr(""); const r = await post("2fa", { action: mode, password: pw, code }); if (!r.ok) return setErr(r.error ?? "Password or code is wrong."); if (mode === "backup") setCodes(r.backupCodes ?? []); setMode(""); setPw(""); setCode(""); reload(); };
  return (
    <Card title={<span className="flex items-center gap-2"><ShieldCheck size={18} className="text-brand" aria-hidden />Two-step verification</span>} action={st && <Badge tone={st.enabled ? "green" : "amber"}>{st.enabled ? "On" : "Off"}</Badge>}>
      {codes && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        <p className="font-semibold text-amber-900">Save these backup codes now. Each works once if you lose your phone; they will not be shown again.</p>
        <ul className="mt-2 grid grid-cols-2 gap-1 font-mono sm:grid-cols-4">{codes.map((c) => <li key={c} className="rounded bg-white px-2 py-1 text-center">{c}</li>)}</ul>
        <div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}>Copy</Button><Button size="sm" variant="outline" onClick={() => setCodes(null)}>I have saved them</Button></div>
      </div>}
      {!st ? <p className="text-sm text-slate-500">Loading…</p> : !st.enabled ? (setup ? (
        <div className="grid items-start gap-4 sm:grid-cols-[auto_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated QR */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={200} height={200} className="rounded-lg border border-slate-200" />
          <div className="grid gap-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5 text-slate-700"><li>Open Google Authenticator, Microsoft Authenticator or Authy.</li><li>Add an account and scan this QR code.</li><li>Enter the 6-digit code it shows.</li></ol>
            <p className="text-xs text-slate-500">Can&apos;t scan? Enter this key: <span className="break-all font-mono text-slate-800">{setup.secret}</span></p>
            <Field label="6-digit code"><input className="field font-mono tracking-[0.3em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
            <div className="flex gap-2"><Button onClick={enable} disabled={code.length !== 6}>Turn on</Button><Button variant="ghost" onClick={() => setSetup(null)}>Cancel</Button></div>
          </div>
        </div>
      ) : <div className="text-sm"><p className="text-slate-600">Protect your account with a code from your phone at every login, in addition to your password.</p><Button className="mt-3" onClick={start}>Set up with an authenticator app</Button></div>)
        : mode ? (
          <div className="grid gap-3 text-sm sm:max-w-sm">
            <p className="text-slate-600">{mode === "disable" ? "Confirm to turn off two-step verification." : "Confirm to create new backup codes (old ones stop working)."}</p>
            <PasswordInput label="Password" value={pw} onChange={setPw} />
            <Field label="Code from your app"><input className="field font-mono tracking-[0.3em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
            <div className="flex gap-2"><Button variant={mode === "disable" ? "danger" : "primary"} onClick={confirm}>Confirm</Button><Button variant="ghost" onClick={() => setMode("")}>Cancel</Button></div>
          </div>
        ) : <div className="flex flex-wrap items-center gap-3 text-sm"><p className="flex-1 text-slate-600">Login asks for a code from your authenticator app. Backup codes left: <b>{st.backupLeft}</b></p>
          <Button size="sm" variant="outline" onClick={() => setMode("backup")}><KeyRound size={14} aria-hidden />New backup codes</Button>
          <Button size="sm" variant="outline" onClick={() => setMode("disable")}><ShieldOff size={14} aria-hidden />Turn off</Button></div>}
      {err && <p className="mt-2 text-sm text-red-600" role="alert">{err}</p>}
    </Card>
  );
}

function ChangePassword({ email }: { email: string }) {
  const [cur, setCur] = useState(""), [next, setNext] = useState(""), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  return (
    <Card title={<span className="flex items-center gap-2"><KeyRound size={18} className="text-brand" aria-hidden />Change password</span>}>
      <form className="grid gap-3 sm:max-w-sm" onSubmit={async (e) => { e.preventDefault(); setErr(""); setMsg(""); const r = await post("password", { current: cur, next }); if (!r.ok) return setErr(r.error ?? "Could not change the password."); setMsg("Password changed. Other devices were signed out."); setCur(""); setNext(""); }}>
        <input type="email" value={email} autoComplete="username" readOnly hidden />
        <PasswordInput label="Current password" value={cur} onChange={setCur} />
        <PasswordInput label="New password" value={next} onChange={setNext} autoComplete="new-password" rulesFor={email} />
        {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
        {msg && <p className="text-sm text-emerald-700" role="status">{msg}</p>}
        <Button type="submit" className="justify-self-start">Change password</Button>
      </form>
    </Card>
  );
}

function SignOutOthers() {
  const [msg, setMsg] = useState("");
  return <div className="flex flex-wrap items-center gap-3 text-sm"><p className="flex-1 text-slate-600">Signed in on a shared or lost device? End every other session now.</p>
    <Button size="sm" variant="outline" onClick={async () => { const r = await post("sessions", {}); setMsg(r.ok ? "Other devices signed out." : r.error ?? "Failed."); }}>Sign out other devices</Button>{msg && <span className="text-emerald-700">{msg}</span>}</div>;
}
