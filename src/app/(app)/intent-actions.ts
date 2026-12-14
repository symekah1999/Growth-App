"use server";

import { requireUser } from "@/lib/auth";
import { toggleCheckToday, toggleHabitToday, toggleTodoToday, logTodontToday } from "./today/actions";
import { toggleTodo } from "./todos/actions";
import { toggleTodayLog } from "./habits/actions";
import { logTodont } from "./todont/actions";

const HANDLERS: Record<string, (fd: FormData) => Promise<unknown>> = {
  "today-check": toggleCheckToday,
  "today-habit": toggleHabitToday,
  "today-todo": toggleTodoToday,
  "today-todont": logTodontToday,
  todo: toggleTodo,
  habit: toggleTodayLog,
  todont: logTodont,
};

/** Replays one tap that was made offline. A redirect from the handler still counts as done. */
export async function replayIntent(kind: string, fields: Record<string, string>): Promise<{ ok: boolean }> {
  await requireUser();
  const fn = HANDLERS[kind];
  if (!fn) return { ok: true }; // unknown kinds are dropped rather than blocking the queue
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
  try {
    await fn(fd);
  } catch (e) {
    if (!String((e as { digest?: string })?.digest ?? "").startsWith("NEXT_REDIRECT")) throw e;
  }
  return { ok: true };
}
