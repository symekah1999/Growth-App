import Link from "next/link";
import type { ReactNode } from "react";
import { NAV_SECTIONS } from "@/components/nav-data";

export type Tone = "done" | "todo" | "alert" | "idle";
export type HubStatus = Record<string, { status?: string; tone?: Tone }>;

const DOT: Record<Tone, string> = {
  done: "bg-emerald-400",
  todo: "bg-indigo-400",
  alert: "bg-amber-400 animate-pulse",
  idle: "bg-neutral-600",
};

/** A home's landing page: its header, one tile per page with a live status line, and the other homes. */
export function HomeHub({ home, status = {}, intro }: { home: string; status?: HubStatus; intro?: ReactNode }) {
  const h = NAV_SECTIONS.find((s) => s.key === home)!;
  const Icon = h.icon;
  const others = NAV_SECTIONS.filter((s) => s.key !== home && s.href);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="sci-card relative overflow-hidden rounded-2xl border border-neutral-800 bg-[radial-gradient(ellipse_at_top_left,rgba(99,102,241,0.18),transparent_60%),linear-gradient(to_bottom_right,#111827,#0a0a0a)] px-5 py-5 sm:px-6 sm:py-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-200"><Icon size={22} /></span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300/80">Home</p>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-50">{h.label}</h1>
          </div>
        </div>
        <p className="mt-2 max-w-xl text-sm text-neutral-400">{h.blurb}</p>
      </header>

      {intro}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {h.links.map((l) => {
          const L = l.icon;
          const st = status[l.href];
          return (
            <Link key={l.href} href={l.href} className="sci-card group flex min-h-[7.75rem] flex-col justify-between rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3.5 transition hover:border-indigo-500/50 hover:bg-neutral-900 active:scale-[0.99]">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-800 text-neutral-200 group-hover:bg-indigo-500/20 group-hover:text-indigo-100"><L size={18} /></span>
                {st?.tone && <span className={`mt-1 h-2 w-2 rounded-full ${DOT[st.tone]}`} aria-hidden="true" />}
              </div>
              <div className="mt-3 min-w-0">
                <p className="text-sm font-semibold text-neutral-50">{l.label}</p>
                <p className={`mt-0.5 line-clamp-2 text-xs ${st?.status ? "text-neutral-300" : "text-neutral-500"}`}>{st?.status ?? l.blurb}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Other homes</p>
        <div className="flex flex-wrap gap-2">
          {others.map((o) => {
            const O = o.icon;
            return (
              <Link key={o.key} href={o.href!} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-neutral-800 px-3.5 text-sm text-neutral-300 hover:bg-neutral-800">
                <O size={15} className="text-neutral-400" /> {o.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
