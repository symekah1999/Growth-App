import Link from "next/link";
import { AlertTriangle, ArrowUpRight, ChevronDown, Flame, Gauge, Target, TrendingUp } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { GROUPS, loadTracker, STATUS, type PracticeStat } from "@/lib/tracker";
import { addDaysISO, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { PendingButton } from "@/components/PendingButton";
import { saveTrackerSettings } from "./actions";

export const metadata = { title: "Practice tracker · Growth OS" };

const VIEWS: Omit<TabItem, "href">[] = [
  { key: "overview", label: "This week", icon: "today", hint: "Every practice measured the same way: days done against your weekly target, streak and status." },
  { key: "grid", label: "12 weeks", icon: "insights", hint: "Each practice week by week. Darker means closer to the target." },
  { key: "settings", label: "Targets", icon: "manage", hint: "Set how many days a week each practice should happen, and hide what you don't track." },
];
const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const groupOf = (k: string) => GROUPS.find((g) => g.key === k)!;

function Pill({ s }: { s: PracticeStat }) {
  const st = STATUS[s.status];
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${st.cls}`}>{st.label}</span>;
}

function WeekDots({ s, color, compact }: { s: PracticeStat; color: string; compact?: boolean }) {
  if (compact) {
    if (s.weekly) return <span className="text-[11px] text-neutral-500">{s.thisWeek ? "Done this week" : "Due this week"}</span>;
    return (
      <span className="flex items-center gap-[3px]" aria-hidden="true">
        {s.week.map((d, i) => (
          <span key={i} className={`block h-2 w-2 rounded-[2px] ${d === null ? "border border-neutral-800" : d ? "" : "bg-neutral-800"}`} style={d ? { background: color } : undefined} />
        ))}
      </span>
    );
  }
  if (s.weekly) {
    return (
      <span className="text-xs text-neutral-400">{s.thisWeek ? "Done this week" : "Not yet this week"}</span>
    );
  }
  return (
    <span className="flex items-center gap-1" aria-label={`${s.thisWeek} of 7 days this week`}>
      {s.week.map((d, i) => (
        <span key={i} className="flex flex-col items-center gap-0.5">
          <span
            className={`block h-3.5 w-3.5 rounded-[4px] ${d === null ? "border border-dashed border-neutral-800" : d ? "" : "bg-neutral-800"}`}
            style={d ? { background: color, boxShadow: `0 0 8px -2px ${color}` } : undefined}
          />
          <span className="text-[8px] leading-none text-neutral-600">{DOW[i]}</span>
        </span>
      ))}
    </span>
  );
}

function Grid({ s, color }: { s: PracticeStat; color: string }) {
  return (
    <div className="flex gap-[3px]" role="img" aria-label={`${s.label}: last 12 weeks`}>
      {s.grid.map((col, w) => (
        <div key={w} className="flex flex-col gap-[3px]">
          {col.map((c) => (
            <span
              key={c.day}
              title={`${formatDate(c.day, { weekday: "short", day: "numeric", month: "short" })}${c.done ? " · done" : ""}`}
              className={`block h-2.5 w-2.5 rounded-[2px] ${c.done === null ? "bg-transparent" : c.done ? "" : "bg-neutral-800/80"}`}
              style={c.done ? { background: color } : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function PracticeRow({ s }: { s: PracticeStat }) {
  const g = groupOf(s.group);
  const pct = Math.min(100, Math.round((s.thisWeek / s.target) * 100));
  return (
    <details className="group rounded-xl border border-neutral-800/80 bg-neutral-900/50 transition-colors open:bg-neutral-900/80 hover:border-neutral-700">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-3 sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: g.color }} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-neutral-100">{s.label}</span>
            <span className="sm:hidden"><Pill s={s} /></span>
          </span>
          <span className="mt-0.5 hidden truncate text-[11px] text-neutral-500 sm:block">{s.rule}</span>
          <span className="mt-1.5 block sm:hidden"><WeekDots s={s} color={g.color} compact /></span>
        </span>
        <span className="hidden md:block"><WeekDots s={s} color={g.color} /></span>
        <span className="w-16 shrink-0 text-right">
          <span className="block text-sm font-semibold tabular-nums text-neutral-100">
            {s.thisWeek}
            <span className="text-neutral-500">/{s.target}</span>
          </span>
          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-neutral-800">
            <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: g.color }} />
          </span>
        </span>
        <span className="hidden w-14 shrink-0 items-center justify-end gap-1 text-xs tabular-nums text-neutral-300 sm:flex" title={`Current streak (${s.streakUnit}s)`}>
          <Flame size={13} className={s.streak ? "text-amber-400" : "text-neutral-700"} />
          {s.streak}
          <span className="text-neutral-600">{s.streakUnit === "day" ? "d" : "w"}</span>
        </span>
        <span className="hidden w-24 shrink-0 justify-end sm:flex"><Pill s={s} /></span>
        <ChevronDown size={16} className="shrink-0 text-neutral-600 transition-transform group-open:rotate-180" />
      </summary>

      <div className="border-t border-neutral-800/80 px-3 pb-4 pt-3 sm:px-4">
        <div className="mb-3 md:hidden"><WeekDots s={s} color={g.color} /></div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="overflow-x-auto" data-noswipe>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">Last 12 weeks</p>
            <Grid s={s} color={g.color} />
          </div>
          <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-xs sm:max-w-xs">
            <div><dt className="text-neutral-500">Current streak</dt><dd className="font-semibold text-neutral-100">{s.streak} {s.streakUnit}{s.streak === 1 ? "" : "s"}</dd></div>
            <div><dt className="text-neutral-500">Best streak</dt><dd className="font-semibold text-neutral-100">{s.best} {s.streakUnit}{s.best === 1 ? "" : "s"}</dd></div>
            <div><dt className="text-neutral-500">Last 4 weeks</dt><dd className="font-semibold text-neutral-100">{s.adherence}% of target</dd></div>
            <div><dt className="text-neutral-500">Last done</dt><dd className="font-semibold text-neutral-100">{s.last ? formatDate(s.last, { weekday: "short", day: "numeric", month: "short" }) : "—"}</dd></div>
            <div><dt className="text-neutral-500">Target</dt><dd className="font-semibold text-neutral-100">{s.weekly ? "Once a week" : `${s.target} day${s.target === 1 ? "" : "s"} a week`}</dd></div>
            <div className="flex items-end">
              <Link href={s.href} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-1.5 font-medium text-neutral-200 hover:bg-neutral-800">
                Open {s.label} <ArrowUpRight size={12} />
              </Link>
            </div>
          </dl>
        </div>
      </div>
    </details>
  );
}

export default async function TrackerPage({ searchParams }: { searchParams: Promise<{ v?: string; g?: string; saved?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = VIEWS.some((x) => x.key === sp.v) ? sp.v! : "overview";
  const nav: TabItem[] = VIEWS.map((x) => ({ ...x, href: `/tracker?v=${x.key}` }));
  const t = await loadTracker(user.id);
  const group = GROUPS.some((g) => g.key === sp.g) ? sp.g : null;
  const list = t.shown.filter((s) => !group || s.group === group);
  const sunday = addDaysISO(t.monday, 6);

  let body: React.ReactNode;

  if (view === "overview") {
    const R = 30, C = 2 * Math.PI * R;
    const trendMax = Math.max(100, ...t.trend);
    body = (
      <div className="space-y-5">
        {/* Summary */}
        <section className="sci-card grid gap-4 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:grid-cols-[auto_1fr] sm:p-5">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0">
              <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
                <circle cx="36" cy="36" r={R} fill="none" stroke="rgb(38 38 38)" strokeWidth="7" />
                <circle cx="36" cy="36" r={R} fill="none" stroke="url(#trk)" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - t.score / 100)} />
                <defs><linearGradient id="trk" x1="0" x2="1"><stop offset="0" stopColor="#818cf8" /><stop offset="1" stopColor="#34d399" /></linearGradient></defs>
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold leading-none text-neutral-50">{t.score}%</span>
                <span className="mt-0.5 text-[9px] uppercase tracking-wider text-neutral-500">pace</span>
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
                {formatDate(t.monday, { day: "numeric", month: "short" })} – {formatDate(sunday, { day: "numeric", month: "short" })} · day {t.elapsed} of 7
              </p>
              <p className="mt-1 text-base font-semibold text-neutral-50">{t.onTrack} of {t.shown.length} practices on track</p>
              <p className="text-xs text-neutral-400">Pace score: how close each practice is to where it should be by today.</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:pl-4 sm:[border-left:1px_solid_rgb(38_38_38)]">
            <div className="rounded-xl bg-neutral-950/40 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-neutral-500"><Target size={11} /> On track</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-300">{t.onTrack}<span className="text-sm text-neutral-500">/{t.shown.length}</span></p>
            </div>
            <div className="rounded-xl bg-neutral-950/40 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-neutral-500"><AlertTriangle size={11} /> Attention</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-amber-300">{t.attention.length}</p>
            </div>
            <div className="rounded-xl bg-neutral-950/40 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-neutral-500"><Flame size={11} /> Top streak</p>
              <p className="mt-0.5 truncate text-lg font-semibold tabular-nums text-neutral-100">{t.topStreak ? `${t.topStreak.streak}${t.topStreak.streakUnit === "day" ? "d" : "w"}` : "—"}</p>
              {t.topStreak && <p className="truncate text-[10px] text-neutral-500">{t.topStreak.label}</p>}
            </div>
            <div className="col-span-3 rounded-xl bg-neutral-950/40 px-3 py-2.5">
              <p className="mb-1.5 flex items-center gap-1 text-[10px] uppercase tracking-wide text-neutral-500"><TrendingUp size={11} /> Weekly score, last 12 weeks</p>
              <div className="flex h-10 items-end gap-1">
                {t.trend.map((v, i) => (
                  <span key={i} title={`${v}%`} className={`flex-1 rounded-t-sm ${i === t.trend.length - 1 ? "bg-indigo-400" : "bg-neutral-700"}`} style={{ height: `${Math.max(4, (v / trendMax) * 100)}%` }} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Needs attention */}
        {t.attention.length > 0 && !group && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300"><AlertTriangle size={12} /> Needs attention</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {t.attention.slice(0, 4).map((s) => (
                <Link key={s.key} href={s.href} className="flex items-center gap-3 rounded-xl border border-amber-900/50 bg-amber-950/15 px-3 py-2.5 hover:bg-amber-950/30">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-neutral-100">{s.label}</span>
                    <span className="block text-[11px] text-neutral-400">
                      {s.status === "dormant" ? `Last done ${s.last ? formatDate(s.last, { day: "numeric", month: "short" }) : "never"}` : `${s.thisWeek} of ${s.target} this week · ${Math.max(0, s.target - s.thisWeek)} to go`}
                    </span>
                  </span>
                  <Pill s={s} />
                  <ArrowUpRight size={14} className="shrink-0 text-neutral-500" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Group filter */}
        <nav aria-label="Filter by area" className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" data-noswipe>
          <Link href="/tracker" className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${!group ? "border-indigo-500/60 bg-indigo-600/15 text-indigo-100" : "border-neutral-800 text-neutral-400 hover:text-neutral-200"}`}>All · {t.shown.length}</Link>
          {GROUPS.map((g) => {
            const n = t.shown.filter((s) => s.group === g.key).length;
            if (!n) return null;
            return (
              <Link key={g.key} href={`/tracker?g=${g.key}`} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${group === g.key ? "border-neutral-500 bg-neutral-800 text-neutral-100" : "border-neutral-800 text-neutral-400 hover:text-neutral-200"}`}>
                <span className="h-2 w-2 rounded-full" style={{ background: g.color }} /> {g.label} · {n}
              </Link>
            );
          })}
        </nav>

        {/* Practices by area */}
        {GROUPS.filter((g) => list.some((s) => s.group === g.key)).map((g) => {
          const items = list.filter((s) => s.group === g.key);
          const ok = items.filter((s) => s.status === "done" || s.status === "ontrack").length;
          return (
            <section key={g.key}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                  <span className="h-2 w-2 rounded-full" style={{ background: g.color }} /> {g.label}
                </h2>
                <span className="text-[11px] text-neutral-500">{ok} of {items.length} on track</span>
              </div>
              <div className="hidden px-4 pb-1.5 text-[10px] uppercase tracking-wide text-neutral-600 md:flex md:items-center md:gap-3">
                <span className="w-1" />
                <span className="flex-1">Practice</span>
                <span className="w-[8.25rem] text-center">This week</span>
                <span className="w-16 text-right">Days</span>
                <span className="w-14 text-right">Streak</span>
                <span className="w-24 text-right">Status</span>
                <span className="w-4" />
              </div>
              <div className="space-y-1.5">{items.map((s) => <PracticeRow key={s.key} s={s} />)}</div>
            </section>
          );
        })}
        {list.length === 0 && <p className="rounded-xl border border-dashed border-neutral-800 px-4 py-6 text-center text-sm text-neutral-500">Nothing to show. Turn practices on under Targets.</p>}
      </div>
    );
  } else if (view === "grid") {
    const weeks = t.shown[0]?.weekly12.map((_, i) => addDaysISO(t.monday, -7 * (11 - i))) ?? [];
    body = (
      <div className="sci-card overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/60">
        <div className="overflow-x-auto" data-noswipe>
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-800 text-[10px] uppercase tracking-wide text-neutral-500">
                <th className="sticky left-0 z-[1] bg-neutral-900 px-3 py-2 text-left font-semibold">Practice</th>
                {weeks.map((w, i) => (
                  <th key={w} className={`px-1 py-2 text-center font-medium ${i === weeks.length - 1 ? "text-indigo-300" : ""}`}>{i === weeks.length - 1 ? "Now" : formatDate(w, { day: "numeric", month: "short" })}</th>
                ))}
                <th className="px-3 py-2 text-right font-semibold">4-wk</th>
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((g) => {
                const items = t.shown.filter((s) => s.group === g.key);
                if (!items.length) return null;
                return [
                  <tr key={g.key}><td colSpan={weeks.length + 2} className="sticky left-0 bg-neutral-950/40 px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: g.color }}>{g.label}</td></tr>,
                  ...items.map((s) => (
                    <tr key={s.key} className="border-b border-neutral-800/50 last:border-0">
                      <td className="sticky left-0 z-[1] max-w-[11rem] truncate bg-neutral-900 px-3 py-1.5 text-neutral-200"><Link href={s.href} className="hover:underline">{s.label}</Link></td>
                      {s.weekly12.map((n, i) => {
                        const r = Math.min(1, n / s.target);
                        return (
                          <td key={i} className="px-1 py-1.5 text-center">
                            <span
                              title={`${n}/${s.target}`}
                              className="mx-auto flex h-6 w-8 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums"
                              style={{ background: n ? `color-mix(in oklab, ${g.color} ${Math.round(18 + r * 70)}%, transparent)` : "rgb(38 38 38 / 0.6)", color: r >= 0.6 ? "#0a0a0a" : "rgb(212 212 212)" }}
                            >
                              {n || ""}
                            </span>
                          </td>
                        );
                      })}
                      <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${s.adherence >= 80 ? "text-emerald-300" : s.adherence >= 50 ? "text-amber-300" : "text-rose-300"}`}>{s.adherence}%</td>
                    </tr>
                  )),
                ];
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-neutral-800 px-3 py-2 text-[11px] text-neutral-500">Numbers are days done that week (weekly practices: 1 = done). 4-wk = share of target reached over the last four full weeks.</p>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        {sp.saved && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">Targets saved.</p>}
        {!t.ready && (
          <div className="rounded-2xl border border-amber-800/50 bg-amber-950/20 p-4 text-sm text-amber-100">
            <p className="font-semibold">One-time setup needed to save your own targets</p>
            <p className="mt-1 text-amber-100/80">Run <code className="rounded bg-neutral-900 px-1">drizzle/manual/tracker.sql</code> in the Neon SQL editor. The tracker already works with the default targets.</p>
          </div>
        )}
        <form action={saveTrackerSettings} className="sci-card overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/60">
          {GROUPS.map((g) => (
            <fieldset key={g.key} className="border-b border-neutral-800/80 px-4 py-3 last:border-0">
              <legend className="sr-only">{g.label}</legend>
              <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: g.color }}>
                <span className="h-2 w-2 rounded-full" style={{ background: g.color }} /> {g.label}
              </p>
              <div className="divide-y divide-neutral-800/60">
                {t.stats.filter((s) => s.group === g.key).map((s) => (
                  <div key={s.key} className="flex items-center gap-3 py-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <input type="checkbox" name={`show_${s.key}`} defaultChecked={!s.hidden} className="h-4 w-4 shrink-0 accent-indigo-500" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-neutral-100">{s.label}</span>
                        <span className="block truncate text-[11px] text-neutral-500">{s.rule}</span>
                      </span>
                    </label>
                    {s.weekly ? (
                      <span className="w-28 shrink-0 text-right text-xs text-neutral-500">Once a week</span>
                    ) : (
                      <select name={`t_${s.key}`} defaultValue={s.target} aria-label={`${s.label} target`} className="w-28 shrink-0 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-neutral-200">
                        {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n === 7 ? "Every day" : `${n} day${n === 1 ? "" : "s"} / week`}</option>)}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="sticky-save px-4 pb-3">
            <PendingButton pending="Saving…" className="flex h-11 w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">Save targets</PendingButton>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Practice tracker"
        subtitle="Rules to live by, SHADAYU, rituals, Proverbs, habits, deep work, training and more, measured against one standard."
        action={<Link href="/map" className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 px-3 py-2 text-xs text-neutral-300 hover:bg-neutral-800"><Gauge size={13} /> System map</Link>}
      />
      <TabNav tabs={nav} active={view} />
      {body}
      <TabFooter tabs={nav} active={view} />
    </div>
  );
}
