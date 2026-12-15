"use client";

// Set a password from an invitation (72 h) or a reset link (30 min). Signs in afterwards unless two-step is on.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui";
import { passwordProblems } from "@/lib/password-policy";
import { homeFor } from "@/lib/store";

type Check = { valid: boolean; kind?: "invite" | "reset"; email?: string; name?: string };

export function SetPassword() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [check, setCheck] = useState<Check | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`/api/auth/reset?token=${encodeURIComponent(token)}`, { cache: "no-store" }).then((r) => r.json()).then(setCheck).catch(() => setCheck({ valid: false })); }, [token]);

  if (!check) return <div className="p-10 text-center text-slate-500">Checking your link…</div>;
  if (!check.valid) return <div className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="text-2xl font-bold text-brand-dark">This link is invalid or has expired</h1><p className="mt-2 text-slate-600">Ask SRIIF to send a new invitation, or use <Link href="/login" className="text-brand underline">Forgot password</Link>.</p></div>;
  const problems = passwordProblems(pw, check.email);
  const submit = async () => {
    setErr("");
    if (problems.length) return setErr(`Password: ${problems.join(", ")}.`);
    if (pw !== pw2) return setErr("The two passwords do not match.");
    setBusy(true);
    const r = await fetch("/api/auth/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password: pw }) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; signedIn?: boolean; role?: string; error?: string };
    setBusy(false);
    if (!r.ok || !j.ok) return setErr(j.error ?? "Could not set the password.");
    if (j.signedIn) window.location.href = homeFor((j.role ?? "startup") as never);
    else router.push("/login");
  };
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-brand-dark">{check.kind === "invite" ? `Welcome, ${check.name?.split(" ")[0] ?? ""}` : "Set a new password"}</h1>
        <p className="mt-1 text-sm text-slate-500">{check.kind === "invite" ? "Create a password for your SRIIF Portal account." : "Choose a new password for"} <b>{check.email}</b></p>
        <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input type="email" value={check.email} autoComplete="username" readOnly hidden />
          <PasswordInput label="New password" value={pw} onChange={setPw} autoComplete="new-password" rulesFor={check.email} autoFocus />
          <PasswordInput label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
        </form>
      </div>
    </div>
  );
}
