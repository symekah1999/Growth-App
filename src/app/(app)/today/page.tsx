import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { ArrowRight, CalendarClock, Sparkles, Cake, Check, CheckCircle2, Circle, Moon, Plus, Sun, Sunrise, X } from "lucide-react";
import { db } from "@/db";
import { habitLogs, habits, todos } from "@/db/schema";
import { todontLogs, todonts } from "@/db/schema-life";
import { DAILY_CHECKS } from "@/db/seed-data/challenge";
import { affirmationForDay } from "@/db/seed-data/life";
import { NIGHTLY_QUESTION, seatForDay } from "@/db/seed-data/shadayu";
import { dailyProverb } from "@/db/seed-data/proverbs-daily";
import { requireUser } from "@/lib/auth";
import { DEFAULT_END, DEFAULT_START, loadChallenge, nairobiHour, nairobiToday, phaseInfo, ritualStreak } from "@/lib/challenge";
import { currentPlan, loadYear, yearInfo } from "@/lib/year";
import { addDaysISO, formatDate, todayISO } from "@/lib/utils";
import { Card, Input } from "@/components/ui";
import { Segments, type Segment } from "@/components/Present";
import { activityFor, agentState } from "@/lib/agent";
import { hhmm } from "@/lib/google";
import { addTodoToday, logTodontToday, toggleCheckToday, toggleHabitToday, toggleTodoToday } from "./actions";

export const dynamic = "force-dynamic";

const H2 = ({ children, href, linkLabel }: { children: React.ReactNode; href?: string; linkLabel?: string }) => (
  <div className="mb-2 flex items-center justify-between gap-2">
    <h2 className="text-sm font-semibold text-neutral-100">{children}</h2>
    {href && <Link href={href} className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-200">{linkLabel ?? "Open"} <ArrowRight size={12} /></Link>}
  </div>
);

export default async function TodayPage() {
  const user = await requireUser();
  const today = nairobiToday();
  const utcToday = todayISO();
  const hour = nairobiHour();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const [data, year, habitRows, todoRows, tdItems, tdLogs] = await Promise.all([
    loadChallenge(user.id),
    loadYear(user.id),
    db.select().from(habits).where(and(eq(habits.userId, user.id), eq(habits.archived, false))).orderBy(desc(habits.createdAt)).catch(() => []),
    db.select().from(todos).where(and(eq(todos.userId, user.id), eq(todos.scope, "daily"), eq(todos.dueDate, utcToday))).orderBy(todos.createdAt).catch(() => []),
    db.select().from(todonts).where(and(eq(todonts.userId, user.id), eq(todonts.active, true))).orderBy(desc(todonts.createdAt)).catch(() => null),
    db.select().from(todontLogs).where(and(eq(todontLogs.userId, user.id), eq(todontLogs.day, today))).catch(() => []),
  ]);
  const [agent, todayLogs] = await Promise.all([agentState(user.id, today), activityFor(user.id, today, today)]);
  const reviewed = new Set((todayLogs ?? []).map((l) => l.eventId));
  const habitIds = habitRows.map((h) => h.id);
  const logged = new Set(
    habitIds.length
      ? (await db.select({ habitId: habitLogs.habitId }).from(habitLogs).where(and(inArray(habitLogs.habitId, habitIds), eq(habitLogs.logDate, utcToday))).catch(() => [])).map((l) => l.habitId)
      : [],
  );

  const plan = data?.plan ?? { startDate: DEFAULT_START, endDate: DEFAULT_END };
  const phase = phaseInfo(plan, today);
  const dayRow = data?.days.find((d) => d.day === today);
  const checks = (dayRow?.checks ?? {}) as Record<string, boolean>;
  const score = DAILY_CHECKS.filter((c) => checks[c.key]).length;
  const rituals = data?.rituals ?? null;
  const mDone = !!rituals?.some((r) => r.day === today && r.kind === "morning");
  const eDone = !!rituals?.some((r) => r.day === today && r.kind === "evening");
  const morningAns = rituals?.find((r) => r.day === today && r.kind === "morning")?.answers ?? {};
  const yesterdayRow = data?.days.find((d) => d.day === addDaysISO(today, -1));
  const oneThing = morningAns.task1 || yesterdayRow?.tomorrowTask || "";
  const also = [morningAns.task2, morningAns.task3].filter(Boolean) as string[];
  const streak = rituals ? ritualStreak(rituals, today) : 0;
  const pillarsToday = data?.pillars?.filter((p) => p.day === today).length ?? null;

  const yplan = year ? currentPlan(year.plans, today) : null;
  const yi = yplan ? yearInfo(yplan.startDate, today) : null;
  const birthday = year?.plans.find((p) => p.startDate === today) ?? null;

  const affirmation = affirmationForDay(today);
  const verse = dailyProverb(today);
  const seat = seatForDay(today);
  const tdState = new Map(tdLogs.map((l) => [l.todontId, l.held]));
  const habitsDone = habitRows.filter((h) => logged.has(h.id)).length;
  const todosDone = todoRows.filter((t) => t.done).length;

  return (
    <div className="space-y-4">
      <div className="pt-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">{formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 text-2xl font-semibold text-neutral-50">{greeting}, Shadrack.</h1>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {data && phase.started && !phase.finished && <Link href="/challenge" className="rounded-full bg-indigo-500/15 px-2.5 py-1 text-indigo-200">Challenge day {phase.dayNo} of {phase.total}</Link>}
          {yplan && yi?.started && !yi.finished && <Link href="/year" className="rounded-full bg-fuchsia-500/15 px-2.5 py-1 text-fuchsia-200">Year {yplan.age} · day {yi.day}</Link>}
          {streak > 0 && <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-200">{streak}-day ritual streak</span>}
        </div>
      </div>

      {birthday && (
        <Card className="border-amber-600/60 bg-gradient-to-br from-amber-500/20 to-rose-500/10">
          <p className="flex items-center gap-2 text-base font-semibold text-amber-100"><Cake size={18} /> Happy birthday! Year {birthday.age} starts today.</p>
          <Link href="/year" className="mt-1 inline-block text-sm text-neutral-200 underline">Set your theme, vision and letter</Link>
        </Card>
      )}

      {rituals !== null && (
        <div className="grid grid-cols-2 gap-2">
          <Link href="/challenge/ritual?mode=morning" className={`flex min-h-16 flex-col justify-center rounded-xl border px-4 py-3 active:opacity-80 ${mDone ? "border-emerald-800/60 bg-emerald-500/5" : "border-amber-700/50 bg-amber-500/10"}`}>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300"><Sunrise size={13} /> Morning</span>
            <span className="mt-0.5 text-sm text-neutral-100">{mDone ? "Done ✓" : "Start ritual"}</span>
          </Link>
          <Link href="/challenge/ritual?mode=evening" className={`flex min-h-16 flex-col justify-center rounded-xl border px-4 py-3 active:opacity-80 ${eDone ? "border-emerald-800/60 bg-emerald-500/5" : "border-indigo-700/50 bg-indigo-500/10"}`}>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-300"><Moon size={13} /> Evening</span>
            <span className="mt-0.5 text-sm text-neutral-100">{eDone ? "Done ✓" : "Close the day"}</span>
          </Link>
        </div>
      )}

      <Card>
        <H2 href="/challenge/ritual?mode=morning" linkLabel={oneThing ? "Change" : "Set it"}>Your one thing</H2>
        {oneThing ? (
          <>
            <p className="text-lg font-semibold leading-snug text-neutral-50">{oneThing}</p>
            {also.length > 0 && <p className="mt-1 text-sm text-neutral-400">Also: {also.join(" · ")}</p>}
          </>
        ) : (
          <p className="text-sm text-neutral-400">No decisive task yet. Set it in the morning ritual, before anything else.</p>
        )}
      </Card>

      {(() => {
        if (agent.status === "unconfigured" || agent.status === "missing") return null;
        if (agent.status !== "ok") {
          return (
            <Link href="/agent" className="flex items-center gap-3 rounded-2xl border border-indigo-800/40 bg-indigo-950/20 px-4 py-3 text-sm text-neutral-200 active:bg-indigo-950/40">
              <CalendarClock size={18} className="shrink-0 text-indigo-300" />
              <span className="flex-1">{agent.status === "disconnected" ? "Connect Google Calendar so the Day agent can plan your day" : "Day agent: reconnect Google Calendar"}</span>
              <ArrowRight size={14} className="text-neutral-500" />
            </Link>
          );
        }
        const nowMs = Date.now();
        const upcoming = agent.events.filter((e) => !e.allDay && e.end > nowMs).sort((x, y) => x.start - y.start);
        const next = upcoming[0];
        const toReview = agent.events.filter((e) => !e.allDay && e.start < nowMs && !reviewed.has(e.id)).length;
        return (
          <Card className="border-indigo-800/40">
            <H2 href="/agent" linkLabel="Open agent">Day agent</H2>
            {next ? (
              <p className="text-sm text-neutral-100"><span className="mr-2 tabular-nums text-indigo-200">{next.start <= nowMs ? "Now" : hhmm(next.start)}</span>{next.title}{upcoming.length > 1 && <span className="text-neutral-500"> · then {upcoming.length - 1} more</span>}</p>
            ) : (
              <p className="text-sm text-neutral-400">Nothing else on the calendar today.</p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/agent?v=plan" className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-sm font-medium text-white"><Sparkles size={15} /> Plan my day</Link>
              <Link href="/agent?v=track" className="flex min-h-11 items-center justify-center rounded-xl border border-neutral-700 text-sm text-neutral-200">{toReview ? `Review ${toReview}` : "Track"}</Link>
            </div>
          </Card>
        );
      })()}

      <Card className="border-amber-800/30">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300"><Sun size={13} /> Today&apos;s word</p>
        <p className="mt-1.5 text-base font-semibold leading-snug text-neutral-50">{affirmation.text}</p>
        <blockquote className="mt-3 border-l-2 border-amber-600/60 pl-3">
          <p className="text-sm italic leading-relaxed text-neutral-200">&ldquo;{verse.text}&rdquo;</p>
          <p className="mt-0.5 text-xs text-neutral-500">Proverbs {verse.chapter}:{verse.verse} · <Link href="/challenge?tab=proverbs" className="underline">what it teaches</Link></p>
        </blockquote>
        <Link href={hour >= 17 ? "/shadayu?tab=rite" : "/shadayu?tab=council7"} className="mt-3 block rounded-lg border border-[#D4A548]/30 bg-[#15161C] px-3 py-2.5 hover:bg-[#D4A548]/10">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9C8F74]">SHADAYU · {seat.name} presides today</span>
          <span className="mt-0.5 block font-serif text-sm italic text-[#EDE6D6]">&ldquo;{hour >= 17 ? NIGHTLY_QUESTION : seat.question}&rdquo;</span>
        </Link>
      </Card>

      {(() => {
        const rowCls = "flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-sm active:bg-neutral-800/60";
        const tick = (on: boolean) => on ? <CheckCircle2 size={21} className="shrink-0 text-emerald-400" /> : <Circle size={21} className="shrink-0 text-neutral-600" />;
        const list = (children: React.ReactNode) => <ul className="divide-y divide-neutral-800/80 overflow-hidden rounded-xl border border-neutral-800/80">{children}</ul>;
        const heldN = [...tdState.values()].filter(Boolean).length;
        const segs: Segment[] = [];
        if (data) segs.push({
          key: "points", label: "7 points", badge: `${score}/7`, done: score >= 7,
          content: <>{list(DAILY_CHECKS.map((c) => (
            <li key={c.key}><form action={toggleCheckToday}><input type="hidden" name="key" value={c.key} />
              <button type="submit" aria-pressed={!!checks[c.key]} className={rowCls}>{tick(!!checks[c.key])}<span className={`flex-1 ${checks[c.key] ? "text-neutral-500" : "text-neutral-100"}`}>{c.label}</span></button>
            </form></li>
          )))}<Link href="/challenge?tab=today" className="mt-2 block px-1 text-xs text-neutral-500 hover:text-neutral-300">Open the challenge day →</Link></>,
        });
        if (habitRows.length) segs.push({
          key: "habits", label: "Habits", badge: `${habitsDone}/${habitRows.length}`, done: habitsDone >= habitRows.length,
          content: <>{list(habitRows.map((h) => {
            const done = logged.has(h.id);
            return (
              <li key={h.id}><form action={toggleHabitToday}><input type="hidden" name="habitId" value={h.id} /><input type="hidden" name="isLogged" value={String(done)} />
                <button type="submit" aria-pressed={done} className={rowCls}>{tick(done)}<span className={done ? "text-neutral-500 line-through" : "text-neutral-100"}>{h.name}</span></button>
              </form></li>
            );
          }))}<Link href="/habits" className="mt-2 block px-1 text-xs text-neutral-500 hover:text-neutral-300">All habits and streaks →</Link></>,
        });
        if (tdItems && tdItems.length) segs.push({
          key: "todont", label: "To-don'ts", badge: `${heldN}/${tdItems.length}`, done: heldN >= tdItems.length,
          content: <>{list(tdItems.map((t) => {
            const st = tdState.get(t.id);
            return (
              <li key={t.id} className="flex min-h-12 items-center gap-2 px-3 py-1.5">
                <p className={`min-w-0 flex-1 text-sm leading-snug ${st === true ? "text-neutral-500" : "text-neutral-100"}`}>{t.text}</p>
                {(["held", "slipped"] as const).map((x) => {
                  const on = x === "held" ? st === true : st === false;
                  return (
                    <form key={x} action={logTodontToday}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value={x} />
                      <button type="submit" aria-label={x === "held" ? "Held the line" : "Slipped"} aria-pressed={on} className={`flex h-10 w-10 items-center justify-center rounded-full border ${on ? (x === "held" ? "border-emerald-500 bg-emerald-500 text-neutral-950" : "border-red-500 bg-red-500 text-white") : "border-neutral-700 text-neutral-500"}`}>
                        {x === "held" ? <Check size={16} strokeWidth={2.5} /> : <X size={16} strokeWidth={2.5} />}
                      </button>
                    </form>
                  );
                })}
              </li>
            );
          }))}<Link href="/todont" className="mt-2 block px-1 text-xs text-neutral-500 hover:text-neutral-300">To-don&apos;t list and history →</Link></>,
        });
        segs.push({
          key: "todos", label: "To-dos", badge: todoRows.length ? `${todosDone}/${todoRows.length}` : "+", done: todoRows.length > 0 && todosDone >= todoRows.length,
          content: (
            <div className="space-y-2">
              {todoRows.length > 0 && list(todoRows.map((t) => (
                <li key={t.id}><form action={toggleTodoToday}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="done" value={String(t.done)} />
                  <button type="submit" aria-pressed={t.done} className={rowCls}>{tick(t.done)}<span className={t.done ? "text-neutral-500 line-through" : "text-neutral-100"}>{t.title}</span></button>
                </form></li>
              )))}
              <form action={addTodoToday} className="flex gap-2">
                <Input name="title" maxLength={200} placeholder="Add a to-do for today" />
                <button type="submit" aria-label="Add" className="flex h-10 w-11 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-900"><Plus size={17} /></button>
              </form>
              <Link href="/todos" className="block px-1 text-xs text-neutral-500 hover:text-neutral-300">All to-dos →</Link>
            </div>
          ),
        });
        return <Segments id="today-lists" title="Today's lists" items={segs} />;
      })()}

      <div className="grid grid-cols-2 gap-2 text-sm">
        {pillarsToday !== null && <Link href="/challenge?tab=pillars" className="rounded-xl border border-neutral-800 px-4 py-3 text-neutral-300 active:bg-neutral-800"><span className="block text-lg font-semibold text-neutral-50">{pillarsToday}/10</span>pillars today</Link>}
        {yplan && yi && <Link href="/year" className="rounded-xl border border-neutral-800 px-4 py-3 text-neutral-300 active:bg-neutral-800"><span className="block text-lg font-semibold text-neutral-50">{yi.daysLeft}</span>days to {yplan.age + 1}</Link>}
        <Link href="/entries" className="rounded-xl border border-neutral-800 px-4 py-3 text-neutral-300 active:bg-neutral-800"><span className="block font-semibold text-neutral-50">Entries</span>everything logged</Link>
        <Link href="/dashboard" className="rounded-xl border border-neutral-800 px-4 py-3 text-neutral-300 active:bg-neutral-800"><span className="block font-semibold text-neutral-50">Overview</span>stats and insights</Link>
      </div>
    </div>
  );
}
