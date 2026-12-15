"use server";

import { db } from "@/db";
import { addTodoOnce } from "@/lib/todos";
import { todos } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/utils";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function createTodo(formData: FormData) {
  const user = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const scope = String(formData.get("scope") ?? "daily");
  const dueDate = String(formData.get("dueDate") ?? "") || (scope === "daily" ? todayISO() : null);

  await addTodoOnce(user.id, title, scope, dueDate);
  revalidatePath("/todos");
  revalidatePath("/dashboard");
}

export async function toggleTodo(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const done = formData.get("done") === "true";

  await db
    .update(todos)
    .set({ done: !done, doneAt: !done ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(todos.id, id), eq(todos.userId, user.id)));

  revalidatePath("/todos");
  revalidatePath("/dashboard");
}

export async function deleteTodo(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  await db.delete(todos).where(and(eq(todos.id, id), eq(todos.userId, user.id)));
  revalidatePath("/todos");
  revalidatePath("/dashboard");
}

/** Remove open copies of the same task in the same list, keeping one (the scheduled or most recent). */
export async function mergeTodoDuplicates() {
  const user = await requireUser();
  const { duplicateGroups } = await import("@/lib/todos");
  const { blocksFor } = await import("@/lib/agent");
  const rows = await db.select().from(todos).where(and(eq(todos.userId, user.id), eq(todos.done, false)));
  const blocked = new Set((await blocksFor(user.id)).map((b) => b.todoId));
  for (const g of duplicateGroups(rows, blocked)) {
    for (const c of g.copies) await db.delete(todos).where(and(eq(todos.id, c.id), eq(todos.userId, user.id)));
  }
  revalidatePath("/todos");
  revalidatePath("/today");
  revalidatePath("/agent");
  revalidatePath("/dashboard");
}
