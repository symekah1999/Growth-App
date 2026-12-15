import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ArrowRight, Check, Moon, Sunrise } from "lucide-react";
import { db } from "@/db";
import { habitLogs, habits } from "@/db/schema";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { requireUser } from "@/lib/auth";
import { loadChallenge, nairobiToday } from "@/lib/challenge";
import { activityFor, agentState } from "@/lib/agent";
import { loadAll } from "@/lib/recovery";
import { CRAVING } from "@/lib/recovery";
import { addDaysISO, attempt, todayISO } from "@/lib/utils";
import { Toggle } from "@/components/Mobile";
import { PendingButton } from "@/components/PendingButton";
import { toggleHabitToday } from "@/app/(app)/today/actions";
import { flowCheckin, flowGratitude } from "../actions";

export const metadata = { title: "Guided day · Growth OS" };

type Step = { key: string; title: string; detail: string; done: boolean; optional?: boolean; href?: string; cta?: string; body?: React.ReactNode };

export default async function FlowPage({ params, searchParams }: { params: Promise<{ mode: string }>; searchParams: Promise<{ done?: string }> }) {
  const { mode } = await params;
  if (mode !== "morning" && mode !== "evening") notFound();
  const user = await requireUser();
  const sp = await searchParams;
  const today = nairobiToday();
  const utc = todayISO();

  const [ch, agent, logs, rec, habitRows, grat] = await Promise.all([
    loadChallenge(user.id).catch(() => null),
    agentState(user.id, today).catch(() => null),
    activityFor(user.id, today, today),
    loadAll(user.id).catch(() => []),
    attempt(db.select().from(habits).where(and(eq(habits.userId, user.id), eq(habits.archived, false), eq(habits.frequency, "daily"))), []),
    attempt(db.select({ id: gratitudeEntries.id }).from(gratitudeEntries).where(and(eq(gratitudeEntries.userId, user.id), eq(gratitudeEntries.entryDate, utc))), []),
  ]);
  const ritual = (kind: string) => ch?.rituals?.find((r) => r.day === today && r.kind === kind) ?? null;
  const am = ritual("morning");
  const pm = ritual("evening");
  const dayRow = ch?.days.find((d) => d.day === today);
  const oneThing = (am?.answers as Record<string, string> | undefined)?.task1 || ch?.days.find((d) => d.day === addDaysISO(today, -1))?.tomorrowTask || "";
  const ids = habitRows.map((h) => h.id);
  const logged = new Set(ids.length ? (await attempt(db.select({ id: habitLogs.habitId }).from(habitLogs).where(and(inArray(habitLogs.habitId, ids), eq(habitLogs.logDate, utc))), [])).map((x) => x.id) : []);
  const activeRec = rec.filter((r) => r.tracker.active);
  const nowMs = Date.now();
  const agentOk = agent?.status === "ok";
  const mineToday = agentOk ? agent.events.filter((e) => e.mine && e.day === today).length : 0;
  const reviewed = new Set((logs ?? []).map((l) => l.eventId));
  const toReview = agentOk ? agent.events.filter((e) => !e.allDay && e.end < nowMs && !reviewed.has(e.id)).length : 0;
  const next = `/flow/${mode}`;

  const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm active:bg-neutral-800/60";
  const habitList = (
    <ul className="divide-y divide-neutral-800/70 overflow-hidden rounded-xl border border-neutral-800">
      {habitRows.map((h) => {
        const on = logged.has(h.id);
        return (
          <li key={h.id}>
            <Toggle action={toggleHabitToday} fields={{ habitId: h.id, isLogged: String(on) }} intent="today-habit" pressed={on} className={row}
              on={<><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-neutral-950"><Check size={13} /></span><span className="flex-1 text-neutral-500 line-through">{h.name}</span></>}
              off={<><span className="h-5 w-5 rounded-full border border-neutral-600" /><span className="flex-1 text-neutral-100">{h.name}</span></>} />
          </li>
        );
      })}
    </ul>
  );

  const steps: Step[] =
    mode === "morning"
      ? [
          { key: "ritual", title: "Morning ritual", detail: "Pray, read today's Proverbs, name the risk and choose your one thing. About five minutes.", done: !!am, href: `/challenge/ritual?mode=morning&next=${next}`, cta: "Start the ritual" },
          { key: "one", title: "Your one thing", detail: oneThing ? `“${oneThing}”` : "Set in the ritual: the task that moves the needle most today.", done: !!oneThing, href: `/challenge/ritual?mode=morning&next=${next}`, cta: "Set it" },
          { key: "plan", title: "Plan the day", detail: agentOk ? (mineToday ? `${mineToday} block${mineToday === 1 ? "" : "s"} on your calendar.` : "Let the Day agent fit your one thing, to-dos and habits into today's free time.") : "Optional: connect Google Calendar to plan with the Day agent.", done: mineToday > 0, optional: !agentOk, href: "/agent?v=plan", cta: "Open the planner" },
          ...(habitRows.length ? [{ key: "habits", title: "Today's habits", detail: `${logged.size} of ${habitRows.length} done. Tick any you've already done.`, done: logged.size >= habitRows.length, optional: true, body: habitList }] : []),
          { key: "deep", title: "Start deep work", detail: oneThing ? `90 minutes on “${oneThing}”, phone in another room.` : "90 minutes on what matters most, phone in another room.", done: (dayRow?.deepBlocks ?? 0) > 0, href: "/focus", cta: "Start the timer" },
        ]
      : [
          ...(activeRec.length
            ? [{
                key: "recovery",
                title: "Recovery check-in",
                detail: activeRec.every((r) => r.s.todayCheckin) ? "All checked in for today." : "How strong were cravings today?",
                done: activeRec.every((r) => r.s.todayCheckin),
                body: (
                  <div className="space-y-2">
                    {activeRec.filter((r) => !r.s.todayCheckin).map((r) => (
                      <form key={r.tracker.id} action={flowCheckin} className="rounded-xl border border-neutral-800 p-3">
                        <input type="hidden" name="trackerId" value={r.tracker.id} />
                        <p className="mb-2 text-xs text-neutral-400"><span className="font-medium text-neutral-100">{r.tracker.name}</span> · day {r.s.current}</p>
                        <div className="grid grid-cols-5 gap-1.5">
                          {CRAVING.map((c) => (
                            <button key={c.n} type="submit" name="cravingLevel" value={c.n} className="flex flex-col items-center gap-1 rounded-lg border border-neutral-800 py-2 text-[11px] text-neutral-300 hover:bg-neutral-800">
                              <span className={`h-2.5 w-2.5 rounded-full ${c.cls}`} /> {c.label}
                            </button>
                          ))}
                        </div>
                      </form>
                    ))}
                  </div>
                ),
              }]
            : []),
          {
            key: "gratitude",
            title: "Three gratitudes",
            detail: grat.length ? `${grat.length} written today.` : "Three specific things from today. Small is fine.",
            done: grat.length >= 1,
            body: grat.length >= 3 ? undefined : (
              <form action={flowGratitude} className="space-y-2">
                {["g1", "g2", "g3"].slice(0, Math.max(1, 3 - grat.length)).map((k, i) => (
                  <input key={k} name={k} maxLength={300} placeholder={["A person who helped…", "Something that went right…", "A small good moment…"][i]} className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-[16px] text-neutral-100 placeholder:text-neutral-600 focus:border-indigo-500 focus:outline-none sm:text-sm" />
                ))}
                <div className="flex justify-end"><PendingButton pending="Saving…" className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">Save</PendingButton></div>
              </form>
            ),
          },
          ...(agentOk ? [{ key: "track", title: "How did the day go?", detail: toReview ? `${toReview} calendar block${toReview === 1 ? "" : "s"} to mark done, partly or skipped.` : "Every block today is marked.", done: toReview === 0, href: "/agent?v=track", cta: "Review the day" }] : []),
          { key: "ritual", title: "Evening ritual", detail: "Score the day, log your to-don'ts and habits, and name tomorrow's one thing.", done: !!pm, href: `/challenge/ritual?mode=evening&next=${next}`, cta: "Close the day" },
          { key: "tomorrow", title: "Tomorrow's one thing", detail: dayRow?.tomorrowTask ? `“${dayRow.tomorrowTask}”` : "Chosen at the end of the evening ritual.", done: !!dayRow?.tomorrowTask, href: `/challenge/ritual?mode=evening&next=${next}`, cta: "Set it" },
        ];

  const required = steps.filter((s) => !s.optional);
  const doneN = steps.filter((s) => s.done).length;
  const allDone = required.every((s) => s.done);
  const current = steps.find((s) => !s.done && !s.optional) ?? steps.find((s) => !s.done) ?? null;
  const Icon = mode === "morning" ? Sunrise : Moon;
  const accent = mode === "morning" ? "from-amber-500/20 text-amber-300" : "from-indigo-500/20 text-indigo-300";

  return (
    <div className="mx-auto max-w-2xl">
      <section className={`mb-5 overflow-hidden rounded-3xl border border-neutral-800 bg-gradient-to-br ${accent.split(" ")[0]} via-neutral-900 to-neutral-950 p-5`}>
        <p className={`flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] ${accent.split(" ")[1]}`}><Icon size={14} /> {mode === "morning" ? "Start the day" : "Close the day"}</p>
        <h1 className="mt-1 text-2xl font-semibold text-neutral-50">{allDone ? (mode === "morning" ? "You're set. Go do the one thing." : "Day closed. Rest well.") : mode === "morning" ? "Good morning. One step at a time." : "Five quiet minutes to close the day."}</h1>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800"><div className={`h-full rounded-full ${mode === "morning" ? "bg-amber-400" : "bg-indigo-400"}`} style={{ width: `${Math.round((doneN / steps.length) * 100)}%` }} /></div>
          <span className="text-xs tabular-nums text-neutral-400">{doneN} of {steps.length}</span>
        </div>
        {sp.done === "ritual" && <p className="mt-3 text-sm text-emerald-300">Ritual saved.</p>}
      </section>

      <ol className="space-y-2.5">
        {steps.map((s, i) => {
          const isCurrent = current?.key === s.key;
          return (
            <li key={s.key} className={`rounded-2xl border p-4 transition ${isCurrent ? "border-neutral-600 bg-neutral-900/90 shadow-lg shadow-black/30" : s.done ? "border-neutral-800/70 bg-neutral-900/40" : "border-neutral-800 bg-neutral-900/60"}`}>
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${s.done ? "bg-emerald-500 text-neutral-950" : isCurrent ? "bg-neutral-100 text-neutral-900" : "border border-neutral-700 text-neutral-400"}`}>
                  {s.done ? <Check size={15} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${s.done ? "text-neutral-400" : "text-neutral-50"}`}>{s.title}{s.optional && !s.done ? <span className="ml-2 text-[10px] font-normal uppercase tracking-wide text-neutral-500">optional</span> : null}</p>
                  <p className="mt-0.5 text-sm text-neutral-400">{s.detail}</p>
                  {s.body && !s.done && <div className="mt-3">{s.body}</div>}
                  {s.href && !s.done && (
                    <Link href={s.href} className={`mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold ${isCurrent ? (mode === "morning" ? "bg-amber-500 text-neutral-950" : "bg-indigo-600 text-white") : "border border-neutral-700 text-neutral-200"}`}>
                      {s.cta} <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-center text-xs text-neutral-500">
        <Link href="/today" className="underline">Back to Today</Link> · <Link href={mode === "morning" ? "/flow/evening" : "/flow/morning"} className="underline">{mode === "morning" ? "Evening flow" : "Morning flow"}</Link>
      </p>
    </div>
  );
}
