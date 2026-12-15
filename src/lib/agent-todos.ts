import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { todos } from "@/db/schema";
import { activityLogs } from "@/db/schema-agent";
import { attempt } from "@/lib/utils";
import { nairobiDay } from "@/lib/google";
import { blocksFor, logActivityFor } from "@/lib/agent";

/**
 * To-dos as the Day agent sees them: what is open, what was finished this week, and which
 * ones already sit on the calendar. Ticking a to-do here (or from chat) also marks its
 * calendar block as done, so the Track tab and the time log stay true without a second tap.
 */

export type AgentTodo = typeof todos.$inferSelect;
export type TodoBlockInfo = { eventId: string; start: number; end: number; day: string };

export async function agentTodos(userId: string, today: string) {
  const since = new Date(Date.now() - 8 * 86_400_000);
  const [open, recent, blocks] = await Promise.all([
    attempt(db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.scope, "daily"), eq(todos.done, false))), [] as AgentTodo[]),
    attempt(db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.scope, "daily"), eq(todos.done, true), gte(todos.doneAt, since))).orderBy(desc(todos.doneAt)).limit(40), [] as AgentTodo[]),
    blocksFor(userId),
  ]);
  const block = new Map<string, TodoBlockInfo>(blocks.map((b) => [b.todoId, { eventId: b.eventId, start: b.startAt.getTime(), end: b.endAt.getTime(), day: nairobiDay(b.startAt.getTime()) }]));
  const doneDay = (t: AgentTodo) => (t.doneAt ? nairobiDay(t.doneAt.getTime()) : "");
  const dueOf = (t: AgentTodo) => t.dueDate ?? today;
  const overdue = open.filter((t) => dueOf(t) < today).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
  const todayList = open.filter((t) => dueOf(t) === today);
  const tomorrow = open.filter((t) => dueOf(t) > today && dueOf(t) <= nextDay(today));
  const later = open.filter((t) => dueOf(t) > nextDay(today)).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
  const doneToday = recent.filter((t) => doneDay(t) === today).length;
  return { overdue, today: todayList, tomorrow, later, recent, block, doneToday, dueNow: overdue.length + todayList.length + doneToday, doneDay };
}

const nextDay = (d: string) => new Date(new Date(d + "T00:00:00Z").getTime() + 86_400_000).toISOString().slice(0, 10);

/**
 * Tick or untick one to-do. When it sits on the calendar, its block is logged as done (or the
 * log is cleared again if you untick it). Safe to call twice with the same value.
 */
export async function setTodoDone(userId: string, todoId: string, done: boolean): Promise<{ ok: boolean; title?: string }> {
  const [t] = await db.select().from(todos).where(and(eq(todos.id, todoId), eq(todos.userId, userId)));
  if (!t) return { ok: false };
  await db.update(todos).set({ done, doneAt: done ? new Date() : null, updatedAt: new Date() }).where(eq(todos.id, todoId));
  const b = (await blocksFor(userId)).find((x) => x.todoId === todoId);
  if (b) {
    const start = b.startAt.getTime();
    const day = nairobiDay(start);
    if (done) {
      await attempt(logActivityFor(userId, { id: b.eventId, title: t.title, start, end: b.endAt.getTime(), day, todoId }, "done"), undefined);
    } else {
      await attempt(db.delete(activityLogs).where(and(eq(activityLogs.userId, userId), eq(activityLogs.eventId, b.eventId), eq(activityLogs.day, day))), undefined);
    }
  }
  return { ok: true, title: t.title };
}
