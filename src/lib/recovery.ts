import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { recoveryCheckins, recoveryResets, recoveryTrackers } from "@/db/schema";
import { recoveryPlans, type RecoveryPlan } from "@/db/schema-recovery";
import { addDaysISO, attempt, streakDayCount, todayISO } from "@/lib/utils";
import { headlineInsight, recoveryInsights, RECOVERY_MILESTONES } from "@/lib/recovery-insights";

/**
 * Recovery, worked out in one place so the overview, the tracker page and the dashboard agree:
 * the day count, every past attempt, milestones with their dates, a 13-week calendar of clean days,
 * slips and check-ins, and the craving trend.
 */

export type Tracker = typeof recoveryTrackers.$inferSelect;
export type Reset = typeof recoveryResets.$inferSelect;
export type Checkin = typeof recoveryCheckins.$inferSelect;

export const CRAVING = [
  { n: 1, label: "None", cls: "bg-emerald-500", text: "text-emerald-300" },
  { n: 2, label: "Mild", cls: "bg-lime-400", text: "text-lime-300" },
  { n: 3, label: "Moderate", cls: "bg-amber-400", text: "text-amber-300" },
  { n: 4, label: "Strong", cls: "bg-orange-500", text: "text-orange-300" },
  { n: 5, label: "Intense", cls: "bg-rose-500", text: "text-rose-300" },
] as const;
export const cravingOf = (n: number | null | undefined) => CRAVING.find((c) => c.n === n) ?? null;

export const PLAN_FIELDS: { key: keyof Omit<RecoveryPlan, "trackerId" | "userId" | "updatedAt">; label: string; hint: string; placeholder: string }[] = [
  { key: "reasons", label: "My reasons", hint: "Why this matters. Read these first when it gets hard.", placeholder: "My health and energy\nBeing present for my family\nMoney for the things I'm building" },
  { key: "triggers", label: "My triggers", hint: "People, places, times and feelings that make it harder.", placeholder: "Friday evenings\nStress after a long day\nCertain friends or places" },
  { key: "warnings", label: "Early warning signs", hint: "Thoughts and behaviours that come before a slip.", placeholder: "Skipping the evening ritual\n\"Just this once\" thinking\nIsolating, not answering calls" },
  { key: "coping", label: "What I do instead", hint: "Concrete actions that work for you. Short and doable.", placeholder: "Walk for 15 minutes\nCold water, then 10 slow breaths\nPray, then read Proverbs" },
  { key: "support", label: "Who I call", hint: "Names (and numbers if you like) of people in your corner.", placeholder: "Brother — call first\nMentor\nAccountability partner" },
  { key: "ifSlip", label: "If I slip", hint: "The plan for the next 24 hours, written while you're calm.", placeholder: "Tell one person the same day\nLog the reset honestly — no hiding\nRemove what's left and restart tomorrow morning" },
];

export const lines = (s: string | null | undefined) => (s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

/** Past attempts as date ranges, newest first. A reset on day R after an N-day streak covered R-N … R-1. */
export function attemptsOf(t: Tracker, resets: Reset[], today = todayISO()) {
  const past = resets.map((r) => ({ start: addDaysISO(r.resetDate, -Math.max(0, r.streakDaysAtReset)), end: addDaysISO(r.resetDate, -1), days: r.streakDaysAtReset, endedOn: r.resetDate, note: r.note, current: false }));
  return [{ start: t.startDate, end: today, days: streakDayCount(t.startDate, today), endedOn: null as string | null, note: null as string | null, current: true }, ...past];
}

/** Milestones up to the target, with the date each was (or will be) reached. */
export function milestonesOf(t: Tracker, today = todayISO()) {
  const current = streakDayCount(t.startDate, today);
  const list = [...new Set([...RECOVERY_MILESTONES.filter((m) => m <= t.targetDays), t.targetDays])].sort((a, b) => a - b);
  return list.map((m) => ({ day: m, date: addDaysISO(t.startDate, m - 1), reached: current >= m, left: Math.max(0, m - current) }));
}

export type DayCell = { day: string; state: "clean" | "slip" | "before" | "future"; craving: number | null };

/** The last 13 weeks (Monday-aligned columns) for the calendar grid. */
export function calendarOf(t: Tracker, resets: Reset[], checkins: Checkin[], today = todayISO()) {
  const atts = attemptsOf(t, resets, today);
  const slips = new Set(resets.map((r) => r.resetDate));
  const crav = new Map(checkins.map((c) => [c.checkinDate, c.cravingLevel]));
  const firstEver = atts.reduce((min, a) => (a.start < min ? a.start : min), t.startDate);
  const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const start = addDaysISO(today, -(dow + 7 * 12));
  return Array.from({ length: 13 }, (_, w) =>
    Array.from({ length: 7 }, (_, d): DayCell => {
      const day = addDaysISO(start, w * 7 + d);
      if (day > today) return { day, state: "future", craving: null };
      if (slips.has(day)) return { day, state: "slip", craving: crav.get(day) ?? null };
      if (day < firstEver) return { day, state: "before", craving: null };
      const clean = atts.some((a) => day >= a.start && day <= a.end);
      return { day, state: clean ? "clean" : "before", craving: crav.get(day) ?? null };
    }),
  );
}

export function summarize(t: Tracker, resets: Reset[], checkins: Checkin[], today = todayISO()) {
  const current = streakDayCount(t.startDate, today);
  const pastStreaks = resets.map((r) => r.streakDaysAtReset);
  const longest = Math.max(current, ...pastStreaks, 0);
  const total = current + pastStreaks.reduce((a, b) => a + b, 0);
  const ms = milestonesOf(t, today);
  const next = ms.find((m) => !m.reached) ?? null;
  const prev = [...ms].reverse().find((m) => m.reached) ?? null;
  const segFrom = prev?.day ?? 0;
  const toNextPct = next ? Math.round(((current - segFrom) / Math.max(1, next.day - segFrom)) * 100) : 100;
  const todayCheckin = checkins.find((c) => c.checkinDate === today) ?? null;
  const recent = checkins.filter((c) => c.cravingLevel !== null).slice(0, 7);
  const avgCraving = recent.length ? Math.round((recent.reduce((a, c) => a + (c.cravingLevel ?? 0), 0) / recent.length) * 10) / 10 : null;
  const input = { name: t.name, currentDays: current, targetDays: t.targetDays, pastStreaks, checkins, checkedInToday: !!todayCheckin };
  return {
    current,
    longest,
    total,
    attempts: resets.length + 1,
    pct: Math.min(100, Math.round((current / t.targetDays) * 1000) / 10),
    next,
    toNextPct,
    personalBest: current >= longest && resets.length > 0,
    todayCheckin,
    avgCraving,
    headline: headlineInsight(input),
    insights: recoveryInsights(input),
  };
}

/** Everything for the overview in three queries (no per-tracker round trips). */
export async function loadAll(userId: string) {
  const trackers = await db.select().from(recoveryTrackers).where(eq(recoveryTrackers.userId, userId)).orderBy(desc(recoveryTrackers.active), desc(recoveryTrackers.createdAt));
  const ids = trackers.map((t) => t.id);
  const since = addDaysISO(todayISO(), -100);
  const [resets, checkins] = ids.length
    ? await Promise.all([
        db.select().from(recoveryResets).where(inArray(recoveryResets.trackerId, ids)).orderBy(desc(recoveryResets.resetDate)),
        db.select().from(recoveryCheckins).where(inArray(recoveryCheckins.trackerId, ids)).orderBy(desc(recoveryCheckins.checkinDate)),
      ])
    : [[], []];
  return trackers.map((t) => {
    const r = resets.filter((x) => x.trackerId === t.id);
    const c = checkins.filter((x) => x.trackerId === t.id && x.checkinDate >= since);
    return { tracker: t, resets: r, checkins: c, s: summarize(t, r, c) };
  });
}

export async function loadOne(userId: string, id: string) {
  const [tracker] = await db.select().from(recoveryTrackers).where(and(eq(recoveryTrackers.id, id), eq(recoveryTrackers.userId, userId))).limit(1);
  if (!tracker) return null;
  const [resets, checkins, plan] = await Promise.all([
    db.select().from(recoveryResets).where(eq(recoveryResets.trackerId, id)).orderBy(desc(recoveryResets.resetDate)),
    db.select().from(recoveryCheckins).where(eq(recoveryCheckins.trackerId, id)).orderBy(desc(recoveryCheckins.checkinDate)).limit(120),
    attempt(db.select().from(recoveryPlans).where(and(eq(recoveryPlans.trackerId, id), eq(recoveryPlans.userId, userId))), null),
  ]);
  return { tracker, resets, checkins, plan: plan?.[0] ?? null, planReady: plan !== null, s: summarize(tracker, resets, checkins) };
}
