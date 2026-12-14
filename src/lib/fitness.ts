import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { fitnessEvents, habitLogs, habits, type FitnessWorkoutPayload } from "@/db/schema";

/** Habit names that count as "trained today" (first non-archived match gets ticked). */
const TRAINING_HABIT = /\b(gym|workout|train(ing)?|(weight)?lift(ing)?|exercise|fitness|strength|weights)\b/i;

/** Verify `X-Fitness-OS-Signature: sha256=<hex>` = HMAC-SHA256(raw body, GROWTH_OS_SECRET). */
export function validSignature(raw: string, header: string | null, secret = process.env.GROWTH_OS_SECRET) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export function isWorkoutEvent(e: unknown): e is FitnessWorkoutPayload {
  const x = e as Partial<FitnessWorkoutPayload> | null;
  return !!x && x.type === "workout.completed" && typeof x.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && typeof x.title === "string";
}

/** Store a workout and tick the training habit for that day. Returns what happened. */
export async function receiveWorkout(raw: string, event: FitnessWorkoutPayload) {
  const dedupeKey = createHash("sha256").update(raw).digest("hex");
  const inserted = await db
    .insert(fitnessEvents)
    .values({ eventType: event.type, eventDate: event.date, dedupeKey, payload: event })
    .onConflictDoNothing()
    .returning({ id: fitnessEvents.id });
  const all = await db.select({ id: habits.id, name: habits.name }).from(habits).where(eq(habits.archived, false));
  const habit = all.find((h) => TRAINING_HABIT.test(h.name)) ?? null;
  let ticked = false;
  if (habit) {
    const r = await db.insert(habitLogs).values({ habitId: habit.id, logDate: event.date }).onConflictDoNothing().returning({ d: habitLogs.logDate });
    ticked = r.length > 0;
  }
  return { stored: inserted.length > 0, habit: habit?.name ?? null, ticked };
}

/** Training snapshot for the dashboard and the assistant. */
export async function trainingSummary(today: string) {
  const since = new Date(new Date(today + "T00:00:00Z").getTime() - 41 * 864e5).toISOString().slice(0, 10);
  const rows = await db
    .select({ date: fitnessEvents.eventDate, payload: fitnessEvents.payload })
    .from(fitnessEvents)
    .where(and(eq(fitnessEvents.eventType, "workout.completed"), gte(fitnessEvents.eventDate, since)))
    .orderBy(desc(fitnessEvents.eventDate), desc(fitnessEvents.receivedAt));
  if (!rows.length) return null;
  const monday = (d: string) => {
    const x = new Date(d + "T00:00:00Z");
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
    return x.toISOString().slice(0, 10);
  };
  const wk = monday(today);
  const thisWeek = rows.filter((r) => monday(r.date) === wk);
  const last = rows[0].payload;
  const prs = rows.flatMap((r) => r.payload.prs.map((p) => ({ ...p, date: r.date }))).slice(0, 5);
  const days30 = new Set(rows.filter((r) => r.date > new Date(new Date(today + "T00:00:00Z").getTime() - 30 * 864e5).toISOString().slice(0, 10)).map((r) => r.date)).size;
  return {
    last: { date: rows[0].date, title: last.title, sets: last.sets, tonnageKg: last.tonnageKg, minutes: last.minutes },
    week: { sessions: new Set(thisWeek.map((r) => r.date)).size, target: last.week?.target ?? 4 },
    streakWeeks: last.streakWeeks ?? 0,
    trainingDays30: days30,
    recentPrs: prs,
  };
}
