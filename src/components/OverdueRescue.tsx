import { and, eq, lte } from "drizzle-orm";
import { CalendarPlus, LifeBuoy, ArrowRight, Sun, X } from "lucide-react";
import { db } from "@/db";
import { todos } from "@/db/schema";
import { addDaysISO, attempt, daysBetween, todayISO } from "@/lib/utils";
import { rescueTodo } from "@/app/(app)/todos/rescue-actions";
import { PendingButton } from "@/components/PendingButton";

const STUCK_DAYS = 3;

/** Daily to-dos left undone for 3+ days, oldest first. */
export async function stuckTodos(userId: string) {
  const cutoff = addDaysISO(todayISO(), -STUCK_DAYS);
  const rows = await attempt(
    db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.scope, "daily"), eq(todos.done, false), lte(todos.dueDate, cutoff))).orderBy(todos.dueDate),
    [] as (typeof todos.$inferSelect)[],
  );
  return rows;
}

/**
 * "Overdue rescue": instead of a list that quietly grows, each stuck to-do gets a decision —
 * book a real slot (when Google Calendar is linked), give it a fresh date, or let it go.
 */
export async function OverdueRescue({ userId, calendar, back, limit = 5, error }: { userId: string; calendar: boolean; back: "/todos" | "/today" | "/agent"; limit?: number; error?: string }) {
  const rows = await stuckTodos(userId);
  if (!rows.length) return null;
  const today = todayISO();
  const btn = "inline-flex min-h-9 items-center gap-1 rounded-lg border border-neutral-700 px-2.5 text-xs text-neutral-200 hover:bg-neutral-800 active:bg-neutral-800 disabled:opacity-60";
  const act = (id: string, how: string, label: React.ReactNode, cls = btn) => (
    <form action={rescueTodo}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="how" value={how} />
      <input type="hidden" name="back" value={back} />
      <PendingButton pending="…" className={cls}>{label}</PendingButton>
    </form>
  );
  return (
    <section id="rescue" className="mb-4 scroll-mt-24 rounded-2xl border border-amber-900/50 bg-amber-950/10 p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
        <LifeBuoy size={13} /> Overdue rescue · {rows.length} stuck {rows.length === 1 ? "to-do" : "to-dos"}
      </p>
      <p className="mt-1 text-xs text-neutral-400">Undone for {STUCK_DAYS}+ days. Give each one a real decision.</p>
      <ul className="mt-3 space-y-2.5">
        {rows.slice(0, limit).map((t) => (
          <li key={t.id} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm leading-snug text-neutral-100">{t.title}</p>
              <span className="shrink-0 text-[11px] text-amber-300/80">{daysBetween(t.dueDate!, today)}d late</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {calendar && act(t.id, "book", <><CalendarPlus size={13} /> Book next free slot</>, "inline-flex min-h-9 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60")}
              {act(t.id, "today", <><Sun size={13} /> Today</>)}
              {act(t.id, "tomorrow", <><ArrowRight size={13} /> Tomorrow</>)}
              {act(t.id, "drop", <><X size={13} /> Let it go</>, "inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs text-neutral-500 hover:text-rose-300 disabled:opacity-60")}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > limit && <p className="mt-2 text-xs text-neutral-500">+{rows.length - limit} more on the To-dos page.</p>}
      {error && <p className="mt-3 rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{error}</p>}
    </section>
  );
}
