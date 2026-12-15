"use server";

import { db } from "@/db";
import { exists, sameText } from "@/lib/dedupe";
import { recoveryCheckins, recoveryResets, recoveryTrackers } from "@/db/schema";
import { recoveryPlans } from "@/db/schema-recovery";
import { requireUser } from "@/lib/auth";
import { PLAN_FIELDS } from "@/lib/recovery";
import { streakDayCount, todayISO } from "@/lib/utils";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? "").trim().slice(0, max);
const refresh = (id?: string) => {
  revalidatePath("/recovery");
  if (id) revalidatePath(`/recovery/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/life");
};

/** Only touch trackers that belong to you. */
async function own(userId: string, id: string) {
  const [t] = await db.select().from(recoveryTrackers).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, userId))).limit(1);
  return t ?? null;
}

export async function createTracker(formData: FormData) {
  const user = await requireUser();
  const name = str(formData, "name", 80);
  if (!name) return;
  const raw = str(formData, "startDate", 10);
  const startDate = ISO.test(raw) && raw <= todayISO() ? raw : todayISO();
  const targetDays = Math.min(3650, Math.max(1, Math.round(Number(formData.get("targetDays")) || 1000)));
  const notes = str(formData, "notes") || null;

  let id: string | null = null;
  if (!(await exists(recoveryTrackers, and(eq(recoveryTrackers.userId, user.id), eq(recoveryTrackers.active, true), sameText(recoveryTrackers.name, name))))) {
    const [row] = await db.insert(recoveryTrackers).values({ userId: user.id, name, startDate, targetDays, notes }).returning({ id: recoveryTrackers.id });
    id = row.id;
  }
  refresh();
  redirect(id ? `/recovery/${id}?tab=plan&new=1` : "/recovery");
}

/** Edit the basics: name, target, and correcting the start date of the current streak. */
export async function updateTracker(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "id", 64);
  const t = await own(user.id, id);
  if (!t) return;
  const name = str(formData, "name", 80) || t.name;
  const targetDays = Math.min(3650, Math.max(1, Math.round(Number(formData.get("targetDays")) || t.targetDays)));
  const raw = str(formData, "startDate", 10);
  const startDate = ISO.test(raw) && raw <= todayISO() ? raw : t.startDate;
  await db.update(recoveryTrackers).set({ name, targetDays, startDate, updatedAt: new Date() }).where(eq(recoveryTrackers.id, id));
  refresh(id);
  redirect(`/recovery/${id}?tab=manage&saved=1`);
}

export async function updateTrackerNotes(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "id", 64);
  const notes = str(formData, "notes") || null;
  await db.update(recoveryTrackers).set({ notes, updatedAt: new Date() }).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, user.id)));
  refresh(id);
}

export async function savePlan(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "trackerId", 64);
  if (!(await own(user.id, id))) return;
  const values = Object.fromEntries(PLAN_FIELDS.map((f) => [f.key, str(formData, f.key, 3000)])) as Record<(typeof PLAN_FIELDS)[number]["key"], string>;
  await db
    .insert(recoveryPlans)
    .values({ trackerId: id, userId: user.id, ...values })
    .onConflictDoUpdate({ target: recoveryPlans.trackerId, set: { ...values, updatedAt: new Date() } });
  refresh(id);
  redirect(`/recovery/${id}?tab=plan&saved=1`);
}

export async function archiveTracker(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "id", 64);
  await db.update(recoveryTrackers).set({ active: false, updatedAt: new Date() }).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, user.id)));
  refresh(id);
  redirect("/recovery");
}

export async function reactivateTracker(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "id", 64);
  await db.update(recoveryTrackers).set({ active: true, updatedAt: new Date() }).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, user.id)));
  refresh(id);
}

/** Permanent: only goes through when the confirmation box was ticked. */
export async function deleteTracker(formData: FormData) {
  const user = await requireUser();
  const id = str(formData, "id", 64);
  if (formData.get("confirm") !== "on") redirect(`/recovery/${id}?tab=manage&confirm=1`);
  await db.delete(recoveryTrackers).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, user.id)));
  refresh();
  redirect("/recovery");
}

/**
 * Log a reset (a slip) and start again from today. The streak that just ended is filed in the
 * history, so it still counts toward the longest streak and total clean days.
 */
export async function logReset(formData: FormData) {
  const user = await requireUser();
  const trackerId = str(formData, "trackerId", 64);
  const tracker = await own(user.id, trackerId);
  if (!tracker) return;
  const trigger = str(formData, "trigger", 200);
  const what = str(formData, "note");
  const note = [trigger && `Trigger: ${trigger}`, what].filter(Boolean).join(" — ") || null;
  const today = todayISO();
  // One reset per tracker per day, and the streak only restarts when the reset is new.
  if (!(await exists(recoveryResets, and(eq(recoveryResets.trackerId, trackerId), eq(recoveryResets.resetDate, today))))) {
    await db.insert(recoveryResets).values({ trackerId, resetDate: today, streakDaysAtReset: Math.max(0, streakDayCount(tracker.startDate) - 1), note });
    await db.update(recoveryTrackers).set({ startDate: today, updatedAt: new Date() }).where(eq(recoveryTrackers.id, trackerId));
  }
  refresh(trackerId);
  redirect(`/recovery/${trackerId}?tab=today&reset=1`);
}

/** Today's check-in: craving level (1–5) and an optional note. Saving again updates the same day. */
export async function addCheckin(trackerId: string, formData: FormData) {
  const user = await requireUser();
  if (!(await own(user.id, trackerId))) return;
  const raw = str(formData, "checkinDate", 10);
  const checkinDate = ISO.test(raw) && raw <= todayISO() ? raw : todayISO();
  const n = Number(formData.get("cravingLevel"));
  const cravingLevel = n >= 1 && n <= 5 ? Math.round(n) : null;
  const noteRaw = formData.get("note");
  const note = noteRaw === null ? undefined : str(formData, "note") || null;
  await db
    .insert(recoveryCheckins)
    .values({ trackerId, checkinDate, cravingLevel, note: note ?? null })
    .onConflictDoUpdate({
      target: [recoveryCheckins.trackerId, recoveryCheckins.checkinDate],
      set: note === undefined ? { cravingLevel, updatedAt: new Date() } : { cravingLevel, note, updatedAt: new Date() },
    });
  refresh(trackerId);
}

/** One-tap check-in from the overview (craving buttons). */
export async function quickCheckin(formData: FormData) {
  const id = str(formData, "trackerId", 64);
  await addCheckin(id, formData);
}
