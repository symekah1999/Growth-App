import Link from "next/link";
import { headers } from "next/headers";
import { ArrowRight, CalendarClock, CalendarPlus, CalendarX, Check, ExternalLink, MessageCircle, Sparkles, X } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { nairobiToday, weekStartOf } from "@/lib/challenge";
import { addDaysISO, formatDate } from "@/lib/utils";
import { PageHeader, Card, Input, Select } from "@/components/ui";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { DueChip, ListGroup, ListProgress, RowList } from "@/components/Lists";
import { PILLARS } from "@/db/seed-data/shadayu";
import { activityFor, agentState, planInput } from "@/lib/agent";
import { agentTodos, type AgentTodo, type TodoBlockInfo } from "@/lib/agent-todos";
import { hhmm, listCalendars, settingsOf, type CalEvent } from "@/lib/google";
import { freeSlots, minutesFree, planDay } from "@/lib/planner";
import { addAgentTodo, addQuickEvent, applyPlan, deleteAgentTodo, disconnectGoogle, logActivity, moveAgentTodo, removeAgentEvent, removeDuplicates, saveAgentSettings, scheduleTodo, toggleAgentTodo, unscheduleTodo } from "./actions";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";

const KIND: Record<string, { label: string; cls: string }> = {
  deep: { label: "Deep work", cls: "bg-indigo-500/20 text-indigo-100" },
  todo: { label: "To-do", cls: "bg-amber-500/15 text-amber-200" },
  habit: { label: "Habit", cls: "bg-emerald-500/15 text-emerald-200" },
  training: { label: "Training", cls: "bg-rose-500/15 text-rose-200" },
  event: { label: "Growth OS", cls: "bg-neutral-800 text-neutral-300" },
};
const STATUS: Record<string, { label: string; on: string }> = {
  done: { label: "Done", on: "border-emerald-500 bg-emerald-500 text-neutral-950" },
  partly: { label: "Partly", on: "border-amber-500 bg-amber-500 text-neutral-950" },
  skipped: { label: "Skipped", on: "border-red-500 bg-red-500 text-white" },
};

/** A best guess at the pillar an event belongs to, from words in its title. */
function guessPillar(title: string) {
  const t = title.toLowerCase();
  if (/(gym|run|walk|train|workout|sleep|doctor|swim|lift)/.test(t)) return "body";
  if (/(pray|church|bible|devotion|worship|proverbs|quiet time)/.test(t)) return "spirit";
  if (/(study|read|acca|course|learn|class|deep work|research)/.test(t)) return "mind";
  if (/(rent|budget|bank|money|savings|invest|tenant|menetekel)/.test(t)) return "money";
  if (/(call|family|mum|mom|dad|friend|date|lunch with|dinner)/.test(t)) return "people";
  if (/(mentor|volunteer|serve|help|charity)/.test(t)) return "service";
  if (/(kra|meeting|work|report|client|project|ship|interview|standup|review)/.test(t)) return "work";
  return "";
}

const range = (e: { start: number; end: number; allDay?: boolean }) => (e.allDay ? "All day" : `${hhmm(e.start)}–${hhmm(e.end)}`);

export default async function AgentPage({ searchParams }: { searchParams: Promise<{ v?: string; day?: string; added?: string; err?: string; connected?: string; disconnected?: string; saved?: string; cleaned?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = nairobiToday();
  const tomorrow = addDaysISO(today, 1);
  const VIEWS: Omit<TabItem, "href">[] = [
    { key: "plan", label: "Plan", icon: "today", hint: "Your day on the calendar, with free time filled by your decisive task, to-dos and habits." },
    { key: "todos", label: "To-dos", icon: "rules", hint: "Add, schedule and tick off your to-dos. A ticked to-do is crossed out and its calendar block is marked done." },
    { key: "track", label: "Track", icon: "done", hint: "Did it happen? Mark each event done, partly or skipped, and see where your time went." },
    { key: "week", label: "Week", icon: "month", hint: "The next seven days and how much free time each has." },
    { key: "settings", label: "Settings", icon: "manage", hint: "Google Calendar link, working hours and block lengths." },
  ];
  const view = VIEWS.some((x) => x.key === sp.v) ? sp.v! : "plan";
  const nav: TabItem[] = VIEWS.map((x) => ({ ...x, href: `/agent?v=${x.key}` }));
  const day = sp.day === tomorrow ? tomorrow : today;

  const span = view === "week" ? 7 : view === "track" ? 2 : 1;
  const from = view === "track" ? addDaysISO(today, -1) : view === "week" ? today : day;
  const st = await agentState(user.id, from, span);

  const header = <PageHeader title="Day agent" subtitle="Your Google Calendar, to-dos and habits planned together, and a log of how the day really went." />;

  // ---- not connected yet ---------------------------------------------------------------
  if (st.status !== "ok") {
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "growth-app-ruddy-two.vercel.app"}`;
    const errText: Record<string, string> = {
      state: "The sign-in took too long or was opened in another tab. Try Connect again.",
      denied: "Google access was not allowed. Connect again and tick the calendar boxes.",
      norefresh: "Google didn't send a long-lived key. Remove Growth OS from your Google account's third-party access, then connect again.",
      exchange: "Google refused the code. Check the client ID, secret and redirect address in Vercel.",
      config: "Google keys are not set in Vercel yet (see the steps below).",
    };
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        {sp.err && <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{errText[sp.err] ?? "Something went wrong connecting Google."}</p>}
        {st.status === "missing" && (
          <Card className="mb-4 border-amber-700/50">
            <p className="text-sm font-semibold text-amber-200">One-time setup needed</p>
            <p className="mt-1 text-sm text-neutral-300">Run <code className="rounded bg-neutral-800 px-1">drizzle/manual/agent.sql</code> in the Neon SQL editor, then refresh.</p>
          </Card>
        )}
        {st.status === "error" && (
          <Card className="mb-4 border-red-800/50">
            <p className="text-sm font-semibold text-red-200">Google Calendar didn&apos;t answer</p>
            <p className="mt-1 text-sm text-neutral-300">{st.message}</p>
            <div className="mt-3 flex gap-2"><a href="/api/google/connect" className="inline-flex h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white">Reconnect</a><form action={disconnectGoogle}><button className="h-10 rounded-lg border border-neutral-700 px-3 text-sm text-neutral-300">Disconnect</button></form></div>
          </Card>
        )}
        {st.status === "disconnected" && (
          <Card className="mb-4 border-indigo-800/50 bg-indigo-950/20">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-200"><CalendarClock size={20} /></span>
              <div>
                <p className="text-sm font-semibold text-neutral-50">Connect your Google Calendar</p>
                <p className="mt-1 text-sm text-neutral-400">The agent reads your events, finds free time and puts your decisive task, to-dos and habits into it. Events it creates are marked &ldquo;Planned with Growth OS&rdquo;.</p>
                <a href="/api/google/connect" className="mt-3 inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">Connect Google Calendar</a>
              </div>
            </div>
          </Card>
        )}
        {st.status === "unconfigured" && (
          <Card>
            <p className="text-sm font-semibold text-neutral-50">One-time Google setup (about 10 minutes)</p>
            <p className="mt-1 text-xs text-neutral-500">Growth OS needs its own Google &ldquo;OAuth client&rdquo; to talk to your calendar. You only do this once.</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-neutral-300">
              <li>Open <a className="underline" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">console.cloud.google.com</a> and create a project called <b>Growth OS</b>.</li>
              <li>In <b>APIs &amp; Services → Library</b>, search <b>Google Calendar API</b> and press <b>Enable</b>.</li>
              <li>In <b>OAuth consent screen</b> (Google Auth Platform → Branding/Audience): app name Growth OS, user type <b>External</b>, your email as support and developer contact. Under Audience add yourself as a <b>test user</b>, then press <b>Publish app</b> so the link doesn&apos;t expire every 7 days.</li>
              <li>In <b>Clients</b> (Credentials → Create credentials → OAuth client ID): type <b>Web application</b>. Under <b>Authorised redirect URIs</b> add exactly:<br /><code className="mt-1 inline-block break-all rounded bg-neutral-800 px-1.5 py-0.5 text-xs">{origin}/api/google/callback</code></li>
              <li>Copy the <b>Client ID</b> and <b>Client secret</b>. In Vercel → your project → Settings → Environment Variables, add <code className="rounded bg-neutral-800 px-1">GOOGLE_CLIENT_ID</code>, <code className="rounded bg-neutral-800 px-1">GOOGLE_CLIENT_SECRET</code> and <code className="rounded bg-neutral-800 px-1">TOKEN_ENCRYPTION_KEY</code> (any long random text). Paste them there only, never in a chat.</li>
              <li>Redeploy in Vercel, run <code className="rounded bg-neutral-800 px-1">drizzle/manual/agent.sql</code> in Neon, then come back here and press Connect.</li>
            </ol>
          </Card>
        )}
      </div>
    );
  }

  const a = st.account;
  const s = settingsOf(a);
  const now = Date.now();
  let body: React.ReactNode = null;

  if (view === "plan") {
    const input = await planInput(user.id, day);
    const dayEvents = st.events.filter((e) => e.day === day);
    const { proposals, free, unplaced } = planDay(dayEvents, day, s, input, now);
    const allDay = dayEvents.filter((e) => e.allDay);
    const timed = dayEvents.filter((e) => !e.allDay);
    type Item = { kind: "event"; e: CalEvent } | { kind: "plan"; p: (typeof proposals)[number] };
    const items: Item[] = [...timed.map((e): Item => ({ kind: "event", e })), ...proposals.map((p): Item => ({ kind: "plan", p }))].sort((x, y) => (x.kind === "event" ? x.e.start : x.p.start) - (y.kind === "event" ? y.e.start : y.p.start));
    const freeMin = minutesFree(free);
    body = (
      <div className="space-y-4">
        {sp.added && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">{sp.added === "0" ? "Nothing was added." : `Added ${sp.added} to your calendar`}</p>}
        <div className="flex items-center gap-2">
          {[{ d: today, l: "Today" }, { d: tomorrow, l: "Tomorrow" }].map((x) => (
            <Link key={x.d} href={`/agent?v=plan&day=${x.d}`} className={`rounded-full border px-3.5 py-1.5 text-sm ${day === x.d ? "border-indigo-500/60 bg-indigo-600/15 text-indigo-100" : "border-neutral-800 text-neutral-400"}`}>{x.l}</Link>
          ))}
          <span className="ml-auto text-xs text-neutral-500">{formatDate(day, { weekday: "short", day: "numeric", month: "short" })} · {Math.floor(freeMin / 60)}h {freeMin % 60}m free</span>
        </div>

        {allDay.length > 0 && <div className="flex flex-wrap gap-1.5">{allDay.map((e) => <span key={e.id} className="rounded-full bg-neutral-800 px-2.5 py-1 text-xs text-neutral-300">{e.title} · all day</span>)}</div>}

        {items.length === 0 ? (
          <Card><p className="text-sm text-neutral-400">Nothing on the calendar and nothing waiting to plan for {day === today ? "the rest of today" : "tomorrow"}.</p></Card>
        ) : (
          <ol className="relative space-y-2 border-l border-neutral-800 pl-4">
            {items.map((it) => {
              if (it.kind === "event") {
                const e = it.e;
                const past = e.end <= now;
                const k = e.mine ? KIND[e.mine] ?? KIND.event : null;
                return (
                  <li key={e.id} className="relative">
                    <span className={`absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full ${past ? "bg-neutral-700" : e.mine ? "bg-indigo-400" : "bg-neutral-400"}`} />
                    <div className={`flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/60 px-3 py-2.5 ${past ? "opacity-60" : ""}`}>
                      <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-neutral-400">{range(e)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug text-neutral-100">{e.title}</p>
                        {k && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${k.cls}`}>{k.label}</span>}
                      </div>
                      {e.mine && !past && (
                        <form action={removeAgentEvent}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="day" value={day} /><button type="submit" aria-label={`Remove ${e.title} from the calendar`} className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-800 hover:text-red-400"><X size={15} /></button></form>
                      )}
                    </div>
                  </li>
                );
              }
              const p = it.p;
              const k = KIND[p.kind];
              return (
                <li key={p.key} className="relative">
                  <span className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-indigo-400 bg-neutral-950" />
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-indigo-500/40 bg-indigo-950/10 px-3 py-2.5 has-[:checked]:border-indigo-400/70 has-[:checked]:bg-indigo-950/30">
                    <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-indigo-200">{range(p)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-snug text-neutral-100">{p.title}</span>
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${k.cls}`}>Suggested · {k.label}</span>
                    </span>
                    <input type="checkbox" name="p" form="plan-form" value={JSON.stringify({ kind: p.kind, title: p.title, start: p.start, end: p.end, todoId: p.todoId })} defaultChecked className="h-5 w-5 shrink-0 accent-indigo-500" />
                  </label>
                </li>
              );
            })}
          </ol>
        )}

        {proposals.length > 0 && (
          <form id="plan-form" action={applyPlan} className="sticky-save">
            <input type="hidden" name="day" value={day} />
            <PendingButton pending="Adding to your calendar…" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70"><Sparkles size={16} /> Put the ticked blocks on my calendar</PendingButton>
          </form>
        )}
        {unplaced.length > 0 && <p className="text-xs text-amber-200/80">Didn&apos;t fit {day === today ? "today" : "tomorrow"}: {unplaced.join(", ")}. Free up time, shorten blocks in Settings, or plan them tomorrow.</p>}
        {!input.oneThing && <p className="text-xs text-neutral-500">Tip: set your decisive task in the <Link href="/challenge/ritual?mode=morning" className="underline">morning ritual</Link> and the deep-work block will carry its name.</p>}

        <ListGroup title="Add an event">
          <form action={addQuickEvent} className="grid grid-cols-[1fr_auto_auto] gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-2">
            <input type="hidden" name="day" value={day} />
            <Input name="title" required maxLength={200} placeholder="e.g. Call Mum" className="col-span-3 sm:col-span-1" />
            <Input name="time" type="time" required defaultValue="18:00" className="w-28" aria-label="Start time" />
            <Select name="minutes" defaultValue="30" className="w-24" aria-label="Length">{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</Select>
            <div className="col-span-3"><PendingButton pending="Adding…" className="h-10 w-full rounded-lg border border-neutral-700 text-sm text-neutral-200 hover:bg-neutral-800 disabled:opacity-60">Add to {day === today ? "today" : "tomorrow"}</PendingButton></div>
          </form>
        </ListGroup>

        <Link href="/chat" className="flex items-center gap-3 rounded-2xl border border-neutral-800 px-4 py-3 text-sm text-neutral-300 hover:bg-neutral-900">
          <MessageCircle size={18} className="text-indigo-300" />
          <span className="flex-1">Ask the assistant: &ldquo;what&apos;s my afternoon?&rdquo;, &ldquo;move gym to 6pm&rdquo;, &ldquo;schedule the VAT memo tomorrow at 10&rdquo;</span>
        </Link>
      </div>
    );
  }

  if (view === "todos") {
    const T = await agentTodos(user.id, today);
    const hm = (b: TodoBlockInfo) => `${b.day === today ? "" : b.day === tomorrow ? "Tomorrow " : `${formatDate(b.day, { day: "numeric", month: "short" })} `}${hhmm(b.start)}–${hhmm(b.end)}`;
    const weekStart = weekStartOf(today);
    const doneWeek = T.recent.filter((t) => T.doneDay(t) >= weekStart).length;
    const row = (t: AgentTodo, isDone = false) => {
      const b = T.block.get(t.id);
      return (
        <li key={t.id} className="flex items-start gap-2 px-2.5 py-2">
          <form action={toggleAgentTodo} className="shrink-0">
            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="done" value={String(!isDone)} />
            <button type="submit" aria-label={isDone ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`} aria-pressed={isDone} className={`flex h-10 w-10 items-center justify-center rounded-full ${isDone ? "text-emerald-400" : "text-neutral-500 hover:text-indigo-300"}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${isDone ? "border-emerald-500 bg-emerald-500 text-neutral-950" : "border-neutral-600"}`}>{isDone && <Check size={14} strokeWidth={3} />}</span>
            </button>
          </form>
          <div className="min-w-0 flex-1 py-1.5">
            <p className={`text-sm leading-snug ${isDone ? "text-neutral-500 line-through decoration-neutral-600" : "text-neutral-100"}`}>{t.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {!isDone && <DueChip date={t.dueDate ?? today} today={today} />}
              {isDone && t.doneAt && <span className="text-[11px] text-neutral-600">Done {T.doneDay(t) === today ? "today" : formatDate(T.doneDay(t), { weekday: "short" })}</span>}
              {b && <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${isDone ? "bg-neutral-800 text-neutral-500" : "bg-amber-500/15 text-amber-200"}`}><CalendarClock size={11} />{hm(b)}</span>}
            </div>
          </div>
          {!isDone && (
            <div className="flex shrink-0 items-center">
              {b ? (
                <form action={unscheduleTodo}><input type="hidden" name="id" value={t.id} /><button type="submit" aria-label={`Take "${t.title}" off the calendar`} title="Take off the calendar" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-amber-300"><CalendarX size={16} /></button></form>
              ) : (
                <form action={scheduleTodo}><input type="hidden" name="id" value={t.id} /><button type="submit" aria-label={`Put "${t.title}" on the calendar`} title="Put on the calendar (first free slot)" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-indigo-300"><CalendarPlus size={16} /></button></form>
              )}
              {(t.dueDate ?? today) <= today && (
                <form action={moveAgentTodo}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="day" value={tomorrow} /><button type="submit" aria-label={`Move "${t.title}" to tomorrow`} title="Move to tomorrow" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-indigo-300"><ArrowRight size={16} /></button></form>
              )}
              <form action={deleteAgentTodo}><input type="hidden" name="id" value={t.id} /><button type="submit" aria-label={`Delete "${t.title}"`} title="Delete" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-800 hover:text-red-400"><X size={15} /></button></form>
            </div>
          )}
        </li>
      );
    };
    const none = T.overdue.length + T.today.length + T.tomorrow.length + T.later.length === 0;
    body = (
      <div className="space-y-4">
        {sp.added === "1" && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">To-do added</p>}
        {sp.added === "dup" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="status">That to-do is already on your list, so it was not added twice.</p>}
        {sp.err === "cal" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="alert">The to-do was saved, but it could not be placed on the calendar (no free slot, or Google did not answer). Use the calendar button on its row to try again.</p>}
        {sp.err === "time" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="alert">The to-do was saved without a calendar time because the time was missing.</p>}

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-neutral-50">{T.doneToday}<span className="text-sm font-normal text-neutral-500"> / {T.dueNow}</span></p><p className="text-[11px] text-neutral-500">done today</p></div>
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-emerald-300">{doneWeek}</p><p className="text-[11px] text-neutral-500">done this week</p></div>
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className={`text-xl font-semibold ${T.overdue.length ? "text-red-300" : "text-neutral-50"}`}>{T.overdue.length}</p><p className="text-[11px] text-neutral-500">overdue</p></div>
        </div>
        {T.dueNow > 0 && <ListProgress done={T.doneToday} total={T.dueNow} label="done today" />}

        <ListGroup title="Add a to-do">
          <form action={addAgentTodo} className="grid grid-cols-2 gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-2">
            <Input name="title" required maxLength={300} placeholder="e.g. Send the VAT summary to Mary" className="col-span-2" aria-label="To-do" />
            <Select name="day" defaultValue="today" aria-label="Day"><option value="today">Today</option><option value="tomorrow">Tomorrow</option>{[2, 3, 4, 5, 6, 7].map((n) => { const d = addDaysISO(today, n); return <option key={d} value={d}>{formatDate(d, { weekday: "short", day: "numeric", month: "short" })}</option>; })}</Select>
            <Select name="when" defaultValue="none" aria-label="Calendar"><option value="none">Not on calendar</option><option value="auto">First free slot</option><option value="time">At a set time</option></Select>
            <Input name="time" type="time" defaultValue="10:00" aria-label="Start time (used with “At a set time”)" />
            <Select name="minutes" defaultValue={String(s.todoMinutes)} aria-label="Length">{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</Select>
            <div className="col-span-2"><PendingButton pending="Adding…" className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70">Add to-do</PendingButton></div>
            <p className="col-span-2 text-[11px] text-neutral-600">The time and length only apply when you pick a calendar option.</p>
          </form>
        </ListGroup>

        {none && <Card><p className="text-sm text-neutral-400">Nothing open. Add a to-do above, or ask the assistant: &ldquo;add a to-do to call the plumber tomorrow&rdquo;.</p></Card>}
        {T.overdue.length > 0 && <ListGroup title="Overdue" count={T.overdue.length} tone="alert"><RowList>{T.overdue.map((t) => row(t))}</RowList></ListGroup>}
        {T.today.length > 0 && <ListGroup title="Today" count={T.today.length} tone="accent"><RowList>{T.today.map((t) => row(t))}</RowList></ListGroup>}
        {T.tomorrow.length > 0 && <ListGroup title="Tomorrow" count={T.tomorrow.length}><RowList>{T.tomorrow.map((t) => row(t))}</RowList></ListGroup>}
        {T.later.length > 0 && <ListGroup title="Later" count={T.later.length} collapsible><RowList>{T.later.map((t) => row(t))}</RowList></ListGroup>}
        {T.recent.length > 0 && <ListGroup title="Crossed out" count={T.recent.length} tone="good" collapsible hint="last 7 days"><RowList>{T.recent.map((t) => row(t, true))}</RowList></ListGroup>}
        <p className="text-center text-xs text-neutral-600">Monthly and yearly to-dos live on the <Link href="/todos" className="underline">To-dos page</Link>.</p>
      </div>
    );
  }

  if (view === "track") {
    const logs = (await activityFor(user.id, addDaysISO(weekStartOf(today), 0), today)) ?? [];
    const logOf = (e: CalEvent) => logs.find((l) => l.eventId === e.id && l.day === e.day);
    const past = st.events.filter((e) => !e.allDay && e.start < now).sort((x, y) => y.start - x.start);
    const open = past.filter((e) => !logOf(e));
    const done = past.filter((e) => logOf(e));
    const weekLogs = logs.filter((l) => l.day >= weekStartOf(today));
    const byPillar = PILLARS.map((p) => ({ p, min: weekLogs.filter((l) => l.pillar === p.key).reduce((s2, l) => s2 + l.minutes, 0) }));
    const other = weekLogs.filter((l) => !l.pillar).reduce((s2, l) => s2 + l.minutes, 0);
    const total = byPillar.reduce((s2, x) => s2 + x.min, 0) + other;
    const doneRate = weekLogs.length ? Math.round((weekLogs.filter((l) => l.status === "done").length / weekLogs.length) * 100) : null;
    const row = (e: CalEvent) => {
      const l = logOf(e);
      const g = l?.pillar || guessPillar(e.title);
      return (
        <li key={`${e.id}-${e.day}`} className="px-3 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 text-sm leading-snug text-neutral-100">{e.title}</p>
            <span className="shrink-0 text-[11px] tabular-nums text-neutral-500">{e.day === today ? "" : "Yesterday · "}{range(e)}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {(["done", "partly", "skipped"] as const).map((x) => (
              <form key={x} action={logActivity}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="day" value={e.day} /><input type="hidden" name="status" value={x} /><input type="hidden" name="pillar" value={g} /><input type="hidden" name="note" value={l?.note ?? ""} />
                <button type="submit" aria-pressed={l?.status === x} className={`h-9 rounded-full border px-3 text-xs font-medium ${l?.status === x ? STATUS[x].on : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"}`}>{STATUS[x].label}</button>
              </form>
            ))}
            {e.todoId && <span className="text-[11px] text-amber-200/80">Done also ticks the to-do</span>}
          </div>
          <details className="mt-1.5">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-[11px] text-neutral-500 hover:text-neutral-300 [&::-webkit-details-marker]:hidden">{l?.note ? `Note: ${l.note}` : "Pillar and note ▸"}</summary>
            <form action={logActivity} className="mt-1 grid grid-cols-[auto_1fr_auto] gap-2">
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="day" value={e.day} />
              <Select name="status" defaultValue={l?.status ?? "done"} className="w-24">{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
              <Select name="pillar" defaultValue={g}><option value="">No pillar</option>{PILLARS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</Select>
              <button type="submit" className="h-10 rounded-lg border border-neutral-700 px-3 text-xs text-neutral-200">Save</button>
              <Input name="note" defaultValue={l?.note ?? ""} maxLength={500} placeholder="What happened? (optional)" className="col-span-3" />
            </form>
          </details>
        </li>
      );
    };
    body = (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-neutral-50">{Math.floor(total / 60)}h {total % 60}m</p><p className="text-[11px] text-neutral-500">tracked this week</p></div>
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-emerald-300">{doneRate === null ? "–" : `${doneRate}%`}</p><p className="text-[11px] text-neutral-500">events done</p></div>
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-amber-200">{open.length}</p><p className="text-[11px] text-neutral-500">to review</p></div>
        </div>
        {open.length > 0 ? <ListGroup title="Did it happen?" count={open.length} tone="accent"><RowList>{open.map(row)}</RowList></ListGroup> : <Card><p className="text-sm text-neutral-400">Nothing waiting. Events appear here once they have started.</p></Card>}
        {done.length > 0 && <ListGroup title="Logged" count={done.length} tone="good" collapsible><RowList>{done.map(row)}</RowList></ListGroup>}
        {total > 0 && (
          <ListGroup title="Where the week went" hint="by SHADAYU pillar">
            <div className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-3">
              {[...byPillar, { p: { key: "", name: "Untagged" }, min: other }].filter((x) => x.min > 0).sort((x, y) => y.min - x.min).map((x) => (
                <div key={x.p.key || "none"} className="flex items-center gap-3 text-xs">
                  <span className="w-32 shrink-0 truncate text-neutral-300">{x.p.name}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.round((x.min / total) * 100)}%` }} /></div>
                  <span className="w-14 shrink-0 text-right tabular-nums text-neutral-400">{Math.floor(x.min / 60)}h {x.min % 60}m</span>
                </div>
              ))}
            </div>
          </ListGroup>
        )}
      </div>
    );
  }

  if (view === "week") {
    const days = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i));
    body = (
      <div className="space-y-3">
        {days.map((d) => {
          const evs = st.events.filter((e) => e.day === d);
          const free = minutesFree(freeSlots(evs, d, s, now));
          return (
            <ListGroup key={d} title={d === today ? "Today" : d === tomorrow ? "Tomorrow" : formatDate(d, { weekday: "long", day: "numeric", month: "short" })} count={evs.length} hint={`${Math.floor(free / 60)}h ${free % 60}m free`}>
              {evs.length === 0 ? <p className="rounded-2xl border border-dashed border-neutral-800 px-3 py-3 text-xs text-neutral-500">Clear day.</p> : (
                <RowList>
                  {evs.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-neutral-400">{range(e)}</span>
                      <span className="min-w-0 flex-1 text-sm text-neutral-100">{e.title}</span>
                      {e.mine && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${(KIND[e.mine] ?? KIND.event).cls}`}>{(KIND[e.mine] ?? KIND.event).label}</span>}
                    </li>
                  ))}
                </RowList>
              )}
            </ListGroup>
          );
        })}
        {days.length > 0 && <Link href={`/agent?v=plan&day=${tomorrow}`} className="block text-center text-xs text-indigo-300 underline">Plan tomorrow</Link>}
      </div>
    );
  }

  if (view === "settings") {
    const cals = await listCalendars(a).catch(() => [{ id: a.calendarId, name: a.calendarId === "primary" ? "Main calendar" : a.calendarId, primary: true }]);
    body = (
      <div className="space-y-4">
        {sp.connected && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">Google Calendar connected</p>}
        <Card>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><CalendarClock size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-50">Connected{a.googleEmail ? ` as ${a.googleEmail}` : ""}</p>
              <p className="text-xs text-neutral-500">Since {formatDate(a.connectedAt.toISOString().slice(0, 10))}</p>
            </div>
            <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs text-neutral-400 hover:text-neutral-100">Open <ExternalLink size={12} /></a>
          </div>
        </Card>
        <Card>
          <form action={saveAgentSettings} className="space-y-3">
            <label className="block text-xs text-neutral-400">Calendar the agent reads and writes
              <Select name="calendarId" defaultValue={a.calendarId} className="mt-1">{cals.map((c) => <option key={c.id} value={c.id}>{c.name}{c.primary ? " (main)" : ""}</option>)}</Select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-neutral-400">Day starts<Input name="dayStart" type="time" defaultValue={s.dayStart} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Day ends<Input name="dayEnd" type="time" defaultValue={s.dayEnd} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Deep work (min)<Input name="deepMinutes" type="number" min={30} max={240} defaultValue={s.deepMinutes} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Each to-do (min)<Input name="todoMinutes" type="number" min={10} max={120} defaultValue={s.todoMinutes} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Each habit (min)<Input name="habitMinutes" type="number" min={10} max={120} defaultValue={s.habitMinutes} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Gap between blocks (min)<Input name="buffer" type="number" min={0} max={30} defaultValue={s.buffer} className="mt-1" /></label>
            </div>
            <button type="submit" className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-semibold text-white sm:w-auto sm:px-6">Save settings</button>
          </form>
        </Card>
        <form action={disconnectGoogle}><button type="submit" className="h-10 rounded-lg border border-red-900/60 px-4 text-sm text-red-300 hover:bg-red-950/30">Disconnect Google Calendar</button></form>
        <p className="text-xs text-neutral-500">Disconnecting removes the saved key here and revokes it at Google. Events already on your calendar stay.</p>
      </div>
    );
  }

  // Extra copies of the same block that Growth OS made (shown once everywhere; this clears them for good).
  const extra = st.events.reduce((n, e) => n + (e.dupes ?? []).filter((d) => d.mine).length, 0);

  return (
    <div className="mx-auto max-w-3xl">
      {header}
      <TabNav tabs={nav} active={view} />
      {sp.cleaned && (
        <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">
          {sp.cleaned === "0" ? "No duplicate copies left on your calendar." : `Removed ${sp.cleaned} duplicate ${sp.cleaned === "1" ? "copy" : "copies"} from your calendar.`}
        </p>
      )}
      {extra > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-800/50 bg-amber-950/20 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-amber-100">
            Your calendar has <b>{extra}</b> extra {extra === 1 ? "copy" : "copies"} of the same Growth OS blocks. They&apos;re shown once here; remove them from Google Calendar too.
          </p>
          <form action={removeDuplicates}>
            <input type="hidden" name="v" value={view} />
            <PendingButton pending="Removing…" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-60">
              Remove {extra} duplicate{extra === 1 ? "" : "s"}
            </PendingButton>
          </form>
        </div>
      )}
      {body}
      <TabFooter tabs={nav} active={view} />
    </div>
  );
}
