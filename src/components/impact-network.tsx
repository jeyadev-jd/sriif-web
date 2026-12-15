"use client";

import { Award, CalendarDays, FileBadge, IndianRupee, Lightbulb, Rocket, Users, Venus } from "lucide-react";
import Image from "next/image";
import { CountUp } from "./count-up";
import { asset } from "@/lib/site";
import { useKpis } from "./cms-blocks";
import { LIMITS, sectionText } from "@/lib/section-text";
import { seed } from "@/lib/seed";
import { useStore } from "@/lib/store";

/** Card icons, in card order (left column top→bottom, then right column). */
const ICONS = [Users, IndianRupee, Rocket, Venus, FileBadge, Lightbulb, Award, CalendarDays];

/** Ecosystem impact: animated SRIIF logo with KPI cards around it. Numbers count up on scroll. */

export function ImpactNetwork() {
  const kpis = useKpis();
  const { db } = useStore();
  const txt = (part: "label" | "title" | "sub", d: string) => sectionText(db.cms, "impact", part, d) ?? d;
  // Eight cards around the network: the first seven manual numbers in admin order, the live events count last.
  // Missing entries fall back to the defaults so the layout always stays 4 + 4.
  const manual = kpis.filter((x) => !x.auto);
  const live = kpis.find((x) => x.auto === "events");
  const defaults = seed.cms.kpis.filter((x) => !x.auto);
  const items = ICONS.map((icon, i) => {
    const src = i === 7 ? (live ?? seed.cms.kpis.find((x) => x.auto === "events")) : (manual[i] ?? defaults[i]);
    return { icon, id: src?.id ?? `k-${i}`, value: (src?.value ?? "").slice(0, LIMITS.kpiValue), label: (src?.label ?? "").slice(0, LIMITS.kpiLabel) };
  });
  return (
    <section aria-labelledby="impact-h" className="relative overflow-hidden bg-[#070f22] py-20 text-white">
      <div className="absolute inset-0 opacity-[0.15] [background-image:linear-gradient(#1b60b1_1px,transparent_1px),linear-gradient(90deg,#1b60b1_1px,transparent_1px)] [background-size:48px_48px]" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-accent">{txt("label", "Ecosystem impact")}</p>
          <h2 id="impact-h" className="display mt-3 text-4xl md:text-5xl">{txt("title", "Numbers that show the work")}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-white/70">{txt("sub", "What SRIIF founders, students and partners have achieved since the centre opened.")}</p>
        </div>

        <div className="mt-12 grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,460px)_1fr]">
          {/* Centre: animated SRIIF logo. The puzzle ring turns slowly; the SRIIF badge stays upright and readable. */}
          <div className="logo-stage relative mx-auto grid aspect-square w-full max-w-[380px] place-items-center lg:order-2 lg:max-w-none" aria-hidden>
            <div className="logo-glow absolute inset-[16%] rounded-full" />
            <span className="absolute inset-[2%] rounded-full border border-dashed border-white/10" />
            <span className="absolute inset-[9%] rounded-full border border-white/[0.07]" />
            {/* Orbiting dots: each track turns at its own speed */}
            <span className="logo-orbit absolute inset-[2%] [animation-duration:26s]"><i className="logo-dot bg-accent" /></span>
            <span className="logo-orbit absolute inset-[2%] [animation-delay:-13s] [animation-duration:26s]"><i className="logo-dot bg-[#3d7fd6]" /></span>
            <span className="logo-orbit logo-orbit-rev absolute inset-[9%] [animation-duration:18s]"><i className="logo-dot size-2 bg-white/80" /></span>
            <div className="relative aspect-square w-[72%]">
              <Image src={asset("/img/logo-ring.png")} alt="" fill sizes="(min-width:1024px) 330px, 72vw" className="logo-ring object-contain drop-shadow-[0_10px_40px_rgba(27,96,177,.45)]" />
              <div className="logo-core absolute inset-[27.4%]">
                <Image src={asset("/img/logo-core.png")} alt="" fill sizes="160px" className="rounded-full object-contain" />
              </div>
            </div>
          </div>
          {[items.slice(0, 4), items.slice(4)].map((col, c) => (
            <ul key={c} className={`grid grid-cols-2 gap-4 lg:grid-cols-1 ${c === 0 ? "lg:order-1" : "lg:order-3"}`}>
              {col.map((x, i) => (
                <li key={x.id} className={c === 0 ? "rv-left" : "rv-right"} style={{ animationDelay: `${i * 80}ms` }}>
                  <div className={`group relative flex h-full min-h-[6.5rem] flex-col justify-center rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur transition hover:border-accent/60 hover:bg-white/[0.08] ${c === 0 ? "lg:items-end lg:text-right" : ""}`}>
                    <div className={`flex items-center gap-3 ${c === 0 ? "lg:flex-row-reverse" : ""}`}>
                      <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-accent to-[#e0424a] text-white shadow-lg shadow-accent/20"><x.icon size={20} aria-hidden /></span>
                      <CountUp value={x.value} className="display whitespace-nowrap text-2xl tabular-nums sm:text-3xl md:text-4xl" />
                    </div>
                    <p className="mt-2 line-clamp-2 break-words text-sm text-white/75">{x.label}</p>
                    <span className={`absolute bottom-0 h-1 w-14 rounded-t bg-[repeating-linear-gradient(90deg,#e0424a_0_6px,transparent_6px_10px)] ${c === 0 ? "left-4 lg:left-auto lg:right-4" : "left-4"}`} aria-hidden />
                  </div>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
