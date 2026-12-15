"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { activityLogs, googleAccounts, todoBlocks } from "@/db/schema-agent";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { addDaysISO } from "@/lib/utils";
import { at, createEvent, deleteEvent, getAccount, listEvents, nairobiDay, revoke } from "@/lib/google";
import { logActivityFor, scheduleTodoBlock } from "@/lib/agent";
import { setTodoDone } from "@/lib/agent-todos";
import { addTodoOnce } from "@/lib/todos";
import { todos } from "@/db/schema";

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const go = (q: string) => {
  revalidatePath("/agent");
  revalidatePath("/today");
  revalidatePath("/todos");
  redirect(`/agent?${q}`);
};

async function account(userId: string) {
  const a = await getAccount(userId);
  if (!a || a === "missing") throw new Error("Google Calendar is not connected.");
  return a;
}

/** Put the ticked proposals from the plan on the calendar. */
export async function applyPlan(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const day = ISO.test(str(fd, "day")) ? str(fd, "day") : nairobiToday();
  const picks = fd.getAll("p").map(String);
  let n = 0;
  for (const raw of picks.slice(0, 30)) {
    try {
      const p = JSON.parse(raw) as { kind: string; title: string; start: number; end: number; todoId?: string };
      if (!["deep", "todo", "habit", "training"].includes(p.kind) || !(p.end > p.start) || p.end - p.start > 6 * 3600_000) continue;
      if (nairobiDay(p.start) !== day) continue;
      const ev = await createEvent(a, { title: String(p.title).slice(0, 200), start: p.start, end: p.end, kind: p.kind, todoId: p.todoId });
      if (p.todoId) {
        await db.insert(todoBlocks).values({ todoId: p.todoId, userId: user.id, eventId: ev.id, startAt: new Date(p.start), endAt: new Date(p.end) })
          .onConflictDoUpdate({ target: todoBlocks.todoId, set: { eventId: ev.id, startAt: new Date(p.start), endAt: new Date(p.end) } });
      }
      n++;
    } catch { /* skip a bad one, keep going */ }
  }
  go(`v=plan&day=${day}&added=${n}`);
}

/** "Schedule" on a to-do row: first free slot today, else the next days. */
export async function scheduleTodo(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  try {
    await scheduleTodoBlock(user.id, id);
  } catch (e) {
    console.error(e);
  }
  revalidatePath("/todos");
  revalidatePath("/today");
  revalidatePath("/agent");
}

export async function unscheduleTodo(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const [b] = await db.select().from(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  if (b) {
    const a = await getAccount(user.id);
    if (a && a !== "missing") await deleteEvent(a, b.eventId).catch(() => undefined);
    await db.delete(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  }
  revalidatePath("/todos");
  revalidatePath("/agent");
}

/** Did it happen? Done / partly / skipped for one calendar event. */
export async function logActivity(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const id = str(fd, "id", 300);
  const day = ISO.test(str(fd, "day")) ? str(fd, "day") : nairobiToday();
  const status = str(fd, "status", 10);
  if (!["done", "partly", "skipped"].includes(status)) return;
  const events = await listEvents(a, at(day, "00:00"), at(addDaysISO(day, 1), "00:00"));
  const ev = events.find((e) => e.id === id);
  if (!ev) return;
  await logActivityFor(user.id, { ...ev, day }, status, str(fd, "note", 500), str(fd, "pillar", 30));
  revalidatePath("/agent");
  revalidatePath("/today");
  revalidatePath("/todos");
}

export async function removeAgentEvent(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const id = str(fd, "id", 300);
  await deleteEvent(a, id).catch(() => undefined);
  await db.delete(todoBlocks).where(and(eq(todoBlocks.userId, user.id), eq(todoBlocks.eventId, id)));
  go(`v=plan&day=${ISO.test(str(fd, "day")) ? str(fd, "day") : nairobiToday()}`);
}

export async function saveAgentSettings(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const num = (k: string, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, Math.round(Number(fd.get(k)) || d)));
  const settings = {
    dayStart: HM.test(str(fd, "dayStart")) ? str(fd, "dayStart") : "06:00",
    dayEnd: HM.test(str(fd, "dayEnd")) ? str(fd, "dayEnd") : "21:30",
    deepMinutes: num("deepMinutes", 30, 240, 90),
    todoMinutes: num("todoMinutes", 10, 120, 30),
    habitMinutes: num("habitMinutes", 10, 120, 30),
    buffer: num("buffer", 0, 30, 10),
  };
  const calendarId = str(fd, "calendarId", 300) || a.calendarId;
  // Keep anything else stored in settings (e.g. backup status).
  await db.update(googleAccounts).set({ settings: { ...(a.settings ?? {}), ...settings }, calendarId }).where(eq(googleAccounts.userId, user.id));
  go("v=settings&saved=1");
}

export async function disconnectGoogle() {
  const user = await requireUser();
  const a = await getAccount(user.id);
  if (a && a !== "missing") {
    await revoke(a);
    await db.delete(googleAccounts).where(eq(googleAccounts.userId, user.id));
  }
  go("v=settings&disconnected=1");
}

/** Quick add from the agent page: a one-off event at a set time. */
export async function addQuickEvent(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const title = str(fd, "title", 200);
  const day = ISO.test(str(fd, "day")) ? str(fd, "day") : nairobiToday();
  const time = HM.test(str(fd, "time")) ? str(fd, "time") : null;
  const minutes = Math.min(480, Math.max(10, Math.round(Number(fd.get("minutes")) || 30)));
  if (!title || !time) return;
  const start = at(day, time);
  await createEvent(a, { title, start, end: start + minutes * 60_000, kind: "event" });
  go(`v=plan&day=${day}&added=1`);
}

/**
 * Clear extra copies of the same block (same title, start and end) that Growth OS put on the
 * calendar — today and the next two weeks. Only events Growth OS made are removed; the copy
 * linked to a to-do is kept, and anything pointing at a removed copy is moved to the kept one.
 */
export async function removeDuplicates(fd: FormData) {
  const user = await requireUser();
  const a = await account(user.id);
  const from = addDaysISO(nairobiToday(), -1);
  const events = await listEvents(a, at(from, "00:00"), at(addDaysISO(from, 16), "00:00"));
  let n = 0;
  for (const e of events) {
    for (const d of e.dupes ?? []) {
      if (!d.mine) continue;
      try {
        await deleteEvent(a, d.id);
        n++;
      } catch { /* already gone */ }
      await db.update(todoBlocks).set({ eventId: e.id }).where(and(eq(todoBlocks.userId, user.id), eq(todoBlocks.eventId, d.id)));
      await db.update(activityLogs).set({ eventId: e.id }).where(and(eq(activityLogs.userId, user.id), eq(activityLogs.eventId, d.id))).catch(() => undefined);
    }
  }
  const back = str(fd, "v", 20);
  go(`v=${["plan", "track", "week", "settings"].includes(back) ? back : "plan"}&cleaned=${n}`);
}

// ---- To-dos tab ---------------------------------------------------------------------------

/** Add a to-do for a day, and (if asked) put it on the calendar at a time or in the first free slot. */
export async function addAgentTodo(fd: FormData) {
  const user = await requireUser();
  const title = str(fd, "title", 300);
  if (!title) return go("v=todos");
  const today = nairobiToday();
  const pick = str(fd, "day", 12);
  const day = pick === "tomorrow" ? addDaysISO(today, 1) : ISO.test(pick) ? pick : today;
  const row = await addTodoOnce(user.id, title, "daily", day);
  const when = str(fd, "when", 8);
  const minutes = Math.min(240, Math.max(10, Math.round(Number(fd.get("minutes")) || 30)));
  let err = "";
  if (when === "auto" || when === "time") {
    try {
      const time = str(fd, "time", 5);
      if (when === "time" && !HM.test(time)) err = "time";
      else await scheduleTodoBlock(user.id, row.id, { day, minutes, start: when === "time" ? at(day, time) : undefined });
    } catch (e) {
      console.error(e);
      err = "cal";
    }
  }
  go(`v=todos&${row.created ? "added=1" : "added=dup"}${err ? `&err=${err}` : ""}`);
}

/** Tick or untick a to-do. The form says which state it wants, so a double tap can't flip it back. */
export async function toggleAgentTodo(fd: FormData) {
  const user = await requireUser();
  await setTodoDone(user.id, str(fd, "id", 64), str(fd, "done", 5) === "true");
  revalidatePath("/agent");
  revalidatePath("/today");
  revalidatePath("/todos");
  revalidatePath("/dashboard");
}

/** Move a to-do to another day. A calendar block for the old day is taken off the calendar. */
export async function moveAgentTodo(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const day = ISO.test(str(fd, "day")) ? str(fd, "day") : addDaysISO(nairobiToday(), 1);
  const [b] = await db.select().from(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  if (b) {
    const a = await getAccount(user.id);
    if (a && a !== "missing") await deleteEvent(a, b.eventId).catch(() => undefined);
    await db.delete(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  }
  await db.update(todos).set({ dueDate: day, updatedAt: new Date() }).where(and(eq(todos.id, id), eq(todos.userId, user.id)));
  revalidatePath("/agent");
  revalidatePath("/today");
  revalidatePath("/todos");
}

/** Delete a to-do and take its calendar block with it. */
export async function deleteAgentTodo(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const [b] = await db.select().from(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  if (b) {
    const a = await getAccount(user.id);
    if (a && a !== "missing") await deleteEvent(a, b.eventId).catch(() => undefined);
    await db.delete(todoBlocks).where(and(eq(todoBlocks.todoId, id), eq(todoBlocks.userId, user.id)));
  }
  await db.delete(todos).where(and(eq(todos.id, id), eq(todos.userId, user.id)));
  revalidatePath("/agent");
  revalidatePath("/today");
  revalidatePath("/todos");
  revalidatePath("/dashboard");
}
