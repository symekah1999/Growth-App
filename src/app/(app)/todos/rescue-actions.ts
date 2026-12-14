"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { todos } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { scheduleTodoBlock } from "@/lib/agent";
import { addDaysISO, todayISO } from "@/lib/utils";

/**
 * Overdue rescue: a to-do stuck for 3+ days gets one of three honest outcomes —
 * a real slot on the calendar, a fresh date, or let go.
 */
export async function rescueTodo(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id") ?? "").slice(0, 64);
  const how = String(fd.get("how") ?? "");
  const back = String(fd.get("back") ?? "/todos") === "/today" ? "/today" : String(fd.get("back")) === "/agent" ? "/agent" : "/todos";
  const where = and(eq(todos.id, id), eq(todos.userId, user.id));
  let msg = "";
  if (how === "book") {
    try {
      const ev = await scheduleTodoBlock(user.id, id);
      await db.update(todos).set({ dueDate: ev.day, updatedAt: new Date() }).where(where);
    } catch (e) {
      msg = e instanceof Error ? e.message : "Could not book a slot.";
    }
  } else if (how === "tomorrow") {
    await db.update(todos).set({ dueDate: addDaysISO(todayISO(), 1), updatedAt: new Date() }).where(where);
  } else if (how === "today") {
    await db.update(todos).set({ dueDate: todayISO(), updatedAt: new Date() }).where(where);
  } else if (how === "drop") {
    await db.delete(todos).where(where);
  }
  for (const p of ["/todos", "/today", "/agent", "/dashboard"]) revalidatePath(p);
  redirect(msg ? `${back}?rescueError=${encodeURIComponent(msg.slice(0, 160))}#rescue` : `${back}?saved=1#rescue`);
}
