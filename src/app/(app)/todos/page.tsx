import { db } from "@/db";
import { todos } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { asc, eq } from "drizzle-orm";
import { CalendarClock, CalendarPlus, Check, Plus, Trash2 } from "lucide-react";
import { scheduleTodo, unscheduleTodo } from "../agent/actions";
import { SwipeRow, Toggle, VoiceField } from "@/components/Mobile";
import { blocksFor } from "@/lib/agent";
import { getAccount, hhmm, nairobiDay } from "@/lib/google";
import { PageHeader, EmptyState } from "@/components/ui";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { DueChip, ListGroup, ListProgress, RowList } from "@/components/Lists";
import { Folder, groupBy, monthLabel } from "@/components/Folders";
import { createTodo, toggleTodo, deleteTodo, mergeTodoDuplicates } from "./actions";
import { duplicateGroups } from "@/lib/todos";
import { PendingButton } from "@/components/PendingButton";
import { OverdueRescue } from "@/components/OverdueRescue";
import { addDaysISO } from "@/lib/utils";
import { todayISO } from "@/lib/utils";
import type { TodoScope } from "@/db/schema";
import { photoUrl } from "@/lib/images";

export const dynamic = "force-dynamic";

type Todo = typeof todos.$inferSelect;

const VIEWS: { key: string; scope?: TodoScope; label: string; icon: TabItem["icon"]; hint: string; add: string }[] = [
  { key: "today", scope: "daily", label: "Daily", icon: "today", hint: "Today's tasks, anything overdue, and what's coming up.", add: "Add a task for today…" },
  { key: "month", scope: "monthly", label: "This month", icon: "month", hint: "Things to get done this month.", add: "Add a task for this month…" },
  { key: "year", scope: "yearly", label: "This year", icon: "flag", hint: "Bigger things for the year.", add: "Add a task for this year…" },
  { key: "done", label: "Done", icon: "done", hint: "Everything you've finished, filed by month.", add: "" },
];

type Block = { startAt: Date };

function Row({ t, today, b, can }: { t: Todo; today: string; b?: Block; can: boolean }) {
  return (
    <li>
     <SwipeRow
      right={{ label: t.done ? "Not done" : "Done ✓", tone: "good", action: toggleTodo, fields: { id: t.id, done: String(t.done) }, intent: "todo" }}
      left={{ label: "Delete", tone: "bad", action: deleteTodo, fields: { id: t.id }, confirm: `Delete "${t.title}"?` }}
     >
     <div className="flex items-center gap-1 pr-1.5">
      <Toggle
        action={toggleTodo}
        fields={{ id: t.id, done: String(t.done) }}
        intent="todo"
        pressed={t.done}
        label={t.done ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`}
        className="flex h-12 w-12 shrink-0 items-center justify-center"
        on={<span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-emerald-500 bg-emerald-500 text-neutral-950"><Check size={14} strokeWidth={3} /></span>}
        off={<span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-neutral-600" />}
      />
      <p className={`min-w-0 flex-1 py-3 text-sm leading-snug ${t.done ? "text-neutral-500 line-through" : "text-neutral-100"}`}>{t.title}</p>
      {b && !t.done ? (
        <form action={unscheduleTodo} className="shrink-0">
          <input type="hidden" name="id" value={t.id} />
          <button type="submit" title="On your calendar. Tap to take it off." className="flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[11px] font-medium text-indigo-100">
            <CalendarClock size={12} /> {nairobiDay(b.startAt.getTime()) === today ? "" : `${new Date(b.startAt.getTime() + 3 * 3600_000).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })} `}{hhmm(b.startAt.getTime())}
          </button>
        </form>
      ) : (
        <DueChip date={t.dueDate} today={today} done={t.done} />
      )}
      {can && !t.done && !b && (
        <form action={scheduleTodo}>
          <input type="hidden" name="id" value={t.id} />
          <button type="submit" aria-label={`Put "${t.title}" on the calendar`} title="Put it on the calendar in the next free slot" className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-indigo-300"><CalendarPlus size={16} /></button>
        </form>
      )}
      <form action={deleteTodo}>
        <input type="hidden" name="id" value={t.id} />
        <button type="submit" aria-label={`Delete "${t.title}"`} className="hidden h-10 w-10 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-800 hover:text-red-400 sm:flex"><Trash2 size={15} /></button>
      </form>
     </div>
     </SwipeRow>
    </li>
  );
}

export default async function TodosPage({ searchParams }: { searchParams: Promise<{ v?: string; new?: string; rescueError?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const rows = await db.select().from(todos).where(eq(todos.userId, user.id)).orderBy(asc(todos.done), asc(todos.dueDate));

  const acct = process.env.GOOGLE_CLIENT_ID ? await getAccount(user.id) : null;
  const can = !!acct && acct !== "missing";
  const blocks = new Map<string, Block>(can ? (await blocksFor(user.id)).map((b) => [b.todoId, b]) : []);
  const view = VIEWS.find((x) => x.key === sp.v) ?? VIEWS[0];
  const open = (s: TodoScope) => rows.filter((t) => t.scope === s && !t.done).length;
  const nav: TabItem[] = VIEWS.map((x) => ({
    key: x.key,
    label: x.scope ? `${x.label}${open(x.scope) ? ` · ${open(x.scope)}` : ""}` : x.label,
    icon: x.icon,
    hint: x.hint,
    href: `/todos?v=${x.key}`,
  }));

  let body: React.ReactNode;
  if (view.scope) {
    const scoped = rows.filter((t) => t.scope === view.scope);
    const pending = scoped.filter((t) => !t.done);
    const doneHere = scoped.filter((t) => t.done);
    // Daily to-dos stuck 3+ days move to the Overdue rescue panel instead of this list.
    const stuckCut = addDaysISO(today, -3);
    const overdue = pending.filter((t) => t.dueDate && t.dueDate < today && !(view.scope === "daily" && t.dueDate <= stuckCut));
    const dueToday = pending.filter((t) => t.dueDate === today);
    const upcoming = pending.filter((t) => t.dueDate && t.dueDate > today);
    const undated = pending.filter((t) => !t.dueDate);
    const doneToday = doneHere.filter((t) => (t.doneAt ? t.doneAt.toISOString().slice(0, 10) : t.dueDate) === today);
    const dayTotal = dueToday.length + overdue.length + doneToday.length;
    body = (
      <div className="space-y-4">
        <form action={createTodo} className="flex items-center gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-1.5 pl-3 focus-within:border-indigo-500/60">
          <Plus size={18} className="shrink-0 text-neutral-500" />
          <input type="hidden" name="scope" value={view.scope} />
          <VoiceField name="title" required maxLength={300} autoFocus={sp.new === "1"} placeholder={view.add} inputClassName="bg-transparent py-2 text-[16px] text-neutral-100 placeholder:text-neutral-500 focus:outline-none sm:text-sm" />
          <input type="date" name="dueDate" defaultValue={view.scope === "daily" ? today : ""} aria-label="Due date" className="hidden rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-xs text-neutral-300 sm:block" />
          <button type="submit" className="h-10 shrink-0 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-500">Add</button>
        </form>

        <p className="-mt-2 text-[11px] text-neutral-600 sm:hidden">Swipe a task right to tick it, left to delete, or press and hold for options.</p>
        {view.scope === "daily" && dayTotal > 0 && <ListProgress done={doneToday.length} total={dayTotal} label="done today" />}
        {view.scope !== "daily" && scoped.length > 0 && <ListProgress done={doneHere.length} total={scoped.length} />}

        {pending.length === 0 && doneHere.length === 0 && <EmptyState title="Nothing here yet" subtitle="Add your first task above." />}
        {pending.length === 0 && doneHere.length > 0 && <p className="rounded-2xl border border-emerald-800/40 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-200">All clear. Everything here is done.</p>}

        {(() => {
          const groups = duplicateGroups(scoped, new Set(blocks.keys()));
          const n = groups.reduce((a, g) => a + g.copies.length, 0);
          if (!n) return null;
          return (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-800/50 bg-amber-950/20 px-4 py-3">
              <p className="min-w-0 flex-1 text-sm text-amber-100">
                {n} {n === 1 ? "task is" : "tasks are"} listed more than once ({groups.slice(0, 2).map((g) => `“${g.keep.title.slice(0, 40)}”`).join(", ")}{groups.length > 2 ? "…" : ""}). Keep one of each?
              </p>
              <form action={mergeTodoDuplicates}>
                <PendingButton pending="Merging…" className="inline-flex h-10 items-center rounded-lg bg-amber-500 px-3 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-60">Merge duplicates</PendingButton>
              </form>
            </div>
          );
        })()}
        {view.scope === "daily" && <OverdueRescue userId={user.id} calendar={can} back="/todos" limit={10} error={sp.rescueError} />}
        {overdue.length > 0 && <ListGroup title="Overdue" count={overdue.length} tone="alert"><RowList>{overdue.map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList></ListGroup>}
        {dueToday.length > 0 && <ListGroup title="Today" count={dueToday.length} tone="accent"><RowList>{dueToday.map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList></ListGroup>}
        {upcoming.length > 0 && <ListGroup title="Coming up" count={upcoming.length}><RowList>{upcoming.map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList></ListGroup>}
        {undated.length > 0 && <ListGroup title="Anytime" count={undated.length}><RowList>{undated.map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList></ListGroup>}
        {doneHere.length > 0 && (
          <ListGroup title="Done" count={doneHere.length} tone="good" collapsible hint="tap to show">
            <RowList>{doneHere.slice(0, 30).map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList>
            {doneHere.length > 30 && <p className="mt-2 text-xs text-neutral-500">Showing the latest 30. The Done tab has them all.</p>}
          </ListGroup>
        )}
      </div>
    );
  } else {
    const done = rows.filter((t) => t.done).sort((a, b) => ((b.doneAt?.toISOString() ?? b.dueDate ?? "") > (a.doneAt?.toISOString() ?? a.dueDate ?? "") ? 1 : -1));
    const when = (t: Todo) => t.doneAt?.toISOString().slice(0, 10) ?? t.dueDate ?? today;
    body = done.length === 0 ? (
      <EmptyState title="Nothing finished yet" subtitle="Ticked tasks are filed here by month." />
    ) : (
      <div className="space-y-2">
        {groupBy(done, (t) => when(t).slice(0, 7)).map(([k, list], i) => (
          <Folder key={k} title={monthLabel(when(list[0]))} count={list.length} latest={list[0].title} open={i === 0} tint="bg-emerald-500/15 text-emerald-200">
            <RowList>{list.map((t) => <Row key={t.id} t={t} today={today} b={blocks.get(t.id)} can={can} />)}</RowList>
          </Folder>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader image={photoUrl("todos")} title="To-Dos" subtitle="Daily, monthly and yearly tasks, sorted by what needs you first." />
      <TabNav tabs={nav} active={view.key} />
      {body}
      <TabFooter tabs={nav} active={view.key} />
    </div>
  );
}
