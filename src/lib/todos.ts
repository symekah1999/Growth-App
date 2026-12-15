import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { todos } from "@/db/schema";

export const normTitle = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Add a to-do unless the same task (same words, ignoring case and spacing) is already open in
 * that list. Every place that creates to-dos goes through here, so a double tap, a replayed
 * offline save or the assistant repeating itself can't make copies.
 */
export async function addTodoOnce(userId: string, title: string, scope: string, dueDate: string | null): Promise<{ id: string; created: boolean }> {
  const clean = title.trim().slice(0, 300);
  const [same] = await db
    .select({ id: todos.id })
    .from(todos)
    .where(and(eq(todos.userId, userId), eq(todos.scope, scope), eq(todos.done, false), sql`lower(regexp_replace(trim(${todos.title}), '\\s+', ' ', 'g')) = ${normTitle(clean)}`))
    .limit(1);
  if (same) {
    // Bring it to the requested day rather than adding a second copy.
    if (dueDate) await db.update(todos).set({ dueDate, updatedAt: new Date() }).where(eq(todos.id, same.id));
    return { id: same.id, created: false };
  }
  const [row] = await db.insert(todos).values({ userId, title: clean, scope, dueDate }).returning({ id: todos.id });
  return { id: row.id, created: true };
}

/** Open to-dos that repeat another open one in the same list: [kept, ...copies] per group. */
export function duplicateGroups<T extends { id: string; title: string; scope: string; done: boolean; dueDate: string | null }>(rows: T[], blocked: Set<string> = new Set()) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    if (r.done) continue;
    const k = `${r.scope}|${normTitle(r.title)}`;
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      // Keep the one on the calendar, else the one due latest (closest to now).
      const keep = g.find((r) => blocked.has(r.id)) ?? [...g].sort((a, b) => (b.dueDate ?? "").localeCompare(a.dueDate ?? ""))[0];
      return { keep, copies: g.filter((r) => r !== keep) };
    });
}
