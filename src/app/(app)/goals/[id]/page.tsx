import { db } from "@/db";
import { goalMilestones, goals } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { and, asc, desc, eq } from "drizzle-orm";
import { goalEvents } from "@/db/schema-goals";
import { deadlinePresets } from "@/lib/goal-timeline";
import { PendingButton } from "@/components/PendingButton";
import { CalendarClock, History, RotateCcw } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader, Card, Input, Button, Badge } from "@/components/ui";
import {
  addMilestone,
  toggleMilestone,
  deleteMilestone,
  updateGoalProgress,
  updateMilestoneDueDate,
  rescheduleGoal,
  resetGoal,
} from "../actions";
import { addDaysISO, attempt, daysBetween, formatDate, todayISO, toISODate } from "@/lib/utils";
import { daysLeftLabel, goalPacing } from "@/lib/pacing";
import { PacingBadge, PacedProgressBar } from "@/components/PacingBadge";

export default async function GoalDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ moved?: string; restarted?: string; err?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const today = todayISO();

  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, user.id)))
    .limit(1);

  if (!goal) notFound();

  const milestones = await db
    .select()
    .from(goalMilestones)
    .where(eq(goalMilestones.goalId, id))
    .orderBy(asc(goalMilestones.sortOrder), asc(goalMilestones.dueDate), asc(goalMilestones.createdAt));

  const pacing = goalPacing(goal, today);
  const addMilestoneWithId = addMilestone.bind(null, id);
  const nextMilestone = milestones
    .filter((m) => !m.done && m.dueDate)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))[0];
  const overdueMilestones = milestones.filter((m) => !m.done && m.dueDate && m.dueDate < today).length;
  const events = await attempt(db.select().from(goalEvents).where(and(eq(goalEvents.goalId, id), eq(goalEvents.userId, user.id))).orderBy(desc(goalEvents.createdAt)), null);
  const started = toISODate(goal.createdAt);
  const planLength = goal.targetDate ? Math.max(7, daysBetween(started, goal.targetDate)) : null;
  const resetDefault = planLength ? addDaysISO(today, planLength) : "";
  const presets = deadlinePresets(goal.targetDate, today);
  const moved = (events ?? []).filter((e) => e.kind === "reschedule").length;
  const resets = (events ?? []).filter((e) => e.kind === "reset").length;

  return (
    <div>
      <PageHeader
        title={goal.title}
        subtitle={goal.description ?? undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{goal.category}</Badge>
            <Badge>{goal.status}</Badge>
            <PacingBadge pacing={pacing} />
          </div>
        }
      />

      {sp.restarted && <p className="mb-4 rounded-xl border border-indigo-800/50 bg-indigo-950/30 px-4 py-3 text-sm text-indigo-100" role="status">Goal restarted from today: progress is back to 0, every milestone is open again, and pacing now runs from today. The previous attempt is kept in the history below.</p>}
      {sp.moved && <p className="mb-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">New deadline saved{goal.targetDate ? ` — ${formatDate(goal.targetDate)}` : ""}.</p>}

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <PacedProgressBar progress={goal.progress} expected={pacing.expected} />
            </div>
            <span className="w-10 text-right text-sm text-neutral-400">{goal.progress}%</span>
          </div>
          <p className="mt-3 text-sm text-neutral-300">{pacing.message}</p>
          <form action={updateGoalProgress} className="mt-4 flex items-center gap-2">
            <input type="hidden" name="id" value={goal.id} />
            <input type="range" name="progress" min={0} max={100} defaultValue={goal.progress} className="flex-1 accent-indigo-500" />
            <Button type="submit" variant="ghost">
              Update %
            </Button>
          </form>
          {milestones.length > 0 && (
            <p className="mt-2 text-xs text-neutral-500">Ticking milestones below updates progress automatically.</p>
          )}
        </Card>

        <Card>
          <h2 className="flex items-center gap-1.5 text-sm font-medium text-neutral-300"><CalendarClock size={14} className="text-indigo-300" /> Timeline</h2>
          {goal.targetDate ? (
            <>
              <p className={`mt-2 text-2xl font-semibold ${pacing.status === "overdue" ? "text-[#f07070]" : "text-neutral-50"}`}>{daysLeftLabel(pacing.daysLeft) ?? "—"}</p>
              <p className="text-xs text-neutral-500">
                due {formatDate(goal.targetDate)} · {resets ? "restarted" : "started"} {formatDate(started)}
              </p>
              {pacing.requiredPerWeek !== null && pacing.status !== "done" && (
                <p className="mt-2 text-xs text-neutral-400">
                  Needed pace: <span className="font-medium text-neutral-200">{pacing.requiredPerWeek}% / week</span>
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-neutral-500">No deadline yet. Set one below to track your pace.</p>
          )}
          {(moved > 0 || resets > 0) && (
            <p className="mt-2 text-[11px] text-neutral-500">{moved ? `Rescheduled ${moved}×` : ""}{moved && resets ? " · " : ""}{resets ? `reset ${resets}×` : ""}</p>
          )}
          <a href="#timeline" className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-800">
            <CalendarClock size={13} /> Adjust timeline or reset
          </a>
        </Card>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-neutral-300">Milestones</h2>
          <div className="flex gap-2 text-xs">
            {nextMilestone && (
              <span className="text-neutral-400">
                next checkpoint: <span className="text-neutral-200">{nextMilestone.title}</span> · {formatDate(nextMilestone.dueDate!)}
              </span>
            )}
            {overdueMilestones > 0 && <Badge className="border-[#d03b3b]/60 text-[#f07070]">{overdueMilestones} overdue</Badge>}
          </div>
        </div>
        <form action={addMilestoneWithId} className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input name="title" placeholder="Add a milestone / checkpoint" required />
          <Input
            type="date"
            name="dueDate"
            className="sm:w-40"
            max={goal.targetDate ?? undefined}
            title="Checkpoint due date (optional)"
          />
          <Button type="submit">Add</Button>
        </form>

        {milestones.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Break this goal into dated checkpoints — completing them auto-updates progress above.
          </p>
        ) : (
          <ul className="space-y-2">
            {milestones.map((m) => {
              const dLeft = m.dueDate ? daysBetween(today, m.dueDate) : null;
              const overdue = !m.done && dLeft !== null && dLeft < 0;
              const soon = !m.done && dLeft !== null && dLeft >= 0 && dLeft <= 7;
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-800 px-3 py-2">
                  <form action={toggleMilestone}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="goalId" value={id} />
                    <input type="hidden" name="done" value={String(m.done)} />
                    <button type="submit" aria-label={m.done ? "Mark not done" : "Mark done"}>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border ${
                          m.done ? "border-indigo-500 bg-indigo-500 text-white" : "border-neutral-600"
                        }`}
                      >
                        {m.done && "✓"}
                      </span>
                    </button>
                  </form>
                  <span className={`min-w-0 flex-1 text-sm ${m.done ? "text-neutral-500 line-through" : "text-neutral-200"}`}>
                    {m.title}
                  </span>
                  {m.dueDate && (
                    <span
                      className={`text-xs ${
                        overdue ? "text-[#f07070]" : soon ? "text-[#fab219]" : "text-neutral-500"
                      }`}
                    >
                      {overdue ? `${Math.abs(dLeft!)}d overdue` : m.done ? formatDate(m.dueDate) : dLeft === 0 ? "due today" : `in ${dLeft}d`}
                    </span>
                  )}
                  <form action={updateMilestoneDueDate} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="goalId" value={id} />
                    <input
                      type="date"
                      name="dueDate"
                      defaultValue={m.dueDate ?? ""}
                      aria-label="Checkpoint due date"
                      className="rounded border border-neutral-800 bg-transparent px-1.5 py-0.5 text-xs text-neutral-400"
                    />
                    <button type="submit" className="text-xs text-neutral-500 hover:text-neutral-200">
                      set
                    </button>
                  </form>
                  <form action={deleteMilestone}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="goalId" value={id} />
                    <button type="submit" className="text-xs text-red-500 hover:text-red-400">
                      remove
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <section id="timeline" className="mt-6 scroll-mt-24">
        <h2 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><CalendarClock size={13} className="text-indigo-300" /> Change the timeline</h2>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card className="p-0">
            <form action={rescheduleGoal} className="space-y-4 p-4 sm:p-5">
              <input type="hidden" name="id" value={goal.id} />
              <div>
                <p className="text-sm font-semibold text-neutral-100">Move the deadline</p>
                <p className="mt-0.5 text-xs text-neutral-500">Progress and ticked milestones stay as they are. Pick a preset or a date.</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => (
                  <button key={p.label} type="submit" name="preset" value={p.date} className="rounded-full border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:border-indigo-500/60 hover:bg-indigo-600/10" title={formatDate(p.date)}>
                    {p.label} <span className="text-neutral-500">· {formatDate(p.date, { day: "numeric", month: "short" })}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label htmlFor="g-new" className="mb-1 block text-xs text-neutral-400">Or a specific date</label>
                  <Input id="g-new" type="date" name="targetDate" min={addDaysISO(today, 1)} defaultValue={goal.targetDate && goal.targetDate > today ? goal.targetDate : ""} />
                </div>
                <div className="flex items-end">
                  <PendingButton pending="Saving…" className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">Save date</PendingButton>
                </div>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-xs text-neutral-400">Open milestones</legend>
                <div className="grid gap-1.5 sm:grid-cols-3">
                  {[
                    { v: "shift", t: "Move with it", d: "Same distance from the deadline" },
                    { v: "spread", t: "Spread evenly", d: "From today to the new date" },
                    { v: "keep", t: "Keep dates", d: "Don't change them" },
                  ].map((o) => (
                    <label key={o.v} className="cursor-pointer">
                      <input type="radio" name="milestones" value={o.v} defaultChecked={o.v === "shift"} className="peer sr-only" />
                      <span className="block rounded-xl border border-neutral-800 px-3 py-2 text-xs peer-checked:border-indigo-500/70 peer-checked:bg-indigo-600/10">
                        <span className="block font-medium text-neutral-100">{o.t}</span>
                        <span className="text-neutral-500">{o.d}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Input name="note" maxLength={500} placeholder="Why the change? (optional, kept in the history)" />
              {sp.err === "date" && <p className="text-xs text-[#f07070]">Pick a date after today.</p>}
            </form>
          </Card>

          <Card className="p-0">
            <details id="reset" open={sp.err === "confirm"} className="group">
              <summary className="flex cursor-pointer list-none items-start gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
                <RotateCcw size={18} className="mt-0.5 shrink-0 text-amber-300" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-neutral-100">Reset and start again</span>
                  <span className="mt-0.5 block text-xs text-neutral-500">Progress back to 0, every milestone reopened, and pacing measured from today. For when the plan needs a clean restart, not just more time.</span>
                </span>
                <span className="text-xs text-indigo-300 group-open:hidden">Open</span>
              </summary>
              <form action={resetGoal} className="space-y-3 border-t border-neutral-800 p-4 sm:p-5">
                <input type="hidden" name="id" value={goal.id} />
                <div>
                  <label htmlFor="g-reset" className="mb-1 block text-xs text-neutral-400">New deadline</label>
                  <Input id="g-reset" type="date" name="targetDate" min={addDaysISO(today, 1)} defaultValue={resetDefault} />
                  <p className="mt-1 text-[11px] text-neutral-500">{planLength ? `Defaults to the same ${planLength}-day plan, counted from today.` : "Optional. Leave empty for no deadline."}</p>
                </div>
                <fieldset>
                  <legend className="mb-1.5 text-xs text-neutral-400">Milestone dates</legend>
                  <div className="flex flex-wrap gap-3 text-xs text-neutral-300">
                    <label className="flex items-center gap-1.5"><input type="radio" name="milestones" value="shift" defaultChecked className="accent-indigo-500" /> Move with the new plan</label>
                    <label className="flex items-center gap-1.5"><input type="radio" name="milestones" value="spread" className="accent-indigo-500" /> Spread evenly</label>
                    <label className="flex items-center gap-1.5"><input type="radio" name="milestones" value="keep" className="accent-indigo-500" /> Keep</label>
                  </div>
                </fieldset>
                <Input name="note" maxLength={500} placeholder="What will be different this time? (optional)" />
                <label className={`flex items-start gap-2 text-xs ${sp.err === "confirm" ? "text-[#f07070]" : "text-neutral-300"}`}>
                  <input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4 accent-amber-500" />
                  Reset progress from {goal.progress}% to 0 and reopen {milestones.filter((m) => m.done).length} ticked milestone{milestones.filter((m) => m.done).length === 1 ? "" : "s"}. The old attempt stays in the history.
                </label>
                <div className="flex justify-end">
                  <PendingButton pending="Resetting…" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-700/70 bg-amber-500/10 px-4 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60">
                    <RotateCcw size={14} /> Reset goal
                  </PendingButton>
                </div>
              </form>
            </details>
          </Card>
        </div>

        <Card className="mt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-neutral-300"><History size={14} /> Timeline history</h3>
          {events === null ? (
            <p className="text-xs text-neutral-500">To keep a history of changes, run <code className="rounded bg-neutral-800 px-1">drizzle/manual/goal-events.sql</code> once in the Neon SQL editor. Rescheduling and resetting work without it.</p>
          ) : events.length === 0 ? (
            <p className="text-xs text-neutral-500">No changes yet. Started {formatDate(started)}{goal.targetDate ? `, due ${formatDate(goal.targetDate)}` : ""}.</p>
          ) : (
            <ol className="relative ml-1.5 border-l border-neutral-800">
              {events.map((e) => (
                <li key={e.id} className="relative pb-3 pl-4 last:pb-0">
                  <span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ${e.kind === "reset" ? "bg-amber-400" : "bg-indigo-400"}`} />
                  <p className="text-sm text-neutral-200">
                    {e.kind === "reset" ? "Reset" : "Deadline moved"}
                    <span className="ml-2 text-xs text-neutral-500">{formatDate(toISODate(e.createdAt), { day: "numeric", month: "short", year: "numeric" })}</span>
                  </p>
                  <p className="text-xs text-neutral-400">
                    {e.kind === "reset"
                      ? `Restarted${e.toDate ? ` with a deadline of ${formatDate(e.toDate)}` : ""}.`
                      : `${e.fromDate ? formatDate(e.fromDate) : "No deadline"} → ${e.toDate ? formatDate(e.toDate) : "none"}${e.fromDate && e.toDate ? ` (${daysBetween(e.fromDate, e.toDate) > 0 ? "+" : ""}${daysBetween(e.fromDate, e.toDate)} days)` : ""}.`}
                  </p>
                  {e.note && <p className="mt-0.5 text-xs text-neutral-500">{e.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>
    </div>
  );
}
