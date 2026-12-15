import { db } from "@/db";
import { DupNotice } from "@/components/DupNotice";
import { habitLogs, habits } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { and, desc, eq, gte } from "drizzle-orm";
import { PageHeader, Card, EmptyState, Input, Textarea, Button, Select } from "@/components/ui";
import { createHabit, toggleTodayLog, archiveHabit, deleteHabit } from "./actions";
import { addDaysISO, todayISO } from "@/lib/utils";
import { computeStreaks } from "@/lib/streaks";
import { DayHeatmap } from "@/components/charts/DayHeatmap";
import { photoUrl } from "@/lib/images";
import { Check, Flame, Plus } from "lucide-react";
import { TabFooter, TabNav, type TabItem } from "@/components/TabNav";
import { ListGroup, ListProgress, RowList } from "@/components/Lists";
import { SwipeRow, Toggle } from "@/components/Mobile";

const DAYS_BACK = 70;
const HEATMAP_DAYS = 182; // ~26 weeks

export default async function HabitsPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const today = todayISO();

  const activeHabits = await db
    .select()
    .from(habits)
    .where(and(eq(habits.userId, user.id), eq(habits.archived, false)))
    .orderBy(desc(habits.createdAt));

  const sinceISO = addDaysISO(today, -(HEATMAP_DAYS - 1));

  const habitsWithData = await Promise.all(
    activeHabits.map(async (h) => {
      const logs = await db
        .select()
        .from(habitLogs)
        .where(and(eq(habitLogs.habitId, h.id), gte(habitLogs.logDate, sinceISO)));
      const logDates = new Set(logs.map((l) => l.logDate));
      const { current, longest } = computeStreaks([...logDates].sort().reverse());
      return { habit: h, logDates, current, longest };
    }),
  );

  // Consistency heatmap: share of active habits done each day (only counting habits that existed that day)
  const heatCells = Array.from({ length: HEATMAP_DAYS }, (_, i) => {
    const date = addDaysISO(sinceISO, i);
    const existing = habitsWithData.filter((h) => h.habit.createdAt.toISOString().slice(0, 10) <= date);
    const done = existing.filter((h) => h.logDates.has(date)).length;
    const value = existing.length > 0 ? done / existing.length : 0;
    return {
      date,
      value,
      detail: existing.length === 0 ? "No habits yet" : `${done} of ${existing.length} habit${existing.length === 1 ? "" : "s"} done`,
    };
  });
  const last30 = heatCells.slice(-30).filter((c) => c.detail !== "No habits yet");
  const avg30 = last30.length ? Math.round((last30.reduce((s, c) => s + c.value, 0) / last30.length) * 100) : 0;
  const perfectDays = heatCells.filter((c) => c.value === 1).length;

  // build last DAYS_BACK day columns (oldest -> newest)
  const days: string[] = Array.from({ length: DAYS_BACK }, (_, i) => addDaysISO(today, i - (DAYS_BACK - 1)));

  const doneToday = habitsWithData.filter((h) => h.logDates.has(today)).length;
  const VIEWS: Omit<TabItem, "href">[] = [
    { key: "today", label: habitsWithData.length ? `Today · ${doneToday}/${habitsWithData.length}` : "Today", icon: "today", hint: "Tick off today's habits. Streaks update as you go." },
    { key: "insights", label: "Insights", icon: "insights", hint: "Your consistency over 26 weeks and each habit's last 10 weeks." },
    { key: "add", label: "Add", icon: "add", hint: "Start a new habit." },
    { key: "manage", label: "Manage", icon: "manage", hint: "Archive habits you've finished with, or delete them." },
  ];
  const view = VIEWS.some((x) => x.key === sp.v) ? sp.v! : "today";
  const nav: TabItem[] = VIEWS.map((x) => ({ ...x, href: `/habits?v=${x.key}` }));
  const week = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i - 6));

  const row = ({ habit, logDates, current }: (typeof habitsWithData)[number]) => {
    const loggedToday = logDates.has(today);
    return (
      <li key={habit.id}>
      <SwipeRow right={{ label: loggedToday ? "Undo" : "Done ✓", tone: "good", action: toggleTodayLog, fields: { habitId: habit.id, isLogged: String(loggedToday) }, intent: "habit" }}>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <Toggle
          action={toggleTodayLog}
          fields={{ habitId: habit.id, isLogged: String(loggedToday) }}
          intent="habit"
          pressed={loggedToday}
          label={loggedToday ? `Undo ${habit.name}` : `Mark ${habit.name} done`}
          className="shrink-0"
          on={<span className="flex h-11 w-11 items-center justify-center rounded-full border-2" style={{ borderColor: habit.color, backgroundColor: habit.color }}><Check size={18} strokeWidth={3} className="text-neutral-950" /></span>}
          off={<span className="flex h-11 w-11 items-center justify-center rounded-full border-2" style={{ borderColor: habit.color }} />}
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium leading-snug ${loggedToday ? "text-neutral-400" : "text-neutral-50"}`}>{habit.name}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex gap-0.5">{week.map((d) => <span key={d} title={d} className="h-1.5 w-4 rounded-full" style={{ backgroundColor: logDates.has(d) ? habit.color : "rgba(255,255,255,0.08)" }} />)}</div>
            <span className="text-[11px] text-neutral-500">{habit.targetPerWeek}×/week</span>
          </div>
        </div>
        {current > 0 && <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-orange-300"><Flame size={13} />{current}</span>}
      </div>
      </SwipeRow>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader image={photoUrl("habits")} title="Habits" subtitle="Small consistent actions, tracked daily." />
      <DupNotice userId={user.id} sections={["habits"]} back="/habits" />
      <TabNav tabs={nav} active={view} />

      {view === "today" && (
        habitsWithData.length === 0 ? <EmptyState title="No habits yet" subtitle="Open the Add tab to start your first streak." /> : (
          <div className="space-y-4">
            <ListProgress done={doneToday} total={habitsWithData.length} label="done today" />
            {doneToday < habitsWithData.length && <ListGroup title="To do today" count={habitsWithData.length - doneToday} tone="accent"><RowList>{habitsWithData.filter((h) => !h.logDates.has(today)).map(row)}</RowList></ListGroup>}
            {doneToday > 0 && <ListGroup title="Done today" count={doneToday} tone="good" collapsible open={doneToday === habitsWithData.length}><RowList>{habitsWithData.filter((h) => h.logDates.has(today)).map(row)}</RowList></ListGroup>}
          </div>
        )
      )}

      {view === "insights" && (
        habitsWithData.length === 0 ? <EmptyState title="No habits yet" subtitle="Insights appear once you track a habit." /> : (
          <div className="space-y-4">
            <Card>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-neutral-300">Consistency, last 26 weeks</h2>
                <div className="flex gap-4 text-xs text-neutral-400">
                  <span><span className="font-semibold text-neutral-100">{avg30}%</span> avg, last 30 days</span>
                  <span><span className="font-semibold text-neutral-100">{perfectDays}</span> perfect days</span>
                </div>
              </div>
              <DayHeatmap cells={heatCells} emptyLabel="none" />
            </Card>
            <ListGroup title="Each habit, last 10 weeks">
              <RowList>
                {habitsWithData.map(({ habit, logDates, current, longest }) => (
                  <li key={habit.id} className="px-3 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-neutral-100"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} /><span className="truncate">{habit.name}</span></p>
                      <span className="shrink-0 text-[11px] text-neutral-500">streak {current} · best {longest}</span>
                    </div>
                    <div className="mt-2 grid grid-flow-col grid-rows-7 justify-start gap-[3px]">
                      {days.map((d) => <div key={d} title={d} className="h-3 w-3 rounded-sm" style={{ backgroundColor: logDates.has(d) ? habit.color : "rgba(255,255,255,0.06)" }} />)}
                    </div>
                  </li>
                ))}
              </RowList>
            </ListGroup>
          </div>
        )
      )}

      {view === "add" && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-neutral-100"><Plus size={15} /> New habit</h2>
          <form action={createHabit} className="space-y-3">
            <Input name="name" placeholder="Habit name (e.g. Read 20 minutes)" required />
            <Textarea name="description" placeholder="Notes (optional)" rows={2} />
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-neutral-400">How often<Select name="frequency" defaultValue="daily" className="mt-1"><option value="daily">Daily</option><option value="weekly">Weekly</option></Select></label>
              <label className="text-xs text-neutral-400">Times a week<Input type="number" name="targetPerWeek" defaultValue={7} min={1} max={7} className="mt-1" /></label>
              <label className="text-xs text-neutral-400">Colour<input type="color" name="color" defaultValue="#6366f1" className="mt-1 h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800" /></label>
            </div>
            <Button type="submit" className="h-11 w-full sm:w-auto">Add habit</Button>
          </form>
        </Card>
      )}

      {view === "manage" && (
        habitsWithData.length === 0 ? <EmptyState title="Nothing to manage yet" /> : (
          <RowList>
            {habitsWithData.map(({ habit }) => (
              <li key={habit.id} className="flex min-h-12 items-center gap-2 px-3 py-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-100">{habit.name}</p>
                  {habit.description && <p className="truncate text-[11px] text-neutral-500">{habit.description}</p>}
                </div>
                <form action={archiveHabit}><input type="hidden" name="id" value={habit.id} /><button type="submit" className="h-9 rounded-lg px-2.5 text-xs text-neutral-300 hover:bg-neutral-800">Archive</button></form>
                <form action={deleteHabit}><input type="hidden" name="id" value={habit.id} /><button type="submit" className="h-9 rounded-lg px-2.5 text-xs text-neutral-500 hover:bg-neutral-800 hover:text-red-400">Delete</button></form>
              </li>
            ))}
          </RowList>
        )
      )}

      <TabFooter tabs={nav} active={view} />
    </div>
  );
}
