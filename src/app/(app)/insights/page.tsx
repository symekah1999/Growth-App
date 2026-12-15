import Link from "next/link";
import { Activity, ArrowUpRight, BarChart3, CalendarCheck, ChevronLeft, ChevronRight, Compass, LayoutDashboard, Lightbulb, Medal, TrendingUp, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { findPatterns } from "@/lib/patterns";
import { monthlyReport, monthRange, shiftMonth } from "@/lib/monthly";
import { GROUPS } from "@/lib/tracker";
import { nairobiToday } from "@/lib/challenge";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { PrintButton } from "@/components/PrintButton";

export const metadata = { title: "Insights · Growth OS" };

const VIEWS: Omit<TabItem, "href">[] = [
  { key: "hub", label: "Overview", icon: "hub", hint: "Every way of looking back, in one place." },
  { key: "patterns", label: "Patterns", icon: "ideas", hint: "What your own data says works for you — comparisons over the last 90 days." },
  { key: "month", label: "Monthly report", icon: "month", hint: "One month on one page. Save it as a PDF to keep." },
];

const TILES = [
  { href: "/tracker", label: "Practice tracker", icon: Activity, blurb: "Every practice against its weekly target" },
  { href: "/review", label: "Weekly review & coach", icon: CalendarCheck, blurb: "Sunday look-back and the AI coach" },
  { href: "/dashboard", label: "Overview numbers", icon: LayoutDashboard, blurb: "All your numbers on one page" },
  { href: "/progress", label: "Progress", icon: Trophy, blurb: "Life score, streaks and achievements" },
  { href: "/trends", label: "Trends", icon: TrendingUp, blurb: "Charts over weeks and months" },
  { href: "/character", label: "Character sheet", icon: Medal, blurb: "Levels and stats, earned by doing" },
];

const fmtMoney = (pairs: [string, number][]) => (pairs.length ? pairs.map(([c, n]) => `${c} ${Math.round(n).toLocaleString()}`).join(" · ") : "—");

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ v?: string; m?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = VIEWS.some((x) => x.key === sp.v) ? sp.v! : "hub";
  const nav: TabItem[] = VIEWS.map((x) => ({ ...x, href: `/insights?v=${x.key}` }));
  const thisMonth = nairobiToday().slice(0, 7);

  let body: React.ReactNode;
  if (view === "hub") {
    const { patterns } = await findPatterns(user.id);
    body = (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {TILES.map((t) => (
            <Link key={t.href} href={t.href} className="sci-card group flex min-h-[7rem] flex-col justify-between rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3.5 hover:border-indigo-500/50">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-200"><t.icon size={18} /></span>
              <span>
                <span className="block text-sm font-semibold text-neutral-50">{t.label}</span>
                <span className="block text-xs text-neutral-500">{t.blurb}</span>
              </span>
            </Link>
          ))}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link href="/insights?v=patterns" className="sci-card flex items-start gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 hover:border-amber-500/40">
            <Lightbulb size={20} className="mt-0.5 shrink-0 text-amber-300" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-neutral-50">Patterns</span>
              <span className="block text-xs text-neutral-400">{patterns.length ? patterns[0].title : "Not enough data yet — patterns appear as your days add up."}</span>
              {patterns.length > 1 && <span className="mt-1 block text-[11px] text-neutral-500">+{patterns.length - 1} more</span>}
            </span>
          </Link>
          <Link href={`/insights?v=month&m=${thisMonth}`} className="sci-card flex items-start gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 hover:border-emerald-500/40">
            <BarChart3 size={20} className="mt-0.5 shrink-0 text-emerald-300" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-neutral-50">Monthly report</span>
              <span className="block text-xs text-neutral-400">{formatDate(`${thisMonth}-01`, { month: "long", year: "numeric" })} so far — practices, goals, recovery, money and more on one page.</span>
            </span>
          </Link>
        </div>
      </div>
    );
  } else if (view === "patterns") {
    const { patterns, days } = await findPatterns(user.id);
    body = (
      <div className="space-y-3">
        {patterns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-800 px-5 py-8 text-center">
            <Compass size={24} className="mx-auto text-neutral-600" />
            <p className="mt-2 text-sm text-neutral-300">No clear patterns yet.</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-neutral-500">Patterns need at least four days on each side of a comparison — keep the rituals, check-ins, journal moods and Day agent tracking going and they&apos;ll appear here.</p>
          </div>
        ) : (
          patterns.map((p) => (
            <article key={p.key} className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300">{p.area}</p>
              <h2 className="mt-1 text-base font-semibold text-neutral-50">{p.title}</h2>
              <p className="mt-1 text-sm text-neutral-400">{p.detail}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[p.a, p.b].map((x, i) => (
                  <div key={i} className={`rounded-xl border px-3 py-2 ${i === 0 ? "border-indigo-800/60 bg-indigo-950/20" : "border-neutral-800 bg-neutral-950/40"}`}>
                    <p className="text-[11px] text-neutral-500">{x.label}</p>
                    <p className="text-xl font-semibold tabular-nums text-neutral-50">{x.value}</p>
                    <p className="text-[10px] text-neutral-600">{x.n} days</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-neutral-300"><span className="font-semibold text-emerald-300">Try: </span>{p.tip}</p>
            </article>
          ))
        )}
        <p className="text-center text-[11px] text-neutral-600">Based on the last {days} days. These are patterns in your own history — clues to test, not proven causes.</p>
      </div>
    );
  } else {
    const m = sp.m && /^\d{4}-\d{2}$/.test(sp.m) && sp.m <= thisMonth ? sp.m : thisMonth;
    const r = await monthlyReport(user.id, m);
    const { start } = monthRange(m);
    const groupColor = (g: string) => GROUPS.find((x) => x.key === g)?.color ?? "#818cf8";
    const block = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5";
    const h = "mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400";
    body = (
      <div className="print-area space-y-4">
        <div className="no-print flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Link href={`/insights?v=month&m=${shiftMonth(m, -1)}`} aria-label="Previous month" className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 hover:bg-neutral-800"><ChevronLeft size={16} /></Link>
            {m < thisMonth ? <Link href={`/insights?v=month&m=${shiftMonth(m, 1)}`} aria-label="Next month" className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 hover:bg-neutral-800"><ChevronRight size={16} /></Link> : <span className="w-9" />}
          </div>
          <PrintButton />
        </div>

        <section className={`${block} sci-card`}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">Growth OS · Monthly report</p>
          <h2 className="mt-1 text-2xl font-semibold text-neutral-50">{formatDate(start, { month: "long", year: "numeric" })}</h2>
          <p className="text-xs text-neutral-500">{r.inProgress ? `In progress — ${r.elapsed} of ${r.days} days` : `${r.days} days`} · prepared {formatDate(nairobiToday(), { day: "numeric", month: "short", year: "numeric" })}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { k: "Practice score", v: `${r.practiceScore}%` },
              { k: "Goals completed", v: String(r.goals.completed.length) },
              { k: "Habit check-ins", v: String(r.habits.checkins) },
              { k: "Training sessions", v: String(r.training) },
            ].map((x) => (
              <div key={x.k} className="rounded-xl border border-neutral-800 bg-neutral-950/40 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-neutral-500">{x.k}</dt>
                <dd className="text-xl font-semibold tabular-nums text-neutral-50">{x.v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={block}>
          <h3 className={h}>Practices</h3>
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {r.practices.map((p) => (
              <li key={p.key} className="text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-neutral-200">{p.label}</span>
                  <span className="shrink-0 text-xs tabular-nums text-neutral-400">{p.weekly ? `${p.done} wk` : `${p.done}/${p.expected} days`} · {p.rate}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-800"><div className="print-bar h-full rounded-full" style={{ width: `${p.rate}%`, background: groupColor(p.group) }} /></div>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className={block}>
            <h3 className={h}>Goals</h3>
            <p className="text-sm text-neutral-300">{r.goals.completed.length ? `Completed: ${r.goals.completed.join(", ")}.` : "No goals completed this month."}</p>
            <p className="mt-1 text-xs text-neutral-500">{r.goals.milestonesDone} milestones ticked · {r.goals.rescheduled} deadline{r.goals.rescheduled === 1 ? "" : "s"} moved · {r.goals.resets} reset{r.goals.resets === 1 ? "" : "s"}</p>
            {r.goals.active.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {r.goals.active.slice(0, 6).map((g) => (
                  <li key={g.title} className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate text-neutral-200">{g.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-neutral-400">{g.progress}%{g.targetDate ? ` · due ${formatDate(g.targetDate, { day: "numeric", month: "short" })}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={block}>
            <h3 className={h}>Recovery</h3>
            {r.recovery.length === 0 ? <p className="text-sm text-neutral-500">No trackers.</p> : (
              <ul className="space-y-2">
                {r.recovery.map((t) => (
                  <li key={t.name} className="text-sm">
                    <div className="flex items-baseline justify-between gap-2"><span className="text-neutral-200">{t.name}</span><span className="text-xs tabular-nums text-neutral-400">{t.clean}/{t.of} clean days</span></div>
                    <p className="text-xs text-neutral-500">{t.resets ? `${t.resets} reset${t.resets === 1 ? "" : "s"}` : "No resets"}{t.craving !== null ? ` · average craving ${t.craving}/5` : ""} · now day {t.current}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={block}>
            <h3 className={h}>Habits</h3>
            {r.habits.list.length === 0 ? <p className="text-sm text-neutral-500">No habits.</p> : (
              <ul className="space-y-1.5">
                {r.habits.list.slice(0, 8).map((x) => (
                  <li key={x.name} className="flex items-baseline justify-between gap-2 text-sm"><span className="truncate text-neutral-200">{x.name}</span><span className="text-xs tabular-nums text-neutral-400">{x.n} · {x.rate}%</span></li>
                ))}
              </ul>
            )}
          </section>

          <section className={block}>
            <h3 className={h}>Work, money and the record</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div><dt className="text-xs text-neutral-500">Deep-work blocks</dt><dd className="text-neutral-100">{r.challenge.deepBlocks}</dd></div>
              <div><dt className="text-xs text-neutral-500">Daily score</dt><dd className="text-neutral-100">{r.challenge.avgScore !== null ? `${r.challenge.avgScore}/7 over ${r.challenge.daysScored} days` : "—"}</dd></div>
              <div><dt className="text-xs text-neutral-500">To-dos finished</dt><dd className="text-neutral-100">{r.record.todos}</dd></div>
              <div><dt className="text-xs text-neutral-500">Journal</dt><dd className="text-neutral-100">{r.record.journalEntries} entries · {r.record.journal} days</dd></div>
              <div><dt className="text-xs text-neutral-500">Gratitudes</dt><dd className="text-neutral-100">{r.record.gratitude}</dd></div>
              <div><dt className="text-xs text-neutral-500">Lessons</dt><dd className="text-neutral-100">{r.record.lessons.length}</dd></div>
              <div><dt className="text-xs text-neutral-500">Saved</dt><dd className="text-neutral-100">{fmtMoney(r.money.saved)}</dd></div>
              <div><dt className="text-xs text-neutral-500">Debt paid</dt><dd className="text-neutral-100">{fmtMoney(r.money.paid)}</dd></div>
            </dl>
          </section>
        </div>

        {(r.record.lessons.length > 0 || r.coach.length > 0) && (
          <section className={block}>
            <h3 className={h}>In words</h3>
            {r.coach.map((c) => <p key={c.week} className="mb-1.5 text-sm text-neutral-300"><span className="text-xs text-neutral-500">Week of {formatDate(c.week, { day: "numeric", month: "short" })}: </span>{c.headline}</p>)}
            {r.record.lessons.length > 0 && (
              <ul className="mt-2 space-y-1">{r.record.lessons.slice(0, 6).map((l, i) => <li key={i} className="text-sm italic text-neutral-300">“{l}”</li>)}</ul>
            )}
          </section>
        )}
        <p className="no-print text-center text-[11px] text-neutral-600">Tip: Save as PDF keeps a copy outside the app. <Link href="/setup#backups" className="underline">Backups <ArrowUpRight size={10} className="inline" /></Link></p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print"><PageHeader title="Insights" subtitle="Look back with clear eyes: your tracker, reviews, patterns and the monthly report in one place." /></div>
      <div className="no-print"><TabNav tabs={nav} active={view} /></div>
      {body}
      <div className="no-print"><TabFooter tabs={nav} active={view} /></div>
    </div>
  );
}
