"use client";

// Portal login: email + password (with show/hide), then the authenticator code when two-step verification is on.
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { Button, Field } from "@/components/ui";
import { homeFor, LIVE_LOGIN, PREVIEW, useStore } from "@/lib/store";

export default function Login() {
  const { signIn, forgotPassword } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [need2fa, setNeed2fa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const submit = async () => {
    setErr(""); setMsg(""); setBusy(true);
    if (mode === "forgot") { const m = await forgotPassword(email); setBusy(false); setMsg(m); return; }
    const r = await signIn(email, password, need2fa ? code : undefined);
    setBusy(false);
    if (typeof r === "string") return setErr(r);
    if ("need2fa" in r) { setNeed2fa(true); if (r.error) setErr(r.error); return; }
    router.push(homeFor(r.role));
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-brand-dark">{mode === "forgot" ? "Reset your password" : need2fa ? "Two-step verification" : "Portal login"}</h1>
        <p className="mt-1 text-sm text-slate-500">{mode === "forgot" ? "We'll email you a link to set a new password." : need2fa ? "Enter the 6-digit code from your authenticator app, or a backup code." : "For onboarded startups and SRIIF staff."}</p>
        {PREVIEW ? (
          <div className="mt-6 grid gap-4">
            <p className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-slate-700">This is a public preview of the website. The portal is only available on the live site.</p>
            <a href={LIVE_LOGIN} className="flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 font-semibold text-white hover:brightness-110">Go to the live portal login</a>
          </div>
        ) : (
        <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {!need2fa && <Field label="Email"><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" maxLength={200} autoFocus /></Field>}
          {mode === "login" && !need2fa && <PasswordInput label="Password" value={password} onChange={setPassword} />}
          {need2fa && <div>
            <label htmlFor="code" className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700"><ShieldCheck size={16} className="text-brand" aria-hidden />Verification code</label>
            <input id="code" className="field text-center font-mono text-lg tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={11} value={code} onChange={(e) => setCode(e.target.value)} autoFocus required />
          </div>}
          {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
          {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{msg}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "forgot" ? "Send reset link" : need2fa ? "Verify & log in" : "Log in"}</Button>
          <div className="flex justify-between text-sm">
            {mode === "login" && !need2fa && <button type="button" className="text-brand underline" onClick={() => { setMode("forgot"); setErr(""); setMsg(""); }}>Forgot password?</button>}
            {(mode === "forgot" || need2fa) && <button type="button" className="text-brand underline" onClick={() => { setMode("login"); setNeed2fa(false); setCode(""); setErr(""); setMsg(""); }}>Back to login</button>}
          </div>
        </form>
        )}
        <p className="mt-6 text-xs text-slate-500">No account? There is no self sign-up. <Link className="text-brand underline" href="/apply">Request incubation</Link>; SRIIF will invite your team by email.</p>
      </div>
    </div>
  );
}
