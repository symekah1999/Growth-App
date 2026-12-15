"use server";

import { db } from "@/db";
import { exists, sameText } from "@/lib/dedupe";
import { goalMilestones, goals } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function createGoal(formData: FormData) {
  const user = await requireUser();

  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const description = String(formData.get("description") ?? "").trim() || null;
  const category = String(formData.get("category") ?? "general").trim() || "general";
  const targetDate = String(formData.get("targetDate") ?? "") || null;

  if (!(await exists(goals, and(eq(goals.userId, user.id), eq(goals.status, "active"), sameText(goals.title, title)))))
    await db.insert(goals).values({ userId: user.id, title, description, category, targetDate });
  revalidatePath("/goals");
}

export async function updateGoalStatus(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));

  await db
    .update(goals)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(goals.id, id), eq(goals.userId, user.id)));

  revalidatePath("/goals");
  revalidatePath(`/goals/${id}`);
}

export async function updateGoalProgress(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const progress = Math.max(0, Math.min(100, Number(formData.get("progress") ?? 0)));

  await db
    .update(goals)
    .set({ progress, updatedAt: new Date() })
    .where(and(eq(goals.id, id), eq(goals.userId, user.id)));

  revalidatePath("/goals");
  revalidatePath(`/goals/${id}`);
}

export async function deleteGoal(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  await db.delete(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  revalidatePath("/goals");
}

export async function addMilestone(goalId: string, formData: FormData) {
  await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const dueDate = String(formData.get("dueDate") ?? "") || null;

  if (!(await exists(goalMilestones, and(eq(goalMilestones.goalId, goalId), sameText(goalMilestones.title, title)))))
    await db.insert(goalMilestones).values({ goalId, title, dueDate });
  revalidatePath(`/goals/${goalId}`);
}

export async function updateGoalDeadline(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const targetDate = String(formData.get("targetDate") ?? "") || null;

  await db
    .update(goals)
    .set({ targetDate, updatedAt: new Date() })
    .where(and(eq(goals.id, id), eq(goals.userId, user.id)));

  revalidatePath("/goals");
  revalidatePath(`/goals/${id}`);
  revalidatePath("/dashboard");
}

export async function updateMilestoneDueDate(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id"));
  const goalId = String(formData.get("goalId"));
  const dueDate = String(formData.get("dueDate") ?? "") || null;

  await db.update(goalMilestones).set({ dueDate, updatedAt: new Date() }).where(eq(goalMilestones.id, id));
  revalidatePath(`/goals/${goalId}`);
}

export async function toggleMilestone(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id"));
  const goalId = String(formData.get("goalId"));
  const done = formData.get("done") === "true";

  await db.update(goalMilestones).set({ done: !done, updatedAt: new Date() }).where(eq(goalMilestones.id, id));

  // auto-update parent goal progress based on milestone completion ratio
  const rows = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, goalId));
  if (rows.length > 0) {
    const doneCount = rows.filter((r) => (r.id === id ? !done : r.done)).length;
    const progress = Math.round((doneCount / rows.length) * 100);
    await db.update(goals).set({ progress, updatedAt: new Date() }).where(eq(goals.id, goalId));
  }

  revalidatePath(`/goals/${goalId}`);
  revalidatePath("/goals");
}

export async function deleteMilestone(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id"));
  const goalId = String(formData.get("goalId"));
  await db.delete(goalMilestones).where(eq(goalMilestones.id, id));
  revalidatePath(`/goals/${goalId}`);
}

// ---------------------------------------------------------------------------
// TIMELINE: reschedule and reset
// ---------------------------------------------------------------------------
const ISO_D = /^\d{4}-\d{2}-\d{2}$/;
const MODES = ["shift", "spread", "keep"] as const;

async function ownGoal(userId: string, id: string) {
  const [g] = await db.select().from(goals).where(and(eq(goals.id, id), eq(goals.userId, userId))).limit(1);
  return g ?? null;
}

async function logEvent(v: { goalId: string; userId: string; kind: "reschedule" | "reset"; fromDate: string | null; toDate: string | null; note: string }) {
  const { goalEvents } = await import("@/db/schema-goals");
  await db.insert(goalEvents).values(v).catch(() => undefined); // history is best-effort until goal-events.sql is run
}

function goalsRefresh(id: string) {
  revalidatePath("/goals");
  revalidatePath(`/goals/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/programs");
}

/** Move the deadline. Open milestones can keep their dates, move by the same amount, or be re-spread. */
export async function rescheduleGoal(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const g = await ownGoal(user.id, id);
  if (!g) return;
  const { todayISO, toISODate } = await import("@/lib/utils");
  const { moveMilestones } = await import("@/lib/goal-timeline");
  const today = todayISO();
  // A preset chip (submitted as "preset") wins over the date box.
  const raw = String(formData.get("preset") || formData.get("targetDate") || "");
  const { redirect } = await import("next/navigation");
  if (!ISO_D.test(raw) || raw <= today) redirect(`/goals/${id}?err=date#timeline`);
  const mode = MODES.find((m) => m === formData.get("milestones")) ?? "shift";
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  const ms = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, id));
  const start = toISODate(g.createdAt);
  for (const u of moveMilestones(ms, mode, { oldStart: start, oldEnd: g.targetDate, newStart: start, newEnd: raw, today })) {
    await db.update(goalMilestones).set({ dueDate: u.dueDate, updatedAt: new Date() }).where(eq(goalMilestones.id, u.id));
  }
  await db.update(goals).set({ targetDate: raw, status: g.status === "completed" ? g.status : "active", updatedAt: new Date() }).where(eq(goals.id, id));
  await logEvent({ goalId: id, userId: user.id, kind: "reschedule", fromDate: g.targetDate, toDate: raw, note });
  goalsRefresh(id);
  redirect(`/goals/${id}?moved=1#timeline`);
}

/**
 * Start the goal again: progress back to 0, every milestone unticked, and the plan restarted from
 * a chosen day (today by default). The goal's start date becomes that day, so pacing is measured
 * from the restart. The previous attempt is kept in the timeline history.
 */
export async function resetGoal(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const g = await ownGoal(user.id, id);
  if (!g) return;
  const { redirect } = await import("next/navigation");
  if (formData.get("confirm") !== "on") redirect(`/goals/${id}?err=confirm#reset`);
  const { addDaysISO, daysBetween, todayISO, toISODate } = await import("@/lib/utils");
  const { moveMilestones } = await import("@/lib/goal-timeline");
  const today = todayISO();
  const oldStart = toISODate(g.createdAt);
  // Default new deadline: the same length of plan as before, counted from today.
  const length = g.targetDate ? Math.max(7, daysBetween(oldStart, g.targetDate)) : null;
  const raw = String(formData.get("targetDate") ?? "");
  const newEnd = ISO_D.test(raw) && raw > today ? raw : length ? addDaysISO(today, length) : null;
  const mode = MODES.find((m) => m === formData.get("milestones")) ?? "shift";
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  const ms = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, id));
  await db.update(goalMilestones).set({ done: false, updatedAt: new Date() }).where(eq(goalMilestones.goalId, id));
  if (newEnd) {
    const reopened = ms.map((m) => ({ ...m, done: false }));
    for (const u of moveMilestones(reopened, mode, { oldStart, oldEnd: g.targetDate, newStart: today, newEnd, today })) {
      await db.update(goalMilestones).set({ dueDate: u.dueDate, updatedAt: new Date() }).where(eq(goalMilestones.id, u.id));
    }
  }
  // createdAt is the start of the current attempt (pacing measures from it).
  await db.update(goals).set({ progress: 0, status: "active", targetDate: newEnd, createdAt: new Date(), updatedAt: new Date() }).where(eq(goals.id, id));
  await logEvent({
    goalId: id,
    userId: user.id,
    kind: "reset",
    fromDate: oldStart,
    toDate: newEnd,
    note: [`Was ${g.progress}% done${g.targetDate ? `, due ${g.targetDate}` : ""}.`, note].filter(Boolean).join(" "),
  });
  goalsRefresh(id);
  redirect(`/goals/${id}?restarted=1`);
}
