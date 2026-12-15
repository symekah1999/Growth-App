import Link from "next/link";
import { ArrowUpRight, Award, CalendarCheck2, Flag, HeartPulse, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { DupNotice } from "@/components/DupNotice";
import { PageHeader } from "@/components/ui";
import { PendingButton } from "@/components/PendingButton";
import { photoUrl } from "@/lib/images";
import { formatDate, todayISO } from "@/lib/utils";
import { CRAVING, cravingOf, loadAll } from "@/lib/recovery";
import { createTracker, quickCheckin, reactivateTracker } from "./actions";

export const metadata = { title: "Recovery · Growth OS" };

const SUGGESTIONS = ["Alcohol", "Nicotine", "Gambling", "Sugar", "Social media", "Pornography"];

function DayRing({ days, pct, size = 104 }: { days: number; pct: number; size?: number }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(38 38 38)" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#rec)" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0.01, pct / 100))} />
        <defs><linearGradient id="rec" x1="0" x2="1"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Day</span>
        <span className="text-3xl font-bold leading-none tabular-nums text-neutral-50">{days.toLocaleString()}</span>
      </span>
    </div>
  );
}

export default async function RecoveryPage() {
  const user = await requireUser();
  const all = await loadAll(user.id);
  const active = all.filter((x) => x.tracker.active);
  const archived = all.filter((x) => !x.tracker.active);
  const today = todayISO();
  const checkedIn = active.filter((x) => x.s.todayCheckin).length;
  const soonest = active.filter((x) => x.s.next).sort((a, b) => a.s.next!.left - b.s.next!.left)[0];

  const stats = [
    { icon: HeartPulse, label: "Clean days, all trackers", value: active.reduce((a, x) => a + x.s.current, 0).toLocaleString() },
    { icon: Award, label: "Longest streak", value: active.length ? `${Math.max(...active.map((x) => x.s.longest)).toLocaleString()}d` : "—" },
    { icon: CalendarCheck2, label: "Checked in today", value: active.length ? `${checkedIn}/${active.length}` : "—" },
    { icon: Flag, label: "Next milestone", value: soonest ? `${soonest.s.next!.left}d` : "—", sub: soonest ? `${soonest.tracker.name} · day ${soonest.s.next!.day}` : undefined },
  ];

  const newForm = (
    <form action={createTracker} className="grid gap-3 sm:grid-cols-[1fr_10rem_8rem]">
      <div className="sm:col-span-3">
        <label htmlFor="rec-name" className="mb-1 block text-xs text-neutral-400">What are you stepping away from?</label>
        <input id="rec-name" name="name" required maxLength={80} list="rec-suggest" placeholder="e.g. Alcohol" className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-[16px] text-neutral-100 placeholder:text-neutral-600 focus:border-emerald-500 focus:outline-none sm:text-sm" />
        <datalist id="rec-suggest">{SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      <div>
        <label htmlFor="rec-start" className="mb-1 block text-xs text-neutral-400">Day one</label>
        <input id="rec-start" type="date" name="startDate" max={today} defaultValue={today} className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
      </div>
      <div>
        <label htmlFor="rec-target" className="mb-1 block text-xs text-neutral-400">Target (days)</label>
        <input id="rec-target" type="number" name="targetDays" defaultValue={1000} min={1} max={3650} className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
      </div>
      <div className="flex items-end">
        <PendingButton pending="Starting…" className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">
          <Plus size={15} /> Start
        </PendingButton>
      </div>
      <p className="text-[11px] text-neutral-500 sm:col-span-3">Private to you. Next you&apos;ll write a short plan: your reasons, triggers and who to call.</p>
    </form>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader image={photoUrl("recovery")} eyebrow="Recovery" title="Freedom, one day at a time" subtitle="Every clean day counts, including the ones before a reset. Check in daily, keep your plan close, and let the numbers tell the truth." />
      <DupNotice userId={user.id} sections={["trackers"]} back="/recovery" />

      {active.length === 0 ? (
        <section className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300"><ShieldCheck size={22} /></span>
            <div>
              <h2 className="text-lg font-semibold text-neutral-50">Start your first tracker</h2>
              <p className="text-sm text-neutral-400">A day count, a daily check-in, milestones and a written plan for the hard moments.</p>
            </div>
          </div>
          {newForm}
        </section>
      ) : (
        <>
          <section className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {stats.map((x) => (
              <div key={x.label} className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 px-4 py-3">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500"><x.icon size={12} /> {x.label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-50">{x.value}</p>
                {x.sub && <p className="truncate text-[11px] text-neutral-500">{x.sub}</p>}
              </div>
            ))}
          </section>

          <section className="space-y-3">
            {active.map(({ tracker: t, s, checkins }) => {
              const done = cravingOf(s.todayCheckin?.cravingLevel);
              const strip = Array.from({ length: 14 }, (_, i) => {
                const d = new Date(Date.parse(today + "T00:00:00Z") - (13 - i) * 864e5).toISOString().slice(0, 10);
                return { d, c: checkins.find((x) => x.checkinDate === d) ?? null, clean: d >= t.startDate };
              });
              return (
                <article key={t.id} className="sci-card overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/60">
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                    <Link href={`/recovery/${t.id}`} className="flex items-center gap-4 sm:w-[19rem] sm:shrink-0">
                      <DayRing days={s.current} pct={s.pct} />
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-neutral-50">{t.name}</h2>
                        <p className="text-xs text-neutral-500">Since {formatDate(t.startDate, { day: "numeric", month: "short", year: "numeric" })}</p>
                        <p className="mt-1.5 text-xs text-neutral-400">
                          {s.personalBest ? <span className="font-medium text-emerald-300">Personal best · </span> : null}
                          Longest {s.longest}d · {s.total.toLocaleString()} total
                        </p>
                      </div>
                    </Link>

                    <div className="min-w-0 flex-1 space-y-3">
                      {s.next ? (
                        <div>
                          <div className="mb-1 flex items-baseline justify-between text-xs">
                            <span className="text-neutral-400">Next: <span className="font-medium text-neutral-100">day {s.next.day}</span></span>
                            <span className="tabular-nums text-neutral-500">{s.next.left} to go · {formatDate(s.next.date, { day: "numeric", month: "short" })}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400" style={{ width: `${s.toNextPct}%` }} /></div>
                        </div>
                      ) : (
                        <p className="text-sm font-medium text-emerald-300">Target of {t.targetDays} days reached.</p>
                      )}

                      <div className="flex items-center gap-[3px]" aria-label="Last 14 days" title="Last 14 days: colour = craving level from check-ins">
                        {strip.map(({ d, c, clean }) => (
                          <span key={d} title={`${formatDate(d, { day: "numeric", month: "short" })}${c?.cravingLevel ? ` · ${cravingOf(c.cravingLevel)!.label} craving` : clean ? " · clean" : ""}`} className={`h-5 flex-1 rounded-[3px] ${c?.cravingLevel ? cravingOf(c.cravingLevel)!.cls : clean ? "bg-emerald-500/25" : "bg-neutral-800"}`} />
                        ))}
                      </div>

                      {done ? (
                        <p className="text-xs text-neutral-400">Checked in today · <span className={done.text}>{done.label} craving</span> · <Link href={`/recovery/${t.id}`} className="underline">add a note</Link></p>
                      ) : (
                        <form action={quickCheckin} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="trackerId" value={t.id} />
                          <span className="mr-1 text-xs text-neutral-400">Craving today?</span>
                          {CRAVING.map((c) => (
                            <button key={c.n} type="submit" name="cravingLevel" value={c.n} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-700 px-2.5 text-xs text-neutral-200 hover:border-neutral-500 hover:bg-neutral-800">
                              <span className={`h-2 w-2 rounded-full ${c.cls}`} /> {c.label}
                            </button>
                          ))}
                        </form>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-neutral-800/80 bg-neutral-950/30 px-4 py-2.5 sm:px-5">
                    <p className="min-w-0 truncate text-xs text-neutral-400"><Sparkles size={12} className="mr-1 inline text-emerald-300" />{s.headline.title}</p>
                    <Link href={`/recovery/${t.id}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-300 hover:underline">Open <ArrowUpRight size={12} /></Link>
                  </div>
                </article>
              );
            })}
          </section>

          <details className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900/40">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-neutral-200 [&::-webkit-details-marker]:hidden">
              <Plus size={15} className="text-emerald-300" /> Track something else
            </summary>
            <div className="border-t border-neutral-800 p-4">{newForm}</div>
          </details>
        </>
      )}

      {archived.length > 0 && (
        <details className="mt-3 rounded-2xl border border-neutral-800/70 bg-neutral-900/30">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm text-neutral-400 [&::-webkit-details-marker]:hidden">Archived · {archived.length}</summary>
          <ul className="divide-y divide-neutral-800/70 border-t border-neutral-800/70">
            {archived.map(({ tracker: t, s }) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <Link href={`/recovery/${t.id}`} className="min-w-0 flex-1 truncate text-neutral-300 hover:underline">{t.name}</Link>
                <span className="text-xs tabular-nums text-neutral-500">longest {s.longest}d</span>
                <form action={reactivateTracker}>
                  <input type="hidden" name="id" value={t.id} />
                  <button type="submit" className="rounded-lg border border-neutral-700 px-2.5 py-1 text-xs text-neutral-300 hover:bg-neutral-800">Reactivate</button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
