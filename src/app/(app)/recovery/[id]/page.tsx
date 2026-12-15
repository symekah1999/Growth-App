import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Award, BookHeart, CheckCircle2, Flag, HeartHandshake, LifeBuoy, Phone, RotateCcw, ShieldAlert, Timer, Wind } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/utils";
import { attemptsOf, calendarOf, CRAVING, cravingOf, lines, loadOne, milestonesOf, PLAN_FIELDS } from "@/lib/recovery";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { PendingButton } from "@/components/PendingButton";
import { InsightList } from "@/components/InsightList";
import { TrendLine } from "@/components/charts/TrendLine";
import { addCheckin, archiveTracker, deleteTracker, logReset, reactivateTracker, savePlan, updateTracker } from "../actions";

const TABS: Omit<TabItem, "href">[] = [
  { key: "today", label: "Today", icon: "today", hint: "Your count, today's check-in, and what to do if a craving hits right now." },
  { key: "progress", label: "Progress", icon: "insights", hint: "Milestones with their dates, the 13-week calendar and how cravings are trending." },
  { key: "plan", label: "Plan", icon: "shield", hint: "Your relapse-prevention plan: reasons, triggers, warning signs, what you do instead and who you call." },
  { key: "history", label: "History", icon: "history", hint: "Every attempt and every check-in. Nothing is erased by a reset." },
  { key: "manage", label: "Manage", icon: "manage", hint: "Name, target and start date; archive or delete." },
];

const field = "w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-[16px] text-neutral-100 placeholder:text-neutral-600 focus:border-emerald-500 focus:outline-none sm:text-sm";
const panel = "sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5";
const h2 = "mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400";

export default async function RecoveryTrackerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; saved?: string; reset?: string; new?: string; confirm?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const data = await loadOne(user.id, id);
  if (!data) notFound();
  const { tracker: t, resets, checkins, plan, planReady, s } = data;
  const today = todayISO();
  const tab = TABS.some((x) => x.key === sp.tab) ? sp.tab! : "today";
  const nav: TabItem[] = TABS.map((x) => ({ ...x, href: `/recovery/${id}?tab=${x.key}` }));
  const checkinAction = addCheckin.bind(null, id);
  const todayC = s.todayCheckin;
  const reasons = lines(plan?.reasons).length ? lines(plan?.reasons) : lines(t.notes);
  const support = lines(plan?.support);
  const coping = lines(plan?.coping);

  // ---- header: the count -------------------------------------------------------------
  const R = 46, C = 2 * Math.PI * R;
  const header = (
    <section className="relative mb-4 overflow-hidden rounded-3xl border border-emerald-900/40 bg-[radial-gradient(ellipse_at_20%_0%,rgba(16,185,129,0.18),transparent_55%),linear-gradient(to_bottom_right,#0b1412,#0a0a0a)] p-5 sm:p-6">
      <Link href="/recovery" className="mb-3 inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-200"><ArrowLeft size={13} /> Recovery</Link>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="relative h-36 w-36 shrink-0 self-center sm:self-auto">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(30 41 38)" strokeWidth="7" />
            <circle cx="50" cy="50" r={R} fill="none" stroke="url(#rg)" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0.01, s.pct / 100))} />
            <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">Day</span>
            <span className="text-5xl font-bold leading-none tabular-nums text-white">{s.current.toLocaleString()}</span>
            <span className="mt-1 text-[10px] text-neutral-500">of {t.targetDays.toLocaleString()}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">{t.active ? "Recovery" : "Archived"}</p>
          <h1 className="text-3xl font-semibold tracking-tight text-white">{t.name}</h1>
          <p className="mt-1 text-sm text-neutral-400">Day one: {formatDate(t.startDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { k: "Of target", v: `${s.pct}%` },
              { k: "Longest", v: `${s.longest.toLocaleString()}d` },
              { k: "All clean days", v: s.total.toLocaleString() },
              { k: s.next ? `To day ${s.next.day}` : "Target", v: s.next ? `${s.next.left}d` : "Reached" },
            ].map((x) => (
              <div key={x.k} className="rounded-xl border border-white/5 bg-black/20 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-neutral-500">{x.k}</dt>
                <dd className="text-lg font-semibold tabular-nums text-neutral-50">{x.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );

  let body: React.ReactNode;

  if (tab === "today") {
    body = (
      <div className="space-y-4">
        {sp.reset && <p className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-100" role="status">Reset logged. Today is day one again, and every day before it still counts. Follow your &ldquo;If I slip&rdquo; plan, then go gently.</p>}

        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          {/* Check-in */}
          <section className={panel}>
            <h2 className={h2}><CheckCircle2 size={13} className="text-emerald-300" /> Today&apos;s check-in</h2>
            <form action={checkinAction} className="space-y-3">
              <input type="hidden" name="checkinDate" value={today} />
              <fieldset>
                <legend className="mb-2 text-sm text-neutral-300">How strong is the craving today?</legend>
                <div className="grid grid-cols-5 gap-1.5">
                  {CRAVING.map((c) => (
                    <label key={c.n} className="cursor-pointer">
                      <input type="radio" name="cravingLevel" value={c.n} defaultChecked={todayC?.cravingLevel === c.n} className="peer sr-only" />
                      <span className="flex flex-col items-center gap-1 rounded-xl border border-neutral-800 bg-neutral-950/60 px-1 py-2.5 text-[11px] text-neutral-400 transition peer-checked:border-neutral-400 peer-checked:bg-neutral-800 peer-checked:text-neutral-50 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500">
                        <span className={`h-3 w-3 rounded-full ${c.cls}`} />
                        {c.label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <textarea name="note" defaultValue={todayC?.note ?? ""} rows={3} maxLength={2000} placeholder="What's today been like? Anything that made it easier or harder?" className={field} />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-neutral-500">{todayC ? `Saved ${cravingOf(todayC.cravingLevel)?.label.toLowerCase() ?? ""} today — saving again updates it.` : "Optional. Your day count never depends on it."}</span>
                <PendingButton pending="Saving…" className="inline-flex h-10 shrink-0 items-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">{todayC ? "Update" : "Check in"}</PendingButton>
              </div>
            </form>
          </section>

          {/* Craving now */}
          <section className="rounded-2xl border border-rose-900/50 bg-gradient-to-br from-rose-950/30 to-neutral-900/60 p-4 sm:p-5">
            <h2 className={`${h2} text-rose-300`}><LifeBuoy size={13} /> Craving right now?</h2>
            <p className="mb-3 text-sm text-neutral-300">A craving rises, peaks and passes, usually within 15 to 30 minutes. You only need to get through this one.</p>
            <ol className="space-y-2 text-sm">
              <li className="flex gap-3"><Timer size={16} className="mt-0.5 shrink-0 text-rose-300" /><span><b className="text-neutral-100">Delay 15 minutes.</b> <span className="text-neutral-400">Decide nothing until the timer ends.</span> <Link href="/focus" className="text-rose-200 underline">Start a timer</Link></span></li>
              <li className="flex gap-3"><Wind size={16} className="mt-0.5 shrink-0 text-rose-300" /><span><b className="text-neutral-100">Breathe and move.</b> <span className="text-neutral-400">Box breathing 4-4-4-4, then change rooms or step outside.</span></span></li>
              <li className="flex gap-3"><BookHeart size={16} className="mt-0.5 shrink-0 text-rose-300" /><span><b className="text-neutral-100">Read your reasons.</b>{reasons.length ? <span className="text-neutral-400"> {reasons.slice(0, 3).join(" · ")}</span> : <Link href={`/recovery/${id}?tab=plan`} className="ml-1 text-rose-200 underline">Write them</Link>}</span></li>
              <li className="flex gap-3"><Phone size={16} className="mt-0.5 shrink-0 text-rose-300" /><span><b className="text-neutral-100">Call someone.</b>{support.length ? <span className="text-neutral-400"> {support.slice(0, 3).join(" · ")}</span> : <Link href={`/recovery/${id}?tab=plan`} className="ml-1 text-rose-200 underline">Add who to call</Link>}</span></li>
              <li className="flex gap-3"><HeartHandshake size={16} className="mt-0.5 shrink-0 text-rose-300" /><span><b className="text-neutral-100">Do the next thing.</b> <span className="text-neutral-400">{coping.length ? coping.slice(0, 3).join(" · ") : "Water, a walk, a prayer, a shower."}</span></span></li>
            </ol>
            <p className="mt-3 border-t border-white/5 pt-3 text-[11px] leading-relaxed text-neutral-500">If you feel physically unwell, unsafe, or withdrawal symptoms are severe, contact a doctor or emergency services now.</p>
          </section>
        </div>

        <section className={panel}>
          <h2 className={h2}><Award size={13} className="text-emerald-300" /> Where you are</h2>
          <InsightList insights={s.insights} />
        </section>

        {t.active && (
          <details className="rounded-2xl border border-neutral-800 bg-neutral-900/40">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm text-neutral-300 [&::-webkit-details-marker]:hidden">
              <RotateCcw size={15} className="text-neutral-500" /> Had a slip? Log a reset honestly
            </summary>
            <form action={logReset} className="space-y-3 border-t border-neutral-800 p-4">
              <input type="hidden" name="trackerId" value={t.id} />
              <p className="text-sm text-neutral-400">Today becomes day one again. The {Math.max(0, s.current - 1)} clean {s.current - 1 === 1 ? "day" : "days"} before it are filed in your history and still count toward your longest streak and total.</p>
              <input name="trigger" maxLength={200} list="rec-triggers" placeholder="What triggered it? (optional)" className={field} />
              <datalist id="rec-triggers">{lines(plan?.triggers).map((x) => <option key={x} value={x} />)}</datalist>
              <textarea name="note" rows={2} maxLength={2000} placeholder="What will you do differently? (optional)" className={field} />
              <div className="flex justify-end">
                <PendingButton pending="Logging…" className="inline-flex h-10 items-center rounded-xl border border-rose-800 bg-rose-950/40 px-4 text-sm font-medium text-rose-200 hover:bg-rose-900/40 disabled:opacity-60">Log reset and start again</PendingButton>
              </div>
            </form>
          </details>
        )}
      </div>
    );
  } else if (tab === "progress") {
    const ms = milestonesOf(t, today);
    const cal = calendarOf(t, resets, checkins, today);
    const series = checkins.filter((c) => c.cravingLevel !== null).slice(0, 30).reverse().map((c) => ({ label: formatDate(c.checkinDate, { month: "short", day: "numeric" }), value: c.cravingLevel }));
    body = (
      <div className="space-y-4">
        <section className={panel}>
          <h2 className={h2}><Flag size={13} className="text-emerald-300" /> Milestones</h2>
          <ol className="relative ml-2 space-y-0 border-l border-neutral-800">
            {ms.map((m) => {
              const isNext = s.next?.day === m.day;
              return (
                <li key={m.day} className="relative pb-3 pl-5 last:pb-0">
                  <span className={`absolute -left-[7px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${m.reached ? "bg-emerald-500" : isNext ? "border-2 border-cyan-400 bg-neutral-950" : "border border-neutral-700 bg-neutral-950"}`} />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={`text-sm ${m.reached ? "text-neutral-100" : isNext ? "font-semibold text-cyan-200" : "text-neutral-500"}`}>Day {m.day.toLocaleString()}{m.day === t.targetDays ? " · target" : ""}</span>
                    <span className="text-xs tabular-nums text-neutral-500">{m.reached ? `Reached ${formatDate(m.date, { day: "numeric", month: "short", year: "numeric" })}` : `${m.left}d · ${formatDate(m.date, { day: "numeric", month: "short", year: "numeric" })}`}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className={panel}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className={`${h2} mb-0`}>Last 13 weeks</h2>
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-neutral-500">
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500/40" /> Clean</span>
              {CRAVING.map((c) => <span key={c.n} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-[2px] ${c.cls}`} /> {c.label}</span>)}
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] ring-2 ring-inset ring-rose-500" /> Reset</span>
            </div>
          </div>
          <div className="overflow-x-auto" data-noswipe>
            <div className="flex gap-1">
              <div className="mr-1 flex flex-col gap-1 pt-0 text-[9px] leading-[14px] text-neutral-600">{["M", "", "W", "", "F", "", "S"].map((d, i) => <span key={i} className="h-3.5">{d}</span>)}</div>
              {cal.map((col, w) => (
                <div key={w} className="flex flex-col gap-1">
                  {col.map((c) => (
                    <span
                      key={c.day}
                      title={`${formatDate(c.day, { weekday: "short", day: "numeric", month: "short" })}${c.state === "slip" ? " · reset" : c.state === "clean" ? " · clean" : ""}${c.craving ? ` · ${cravingOf(c.craving)!.label} craving` : ""}`}
                      className={`block h-3.5 w-3.5 rounded-[3px] ${c.state === "future" ? "bg-transparent" : c.state === "slip" ? "bg-rose-950 ring-2 ring-inset ring-rose-500" : c.craving ? cravingOf(c.craving)!.cls : c.state === "clean" ? "bg-emerald-500/40" : "bg-neutral-800/70"} ${c.day === today ? "outline outline-1 outline-offset-1 outline-white/60" : ""}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={panel}>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className={`${h2} mb-0`}>Craving trend</h2>
            <span className="text-xs text-neutral-500">{s.avgCraving !== null ? `Last 7 check-ins average ${s.avgCraving}/5 · lower is better` : "1 none → 5 intense"}</span>
          </div>
          {series.length >= 2 ? (
            <TrendLine data={series} format="craving" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} seriesName="Craving" color="#f43f5e" />
          ) : (
            <p className="rounded-xl border border-dashed border-neutral-800 px-4 py-6 text-center text-sm text-neutral-500">Check in on two or more days to see the trend.</p>
          )}
        </section>
      </div>
    );
  } else if (tab === "plan") {
    body = (
      <div className="space-y-4">
        {sp.new && <p className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-100">Tracker started. Take five minutes now, while you&apos;re calm, to write the plan you&apos;ll use when it&apos;s hard.</p>}
        {sp.saved && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">Plan saved.</p>}
        {!planReady && (
          <div className="rounded-2xl border border-amber-800/50 bg-amber-950/20 p-4 text-sm text-amber-100">
            <p className="font-semibold">One-time setup needed to save the plan</p>
            <p className="mt-1 text-amber-100/80">Run <code className="rounded bg-neutral-900 px-1">drizzle/manual/recovery-plan.sql</code> in the Neon SQL editor.</p>
          </div>
        )}
        <form action={savePlan} className="space-y-3">
          <input type="hidden" name="trackerId" value={t.id} />
          <div className="grid gap-3 md:grid-cols-2">
            {PLAN_FIELDS.map((f, i) => {
              const val = plan?.[f.key] ?? (f.key === "reasons" ? t.notes ?? "" : "");
              return (
                <section key={f.key} className={panel}>
                  <label htmlFor={`plan-${f.key}`} className="flex items-center gap-2 text-sm font-semibold text-neutral-100">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-[11px] font-bold text-emerald-300">{i + 1}</span>
                    {f.label}
                  </label>
                  <p className="mb-2 mt-1 text-xs text-neutral-500">{f.hint}</p>
                  <textarea id={`plan-${f.key}`} name={f.key} defaultValue={val} rows={4} maxLength={3000} placeholder={f.placeholder} className={field} />
                  <p className="mt-1 text-[10px] text-neutral-600">One per line.</p>
                </section>
              );
            })}
          </div>
          <div className="sticky-save">
            <PendingButton pending="Saving plan…" className="flex h-11 w-full items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">Save plan</PendingButton>
          </div>
        </form>
      </div>
    );
  } else if (tab === "history") {
    const atts = attemptsOf(t, resets, today);
    const max = Math.max(1, ...atts.map((a) => a.days));
    body = (
      <div className="space-y-4">
        <section className={panel}>
          <h2 className={h2}><Award size={13} className="text-emerald-300" /> Attempts · {atts.length}</h2>
          <ul className="space-y-2.5">
            {atts.map((a, i) => (
              <li key={i}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                  <span className={a.current ? "font-semibold text-emerald-200" : "text-neutral-300"}>
                    {a.current ? "Current" : `Ended ${formatDate(a.endedOn!, { day: "numeric", month: "short", year: "numeric" })}`}
                    <span className="ml-2 text-neutral-500">from {formatDate(a.start, { day: "numeric", month: "short", year: "numeric" })}</span>
                  </span>
                  <span className="tabular-nums text-neutral-300">{a.days.toLocaleString()} {a.days === 1 ? "day" : "days"}{a.days === s.longest ? " · longest" : ""}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-neutral-800"><div className={`h-full rounded-full ${a.current ? "bg-gradient-to-r from-emerald-500 to-cyan-400" : "bg-neutral-500"}`} style={{ width: `${Math.max(1.5, (a.days / max) * 100)}%` }} /></div>
                {a.note && <p className="mt-1 text-xs text-neutral-500">{a.note}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section className={panel}>
          <h2 className={h2}>Check-ins</h2>
          {checkins.length === 0 ? (
            <p className="text-sm text-neutral-500">No check-ins yet. They&apos;re optional; the count runs on its own.</p>
          ) : (
            <ul className="divide-y divide-neutral-800/70">
              {checkins.slice(0, 40).map((c) => {
                const cv = cravingOf(c.cravingLevel);
                return (
                  <li key={c.checkinDate} className="flex gap-3 py-2.5">
                    <span className="w-24 shrink-0 text-xs tabular-nums text-neutral-400">{formatDate(c.checkinDate, { weekday: "short", day: "numeric", month: "short" })}</span>
                    <span className="min-w-0 flex-1">
                      {cv ? <span className={`inline-flex items-center gap-1.5 text-xs ${cv.text}`}><span className={`h-2 w-2 rounded-full ${cv.cls}`} /> {cv.label}</span> : <span className="text-xs text-neutral-600">No level</span>}
                      {c.note && <span className="mt-0.5 block text-sm text-neutral-300">{c.note}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        {sp.saved && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">Saved.</p>}
        <form action={updateTracker} className={`${panel} grid gap-3 sm:grid-cols-3`}>
          <input type="hidden" name="id" value={t.id} />
          <div className="sm:col-span-3">
            <label htmlFor="m-name" className="mb-1 block text-xs text-neutral-400">Name</label>
            <input id="m-name" name="name" defaultValue={t.name} maxLength={80} className={field} />
          </div>
          <div>
            <label htmlFor="m-target" className="mb-1 block text-xs text-neutral-400">Target (days)</label>
            <input id="m-target" type="number" name="targetDays" min={1} max={3650} defaultValue={t.targetDays} className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="m-start" className="mb-1 block text-xs text-neutral-400">Day one of the current streak</label>
            <input id="m-start" type="date" name="startDate" max={today} defaultValue={t.startDate} className={field} />
            <p className="mt-1 text-[11px] text-neutral-500">Only for correcting a wrong date. A slip should be logged as a reset on the Today tab.</p>
          </div>
          <div className="flex justify-end sm:col-span-3">
            <PendingButton pending="Saving…" className="inline-flex h-10 items-center rounded-xl bg-neutral-100 px-4 text-sm font-semibold text-neutral-900 hover:bg-white disabled:opacity-60">Save changes</PendingButton>
          </div>
        </form>

        <section className={panel}>
          <h2 className={h2}>{t.active ? "Archive" : "Reactivate"}</h2>
          <p className="mb-3 text-sm text-neutral-400">{t.active ? "Hide this tracker from the overview. Its history is kept and you can bring it back any time." : "Bring this tracker back to the overview."}</p>
          <form action={t.active ? archiveTracker : reactivateTracker}>
            <input type="hidden" name="id" value={t.id} />
            <PendingButton pending="…" className="inline-flex h-10 items-center rounded-xl border border-neutral-700 px-4 text-sm text-neutral-200 hover:bg-neutral-800 disabled:opacity-60">{t.active ? "Archive tracker" : "Reactivate tracker"}</PendingButton>
          </form>
        </section>

        <section className="rounded-2xl border border-rose-900/50 bg-rose-950/10 p-4 sm:p-5">
          <h2 className={`${h2} text-rose-300`}><ShieldAlert size={13} /> Delete permanently</h2>
          <p className="mb-3 text-sm text-neutral-400">Removes the tracker, every check-in, every reset and the plan. This cannot be undone. Archiving is usually the better choice.</p>
          {sp.confirm && <p className="mb-2 flex items-center gap-1.5 text-xs text-rose-300"><AlertTriangle size={12} /> Tick the box to confirm.</p>}
          <form action={deleteTracker} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={t.id} />
            <label className="flex items-center gap-2 text-sm text-neutral-300"><input type="checkbox" name="confirm" className="h-4 w-4 accent-rose-500" /> I understand this deletes everything for {t.name}</label>
            <PendingButton pending="Deleting…" className="inline-flex h-10 items-center rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-60">Delete</PendingButton>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      {header}
      <TabNav tabs={nav} active={tab} />
      {body}
      <TabFooter tabs={nav} active={tab} />
    </div>
  );
}
