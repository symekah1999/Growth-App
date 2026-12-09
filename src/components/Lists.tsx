import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { daysBetween } from "@/lib/challenge";

/**
 * Shared pieces for list pages (to-dos, to-don'ts, habits): a titled group with a count,
 * optionally folded, and a due-date chip that says "Today", "Tomorrow" or "3 days late".
 */
export function ListGroup({ title, count, tone = "neutral", collapsible, open, hint, children }: {
  title: string;
  count?: number;
  tone?: "neutral" | "alert" | "good" | "accent";
  collapsible?: boolean;
  open?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  const pill = { neutral: "bg-neutral-800 text-neutral-300", alert: "bg-red-500/15 text-red-200", good: "bg-emerald-500/15 text-emerald-200", accent: "bg-indigo-500/20 text-indigo-100" }[tone];
  const head = (
    <>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{title}</span>
      {count !== undefined && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${pill}`}>{count}</span>}
      {hint && <span className="ml-auto truncate text-[11px] text-neutral-600">{hint}</span>}
    </>
  );
  if (collapsible) {
    return (
      <details open={open} className="group">
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <ChevronRight size={14} className="text-neutral-500 transition-transform group-open:rotate-90" />
          {head}
        </summary>
        <div className="mt-1.5">{children}</div>
      </details>
    );
  }
  return (
    <section>
      <div className="mb-1.5 flex min-h-8 items-center gap-2">{head}</div>
      {children}
    </section>
  );
}

/** A rounded stack of rows divided by hairlines. */
export function RowList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-neutral-800/80 overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/50">{children}</ul>;
}

export function DueChip({ date, today, done }: { date: string | null; today: string; done?: boolean }) {
  if (!date) return null;
  const d = daysBetween(today, date);
  const label = d === 0 ? "Today" : d === 1 ? "Tomorrow" : d === -1 ? "Yesterday" : d < 0 ? `${-d} days late` : d < 7 ? new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) : new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" });
  const cls = done ? "text-neutral-600" : d < 0 ? "bg-red-500/15 text-red-200" : d === 0 ? "bg-indigo-500/20 text-indigo-100" : "bg-neutral-800 text-neutral-400";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>;
}

/** Thin progress line with "3 of 7 done". */
export function ListProgress({ done, total, label = "done" }: { done: number; total: number; label?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all" style={{ width: `${pct}%` }} /></div>
      <span className="shrink-0 text-xs tabular-nums text-neutral-400">{done} of {total} {label}</span>
    </div>
  );
}
