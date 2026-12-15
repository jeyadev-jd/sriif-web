"use client";

// Password field with a show/hide (eye) button and optional live rule hints.
import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { passwordProblems } from "@/lib/password-policy";
import { cx } from "./ui";

export function PasswordInput({ label, value, onChange, autoComplete = "current-password", rulesFor, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete?: string; rulesFor?: string; autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  const id = useId();
  const problems = rulesFor !== undefined ? passwordProblems(value, rulesFor) : [];
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <div className="relative">
        <input id={id} className="field pr-12" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} maxLength={128} required spellCheck={false} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-slate-500 hover:text-brand">
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      {rulesFor !== undefined && value && (
        <ul className="mt-1.5 grid gap-0.5 text-xs" aria-live="polite">
          {["At least 10 characters", "Letters and numbers", "Must not contain your email name", "Too common"].map((r) => {
            const bad = problems.includes(r);
            if (!bad && (r === "Too common" || r === "Must not contain your email name")) return null;
            return <li key={r} className={cx(bad ? "text-amber-700" : "text-emerald-700")}>{bad ? "•" : "✓"} {r === "Too common" ? "Choose a less common password" : r}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
