import { Suspense } from "react";
import { SetPassword } from "./set-password";

export const metadata = { title: "Set your password" };

export default function Page() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500">Loading…</div>}><SetPassword /></Suspense>;
}
