import Link from "next/link";
import { DupNotice } from "@/components/DupNotice";
import { and, desc, eq, gte } from "drizzle-orm";
import { Check, Flame, Plus, X } from "lucide-react";
import { db } from "@/db";
import { todontLogs, todonts } from "@/db/schema-life";
import { TODONT_CATEGORIES, TODONT_SUGGESTIONS } from "@/db/seed-data/life";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { addDaysISO, attempt, formatDate } from "@/lib/utils";
import { photoUrl } from "@/lib/images";
import { Button, Card, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { Folder, groupBy, monthLabel } from "@/components/Folders";
import { challengePlan } from "@/db/schema-challenge";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { ListGroup, ListProgress, RowList } from "@/components/Lists";
import { SwipeRow, Toggle } from "@/components/Mobile";
import { addSuggestedTodont, addTodont, addViceTodont, deleteTodont, logTodont, toggleTodontActive } from "./actions";

export const dynamic = "force-dynamic";

type Todont = typeof todonts.$inferSelect;
type Log = typeof todontLogs.$inferSelect;

function heldStreak(logs: Log[], today: string) {
  const by = new Map(logs.map((l) => [l.day, l.held]));
  let cur = by.get(today) === true ? today : addDaysISO(today, -1);
  let n = 0;
  while (by.get(cur) === true) {
    n++;
    cur = addDaysISO(cur, -1);
  }
  return n;
}

export default async function TodontPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const today = nairobiToday();
  let items: Todont[] = [];
  let logs: Log[] = [];
  let missing = false;
  try {
    [items, logs] = await Promise.all([
      db.select().from(todonts).where(eq(todonts.userId, user.id)).orderBy(desc(todonts.createdAt)),
      db.select().from(todontLogs).where(and(eq(todontLogs.userId, user.id), gte(todontLogs.day, addDaysISO(today, -120)))).orderBy(desc(todontLogs.day)),
    ]);
  } catch {
    missing = true;
  }
  const vices = ((await attempt(db.select({ vices: challengePlan.vices }).from(challengePlan).where(eq(challengePlan.userId, user.id)), []))[0]?.vices ?? []) as string[];
  const active = items.filter((t) => t.active);
  const byItem = new Map<string, Log[]>();
  for (const l of logs) byItem.set(l.todontId, [...(byItem.get(l.todontId) ?? []), l]);
  const todayLog = (id: string) => byItem.get(id)?.find((l) => l.day === today);
  const heldToday = active.filter((t) => todayLog(t.id)?.held === true).length;
  const slippedToday = active.filter((t) => todayLog(t.id)?.held === false).length;
  const last7 = Array.from({ length: 7 }, (_, i) => addDaysISO(today, -(6 - i)));
  const week = logs.filter((l) => l.day >= last7[0] && active.some((t) => t.id === l.todontId));
  const holdRate = week.length ? Math.round((week.filter((l) => l.held).length / week.length) * 100) : null;
  const slips = logs.filter((l) => !l.held);
  const have = new Set(items.map((t) => t.text.toLowerCase()));
  const nameOf = (id: string) => items.find((t) => t.id === id)?.text ?? "Removed item";

  const VIEWS: Omit<TabItem, "href">[] = [
    { key: "today", label: active.length ? `Today · ${heldToday}/${active.length}` : "Today", icon: "today", hint: "Hold the line on each one today: tap ✓ when you held it, ✕ if you slipped." },
    { key: "add", label: "Add", icon: "add", hint: "Write your own to-don't, or bring in the vices from your challenge." },
    { key: "ideas", label: "Ideas", icon: "ideas", hint: "Suggested to-don'ts by area, each with its reason and a replacement." },
    { key: "history", label: "History", icon: "history", hint: "Your last 30 days per item, and every slip filed by month." },
    { key: "manage", label: "Manage", icon: "manage", hint: "Pause, resume or delete items. Pausing keeps the history." },
  ];
  const view = VIEWS.some((x) => x.key === sp.v) ? sp.v! : "today";
  const nav: TabItem[] = VIEWS.map((x) => ({ ...x, href: `/todont?v=${x.key}` }));
  const last30 = Array.from({ length: 30 }, (_, i) => addDaysISO(today, -(29 - i)));
  const open = active.filter((t) => !todayLog(t.id));

  const row = (t: Todont) => {
    const tl = todayLog(t.id);
    const mine = byItem.get(t.id) ?? [];
    const streak = heldStreak(mine, today);
    return (
      <li key={t.id} id={`t-${t.id}`} className="scroll-mt-28">
      <SwipeRow
        right={{ label: tl?.held === true ? "Clear" : "Held ✓", tone: "good", action: logTodont, fields: { id: t.id, status: "held", toggle: "1" }, intent: "todont" }}
        left={{ label: tl?.held === false ? "Clear" : "Slipped", tone: "bad", action: logTodont, fields: { id: t.id, status: "slipped", toggle: "1" }, intent: "todont" }}
      >
      <div className="px-3 py-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-snug text-neutral-50">{t.text}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-0.5">
                {last7.map((d) => {
                  const l = mine.find((x) => x.day === d);
                  return <span key={d} title={`${formatDate(d)}: ${l ? (l.held ? "held" : "slipped") : "not logged"}`} className={`h-1.5 flex-1 rounded-full ${l ? (l.held ? "bg-emerald-500" : "bg-red-500") : "bg-neutral-800"}`} />;
                })}
              </div>
              {streak > 0 && <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-orange-300"><Flame size={12} />{streak}</span>}
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Toggle action={logTodont} fields={{ id: t.id, status: "held", toggle: "1" }} intent="todont" pressed={tl?.held === true} label={`Held the line: ${t.text}`}
              on={<span className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-neutral-950"><Check size={18} strokeWidth={2.5} /></span>}
              off={<span className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-700 text-neutral-400"><Check size={18} strokeWidth={2.5} /></span>} />
            <Toggle action={logTodont} fields={{ id: t.id, status: "slipped", toggle: "1" }} intent="todont" pressed={tl?.held === false} label={`Slipped: ${t.text}`}
              on={<span className="flex h-11 w-11 items-center justify-center rounded-full border border-red-500 bg-red-500 text-white"><X size={18} strokeWidth={2.5} /></span>}
              off={<span className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-700 text-neutral-400"><X size={18} strokeWidth={2.5} /></span>} />
          </div>
        </div>
        {tl?.held === false && (
          tl.note ? <p className="mt-2 text-xs text-neutral-500">What happened: {tl.note}</p> : (
            <form action={logTodont} className="mt-2 flex gap-2">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="status" value="slipped" />
              <Input name="note" maxLength={300} placeholder="What happened? (optional)" className="h-10" />
              <button type="submit" className="h-10 shrink-0 rounded-lg border border-neutral-700 px-3 text-xs text-neutral-200">Save note</button>
            </form>
          )
        )}
        {(t.why || t.instead) && (
          <details className="group mt-1.5">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-[11px] text-neutral-500 hover:text-neutral-300 [&::-webkit-details-marker]:hidden">Why it matters, and what instead ▸</summary>
            {t.why && <p className="mt-1 text-xs leading-relaxed text-neutral-400">{t.why}</p>}
            {t.instead && <p className="mt-1 text-xs text-neutral-300"><span className="font-semibold text-emerald-300">Instead: </span>{t.instead}</p>}
          </details>
        )}
      </div>
      </SwipeRow>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader image={photoUrl("recovery")} eyebrow="To-don't list" title="What I refuse to do" subtitle="Knowing what to avoid is half of discipline. Hold the line one day at a time." />
      <DupNotice userId={user.id} sections={["todonts"]} back="/todont" />

      {missing && (
        <Card className="mb-4 border-amber-700/50">
          <p className="text-sm font-semibold text-amber-200">One-time setup needed</p>
          <p className="mt-1 text-sm text-neutral-300">Run <code className="rounded bg-neutral-800 px-1">drizzle/manual/life.sql</code> in the Neon SQL editor, then refresh.</p>
        </Card>
      )}

      <TabNav tabs={nav} active={view} />

      {view === "today" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-emerald-300">{heldToday}</p><p className="text-[11px] text-neutral-500">held today</p></div>
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-red-300">{slippedToday}</p><p className="text-[11px] text-neutral-500">slipped today</p></div>
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 py-2.5"><p className="text-xl font-semibold text-neutral-50">{holdRate === null ? "–" : `${holdRate}%`}</p><p className="text-[11px] text-neutral-500">held, 7 days</p></div>
          </div>
          {active.length > 0 && <ListProgress done={heldToday + slippedToday} total={active.length} label="logged today" />}
          {active.length === 0 ? (
            <Card><p className="text-sm text-neutral-300">No to-don&apos;ts yet. <Link href="/todont?v=add" className="underline">Add your own</Link> or <Link href="/todont?v=ideas" className="underline">pick from the ideas</Link>.</p></Card>
          ) : (
            <>
              {open.length > 0 && <ListGroup title="Still to log" count={open.length} tone="accent"><RowList>{open.map(row)}</RowList></ListGroup>}
              {active.length - open.length > 0 && <ListGroup title="Logged today" count={active.length - open.length} tone="good" collapsible open={open.length === 0}><RowList>{active.filter((t) => todayLog(t.id)).map(row)}</RowList></ListGroup>}
            </>
          )}
          <p className="text-xs text-neutral-500">A slip is information, not a verdict. Log it honestly, write what happened, and hold the line tomorrow.</p>
        </div>
      )}

      {view === "add" && (
        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-neutral-100"><Plus size={15} /> Add a to-don&apos;t</h2>
            <form action={addTodont} className="space-y-2.5">
              <Input name="text" required maxLength={200} placeholder="Don't… (e.g. Don't check email before 10am)" disabled={missing} />
              <Textarea name="why" rows={2} maxLength={500} placeholder="Why it matters (what it costs you)" disabled={missing} />
              <Input name="instead" maxLength={500} placeholder="What I'll do instead" disabled={missing} />
              <div className="flex gap-2">
                <Select name="category" defaultValue="life" disabled={missing}>
                  {TODONT_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </Select>
                <Button type="submit" disabled={missing} className="h-10 shrink-0">Add</Button>
              </div>
            </form>
          </Card>
          {vices.length > 0 && (
            <ListGroup title="From your challenge vice list" count={vices.length}>
              <RowList>
                {vices.map((v) => {
                  const added = items.some((t) => t.text.toLowerCase() === `don't: ${v}`.toLowerCase());
                  return (
                    <li key={v} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm text-neutral-200">
                      <span className="min-w-0">{v}</span>
                      {added ? <span className="shrink-0 text-xs text-emerald-300">Tracking ✓</span> : (
                        <form action={addViceTodont}><input type="hidden" name="vice" value={v} /><button type="submit" disabled={missing} className="h-9 shrink-0 rounded-lg border border-neutral-700 px-3 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">Add</button></form>
                      )}
                    </li>
                  );
                })}
              </RowList>
            </ListGroup>
          )}
        </div>
      )}

      {view === "ideas" && (
        <div className="space-y-2.5">
          {TODONT_CATEGORIES.map((c) => {
            const list = TODONT_SUGGESTIONS.filter((s) => s.category === c.key);
            if (!list.length) return null;
            const addedN = list.filter((s) => have.has(s.text.toLowerCase())).length;
            return (
              <Folder key={c.key} title={c.label} count={list.length} latest={addedN ? `${addedN} added · ${list[0].text}` : list[0].text} tint="bg-red-500/15 text-red-200">
                <RowList>
                  {list.map((s) => {
                    const added = have.has(s.text.toLowerCase());
                    return (
                      <li key={s.key} className="px-3 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium text-neutral-100">{s.text}</p>
                          {added ? <span className="shrink-0 text-xs text-emerald-300">Added ✓</span> : (
                            <form action={addSuggestedTodont}><input type="hidden" name="key" value={s.key} /><button type="submit" disabled={missing} className="h-9 shrink-0 rounded-lg border border-neutral-700 px-3 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">Add</button></form>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-neutral-400">{s.why}</p>
                        <p className="mt-1 text-xs text-neutral-300"><span className="font-semibold text-emerald-300">Instead: </span>{s.instead}</p>
                      </li>
                    );
                  })}
                </RowList>
              </Folder>
            );
          })}
        </div>
      )}

      {view === "history" && (
        <div className="space-y-4">
          {active.length > 0 && (
            <ListGroup title="Last 30 days" hint="green held · red slipped">
              <RowList>
                {active.map((t) => {
                  const mine = byItem.get(t.id) ?? [];
                  const held = mine.filter((l) => l.held && l.day >= last30[0]).length;
                  return (
                    <li key={t.id} className="px-3 py-3">
                      <div className="flex items-baseline justify-between gap-2"><p className="min-w-0 truncate text-sm text-neutral-100">{t.text}</p><span className="shrink-0 text-[11px] tabular-nums text-neutral-500">{held}/30 held</span></div>
                      <div className="mt-2 grid grid-cols-[repeat(30,minmax(0,1fr))] gap-0.5">
                        {last30.map((d) => {
                          const l = mine.find((x) => x.day === d);
                          return <span key={d} title={`${formatDate(d)}: ${l ? (l.held ? "held" : "slipped") : "not logged"}`} className={`h-3 rounded-sm ${l ? (l.held ? "bg-emerald-500" : "bg-red-500") : "bg-neutral-800"}`} />;
                        })}
                      </div>
                    </li>
                  );
                })}
              </RowList>
            </ListGroup>
          )}
          <ListGroup title="Slip log" count={slips.length} tone={slips.length ? "alert" : "neutral"}>
            {slips.length === 0 ? <p className="text-sm text-neutral-500">No slips logged. Keep holding the line.</p> : (
              <div className="space-y-2">
                {groupBy(slips, (l) => l.day.slice(0, 7)).map(([k, list], i) => (
                  <Folder key={k} title={monthLabel(list[0].day)} count={list.length} latest={nameOf(list[0].todontId)} open={i === 0} tint="bg-red-500/15 text-red-200">
                    <RowList>
                      {list.map((l) => (
                        <li key={`${l.todontId}-${l.day}`} className="px-3 py-2.5 text-sm">
                          <p className="text-xs text-neutral-500">{formatDate(l.day)}</p>
                          <p className="text-neutral-200">{nameOf(l.todontId)}</p>
                          {l.note && <p className="mt-0.5 text-neutral-400">{l.note}</p>}
                        </li>
                      ))}
                    </RowList>
                  </Folder>
                ))}
              </div>
            )}
          </ListGroup>
        </div>
      )}

      {view === "manage" && (
        items.length === 0 ? <Card><p className="text-sm text-neutral-400">Nothing to manage yet.</p></Card> : (
          <div className="space-y-4">
            {[...TODONT_CATEGORIES, { key: "__other", label: "Other" }].map((c) => {
              const list = c.key === "__other" ? items.filter((t) => !TODONT_CATEGORIES.some((x) => x.key === t.category)) : items.filter((t) => t.category === c.key);
              if (!list.length) return null;
              return (
                <ListGroup key={c.key} title={c.label} count={list.length}>
                  <RowList>
                    {list.map((t) => (
                      <li key={t.id} className="flex min-h-12 items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm leading-snug ${t.active ? "text-neutral-100" : "text-neutral-500 line-through"}`}>{t.text}</p>
                          {!t.active && <p className="text-[11px] text-neutral-500">paused</p>}
                        </div>
                        <form action={toggleTodontActive}><input type="hidden" name="id" value={t.id} /><button type="submit" className="h-9 rounded-lg px-2.5 text-xs text-neutral-300 hover:bg-neutral-800">{t.active ? "Pause" : "Resume"}</button></form>
                        <form action={deleteTodont}><input type="hidden" name="id" value={t.id} /><button type="submit" className="h-9 rounded-lg px-2.5 text-xs text-neutral-500 hover:bg-neutral-800 hover:text-red-400">Delete</button></form>
                      </li>
                    ))}
                  </RowList>
                </ListGroup>
              );
            })}
            <p className="text-xs text-neutral-500">Deleting removes the item and its log. <Link href="/entries?s=todont" className="underline">See slips in Entries</Link></p>
          </div>
        )
      )}

      <TabFooter tabs={nav} active={view} />
    </div>
  );
}
