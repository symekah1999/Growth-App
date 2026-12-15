import Link from "next/link";
import { CalendarClock, CheckCircle2, Copy, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { scan } from "@/lib/tidy";
import { agentState } from "@/lib/agent";
import { nairobiToday } from "@/lib/challenge";
import { addDaysISO } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { PendingButton } from "@/components/PendingButton";
import { mergeDuplicates } from "./actions";

export const metadata = { title: "Tidy up · Growth OS" };

export default async function TidyPage({ searchParams }: { searchParams: Promise<{ merged?: string }> }) {
  const user = await requireUser();
  const { merged } = await searchParams;
  const today = nairobiToday();
  const [sections, cal] = await Promise.all([scan(user.id), agentState(user.id, addDaysISO(today, -1), 16).catch(() => null)]);
  const calExtra = cal?.status === "ok" ? cal.events.reduce((n, e) => n + (e.dupes ?? []).filter((d) => d.mine).length, 0) : 0;
  const total = sections.reduce((n, s) => n + s.extra, 0);
  const dirty = sections.filter((s) => s.extra > 0);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Tidy up" subtitle="Every section checked for things stored twice. Merging keeps one copy and moves its history across." />

      {merged && (
        <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">
          {merged === "0" ? "Nothing needed merging." : `Merged ${merged} duplicate ${merged === "1" ? "copy" : "copies"}.`}
        </p>
      )}

      <section className="sci-card mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
        {total + calExtra === 0 ? <CheckCircle2 size={28} className="text-emerald-400" /> : <Copy size={28} className="text-amber-300" />}
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-neutral-50">{total + calExtra === 0 ? "Everything is listed once" : `${total + calExtra} duplicate ${total + calExtra === 1 ? "copy" : "copies"} found`}</p>
          <p className="text-xs text-neutral-500">Checked {sections.length} kinds of entries{cal?.status === "ok" ? " and your Google Calendar (next two weeks)" : ""}.</p>
        </div>
        {total > 0 && (
          <form action={mergeDuplicates}>
            <PendingButton pending="Merging everything…" className="inline-flex h-11 items-center rounded-xl bg-amber-500 px-4 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-60">Merge all {total}</PendingButton>
          </form>
        )}
      </section>

      {calExtra > 0 && (
        <Link href="/agent" className="mb-3 flex items-center gap-3 rounded-2xl border border-amber-800/50 bg-amber-950/20 px-4 py-3 text-sm text-amber-100">
          <CalendarClock size={18} className="shrink-0 text-amber-300" />
          <span className="flex-1">Calendar: {calExtra} extra {calExtra === 1 ? "copy" : "copies"} of Growth OS blocks. Clear them on the Day agent page →</span>
        </Link>
      )}

      {dirty.length > 0 && (
        <ul className="space-y-2.5">
          {dirty.map((s) => (
            <li key={s.key} className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={s.href} className="text-sm font-semibold text-neutral-50 hover:underline">{s.label}</Link>
                  <p className="text-xs text-neutral-500">{s.extra} extra · {s.what}</p>
                </div>
                <form action={mergeDuplicates}>
                  <input type="hidden" name="s" value={s.key} />
                  <PendingButton pending="Merging…" className="inline-flex h-9 items-center rounded-lg border border-amber-700/60 px-3 text-xs font-medium text-amber-200 hover:bg-amber-500/10 disabled:opacity-60">Merge</PendingButton>
                </form>
              </div>
              <ul className="mt-2 space-y-1">
                {s.groups.slice(0, 5).map((g) => (
                  <li key={g.keep.id} className="flex gap-2 text-xs text-neutral-300">
                    <span className="shrink-0 rounded bg-neutral-800 px-1.5 text-[10px] tabular-nums text-amber-300">×{g.drop.length + 1}</span>
                    <span className="min-w-0 truncate">{g.keep.label}</span>
                  </li>
                ))}
                {s.groups.length > 5 && <li className="text-[11px] text-neutral-500">+{s.groups.length - 5} more</li>}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-900/40 p-4 text-sm text-neutral-400">
        <p className="mb-2 flex items-center gap-2 font-medium text-neutral-200"><ShieldCheck size={16} className="text-emerald-400" /> How Growth OS keeps it this way</p>
        <p>Every save checks first: the same words in the same place (ignoring capitals and spacing) are never stored twice. The same button pressed twice within two seconds is ignored. Calendar blocks carry a fixed id, so Google refuses a second copy. Money entries repeated within two minutes are treated as a double tap.</p>
      </div>
    </div>
  );
}
