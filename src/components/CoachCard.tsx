import { CheckCircle2, AlertTriangle, Target, BookOpen, Sparkles } from "lucide-react";
import type { CoachRow } from "@/lib/coach";
import { writeCoachNow } from "@/app/(app)/review/actions";
import { PendingButton } from "@/components/PendingButton";
import { formatDate } from "@/lib/utils";
import { addDaysISO } from "@/lib/utils";

/** The weekly AI coach's review. `compact` is the Today version: headline and focus only. */
export function CoachCard({ row, missing, error, compact, back = "/review" }: { row: CoachRow | null; missing?: boolean; error?: string; compact?: boolean; back?: string }) {
  const form = (label: string) => (
    <form action={writeCoachNow}>
      <input type="hidden" name="back" value={back} />
      <PendingButton pending="The coach is reading your week…" className={row ? "inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800 disabled:cursor-wait" : undefined}>
        <Sparkles size={14} /> {label}
      </PendingButton>
    </form>
  );
  return (
    <section id="coach" className="mb-4 scroll-mt-24 rounded-2xl border border-indigo-900/50 bg-gradient-to-br from-indigo-950/40 via-neutral-900/70 to-neutral-900/70 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
            <Sparkles size={12} /> Weekly coach
          </p>
          {row && <p className="mt-0.5 text-xs text-neutral-500">Week of {formatDate(row.weekStart)} – {formatDate(addDaysISO(row.weekStart, 6))}</p>}
        </div>
        {row && !missing && form("Rewrite")}
      </div>

      {missing ? (
        <p className="mt-3 text-sm text-neutral-400">
          One-time setup needed: run <code className="rounded bg-neutral-800 px-1">drizzle/manual/coach.sql</code> in the Neon SQL editor.
        </p>
      ) : !row ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-neutral-300">Every Sunday evening the coach reads your week — habits, to-dos, calendar, challenge scores, training — and writes an honest review with three focus points.</p>
          {form("Write this week's review now")}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-base font-medium leading-snug text-neutral-50">{row.content.headline}</p>
          {!compact && row.content.followUp && row.content.followUp.length > 0 && (
            <div className="rounded-xl border border-neutral-800 bg-neutral-950/40 p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Last week&apos;s focus, followed up</p>
              <ul className="space-y-1.5">
                {row.content.followUp.map((f, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className={`mt-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase ${f.verdict === "done" ? "bg-emerald-500/15 text-emerald-300" : f.verdict === "partly" ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/15 text-rose-300"}`}>{f.verdict}</span>
                    <span className="min-w-0"><span className="text-neutral-200">{f.focus}</span>{f.note && <span className="block text-xs text-neutral-500">{f.note}</span>}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!compact && (
            <div className="grid gap-3 sm:grid-cols-2">
              <List icon={<CheckCircle2 size={13} />} title="What worked" items={row.content.worked} tone="text-emerald-300" />
              <List icon={<AlertTriangle size={13} />} title="What slipped" items={row.content.slipped} tone="text-amber-300" />
            </div>
          )}
          <List icon={<Target size={13} />} title="Focus for next week" items={row.content.focus} tone="text-indigo-300" numbered />
          {!compact && row.content.verse && (
            <p className="flex gap-2 rounded-xl bg-neutral-950/40 px-3 py-2 text-sm italic text-neutral-300">
              <BookOpen size={14} className="mt-0.5 shrink-0 text-neutral-500" /> {row.content.verse}
            </p>
          )}
        </div>
      )}
      {error && <p className="mt-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{error}</p>}
    </section>
  );
}

function List({ icon, title, items, tone, numbered }: { icon: React.ReactNode; title: string; items: string[]; tone: string; numbered?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <p className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${tone}`}>
        {icon} {title}
      </p>
      <ul className="space-y-1.5">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2 text-sm leading-snug text-neutral-200">
            <span className="w-4 shrink-0 text-neutral-500">{numbered ? `${i + 1}.` : "•"}</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
