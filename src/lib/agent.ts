import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { habitLogs, habits, todos } from "@/db/schema";
import { activityLogs, todoBlocks } from "@/db/schema-agent";
import { addDaysISO, attempt, todayISO } from "@/lib/utils";
import { loadChallenge, nairobiToday } from "@/lib/challenge";
import { at, createEvent, getAccount, listEvents, settingsOf, type Account, type CalEvent } from "@/lib/google";
import { freeSlots, planDay, take, type PlanInput, type TrainingInput } from "@/lib/planner";

/**
 * Everything the Day agent needs for one day, in one place: the Google account, that day's
 * events, what is waiting to be planned (decisive task, to-dos, habits) and what you logged.
 */

export type AgentState =
  | { status: "unconfigured" } // GOOGLE_CLIENT_ID / SECRET not set in Vercel
  | { status: "missing" } // agent.sql not run yet
  | { status: "disconnected" }
  | { status: "error"; message: string; account: Account }
  | { status: "ok"; account: Account; events: CalEvent[] };

export async function agentState(userId: string, fromDay: string, days = 1): Promise<AgentState> {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return { status: "unconfigured" };
  const a = await getAccount(userId);
  if (a === "missing") return { status: "missing" };
  if (!a) return { status: "disconnected" };
  try {
    const events = await listEvents(a, at(fromDay, "00:00"), at(addDaysISO(fromDay, days), "00:00"));
    return { status: "ok", account: a, events };
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : "Could not reach Google Calendar.", account: a };
  }
}

/** The decisive task, open to-dos for the day and habits not yet done. */
export async function planInput(userId: string, day: string): Promise<PlanInput> {
  const utcToday = todayISO();
  const [ch, tds, hb, training] = await Promise.all([
    loadChallenge(userId).catch(() => null),
    attempt(db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.done, false), eq(todos.scope, "daily"), lte(todos.dueDate, day))), []),
    attempt(db.select().from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false))), []),
    trainingInput(day),
  ]);
  const morning = ch?.rituals?.find((r) => r.day === day && r.kind === "morning")?.answers as Record<string, string> | undefined;
  const oneThing = morning?.task1 || ch?.days.find((d) => d.day === addDaysISO(day, -1))?.tomorrowTask || undefined;
  const ids = hb.map((h) => h.id);
  const doneIds = new Set(
    ids.length && day === utcToday
      ? (await attempt(db.select({ id: habitLogs.habitId }).from(habitLogs).where(and(inArray(habitLogs.habitId, ids), eq(habitLogs.logDate, day))), [])).map((x) => x.id)
      : [],
  );
  return {
    oneThing,
    todos: tds.map((t) => ({ id: t.id, title: t.title, overdue: !!t.dueDate && t.dueDate < day })),
    habits: hb.filter((h) => !doneIds.has(h.id) && h.frequency === "daily").map((h) => ({ id: h.id, name: h.name })),
    training,
  };
}

/** This week's training from Fitness OS, or null when the link isn't set up (no fitness_events table / no workouts). */
export async function trainingInput(day: string): Promise<TrainingInput | null> {
  try {
    const { trainingSummary } = await import("@/lib/fitness");
    const t = await trainingSummary(day);
    if (!t) return null;
    return { trainedToday: t.last.date === day, sessions: t.week.sessions, target: t.week.target, lastTitle: t.last.title };
  } catch {
    return null;
  }
}

export async function proposePlan(userId: string, day: string) {
  const st = await agentState(userId, day);
  if (st.status !== "ok") return { st, plan: null };
  const input = await planInput(userId, day);
  return { st, plan: planDay(st.events, day, settingsOf(st.account), input) };
}

/** Put one to-do on the calendar: at a given time, or in the first free slot today (else tomorrow). */
export async function scheduleTodoBlock(userId: string, todoId: string, opts: { day?: string; start?: number; minutes?: number } = {}) {
  const a = await getAccount(userId);
  if (!a || a === "missing") throw new Error("Google Calendar is not connected.");
  const [t] = await db.select().from(todos).where(and(eq(todos.id, todoId), eq(todos.userId, userId)));
  if (!t) throw new Error("To-do not found.");
  const s = settingsOf(a);
  const minutes = opts.minutes ?? s.todoMinutes;
  let slot: { start: number; end: number } | null = null;
  if (opts.start) slot = { start: opts.start, end: opts.start + minutes * 60_000 };
  else {
    const first = opts.day ?? nairobiToday();
    for (const day of [first, addDaysISO(first, 1), addDaysISO(first, 2)]) {
      const events = await listEvents(a, at(day, "00:00"), at(addDaysISO(day, 1), "00:00"));
      slot = take(freeSlots(events, day, s), minutes, 0);
      if (slot) break;
    }
  }
  if (!slot) throw new Error("No free slot in the next three days.");
  const ev = await createEvent(a, { title: t.title, start: slot.start, end: slot.end, kind: "todo", todoId: t.id, description: "To-do from Growth OS" });
  await db
    .insert(todoBlocks)
    .values({ todoId: t.id, userId, eventId: ev.id, startAt: new Date(slot.start), endAt: new Date(slot.end) })
    .onConflictDoUpdate({ target: todoBlocks.todoId, set: { eventId: ev.id, startAt: new Date(slot.start), endAt: new Date(slot.end) } });
  return ev;
}

export async function blocksFor(userId: string) {
  return attempt(db.select().from(todoBlocks).where(eq(todoBlocks.userId, userId)), [] as (typeof todoBlocks.$inferSelect)[]);
}

export async function activityFor(userId: string, fromDay: string, toDay: string) {
  return attempt(
    db.select().from(activityLogs).where(and(eq(activityLogs.userId, userId), gte(activityLogs.day, fromDay), lte(activityLogs.day, toDay))),
    null as (typeof activityLogs.$inferSelect)[] | null,
  );
}

/** Mark what happened with an event; a done to-do block also ticks the to-do itself. */
export async function logActivityFor(userId: string, ev: { id: string; title: string; start: number; end: number; day: string; todoId?: string }, status: string, note = "", pillar = "") {
  const minutes = status === "skipped" ? 0 : Math.round((ev.end - ev.start) / 60_000) * (status === "partly" ? 0.5 : 1);
  const values = { title: ev.title, startAt: new Date(ev.start), endAt: new Date(ev.end), minutes: Math.round(minutes), status, note, pillar, updatedAt: new Date() };
  await db.insert(activityLogs).values({ userId, eventId: ev.id, day: ev.day, ...values }).onConflictDoUpdate({ target: [activityLogs.userId, activityLogs.eventId, activityLogs.day], set: values });
  if (ev.todoId && status === "done") {
    await db.update(todos).set({ done: true, doneAt: new Date(), updatedAt: new Date() }).where(and(eq(todos.id, ev.todoId), eq(todos.userId, userId)));
  }
}
