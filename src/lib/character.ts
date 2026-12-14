import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { lifeLessons } from "@/db/schema-lessons";
import { fitnessEvents } from "@/db/schema";
import { todontLogs } from "@/db/schema-life";
import { activityLogs } from "@/db/schema-agent";
import { loadProgressData } from "@/lib/progress";
import { loadChallenge } from "@/lib/challenge";
import { loadGratitude } from "@/lib/gratitude";
import { addDaysISO, attempt, streakDayCount, toISODate } from "@/lib/utils";

/**
 * The character sheet: everything you have actually done, turned into XP across six stats.
 * XP is only ever earned by real entries already in Growth OS — nothing here can be bought or ticked
 * directly — so the levels are an honest mirror, just a more motivating one.
 */

export type StatKey = "discipline" | "focus" | "spirit" | "wisdom" | "body" | "stewardship";

export const STATS: { key: StatKey; label: string; tagline: string; earn: string; color: string }[] = [
  { key: "discipline", label: "Discipline", tagline: "Doing it when you don't feel like it", earn: "Habit check-ins 10 · to-don'ts held 5 · rituals 10", color: "#f59e0b" },
  { key: "focus", label: "Focus", tagline: "Deep work on what matters", earn: "Deep-work blocks 30 · to-dos done 5 · calendar blocks done 1 per 10 min", color: "#818cf8" },
  { key: "spirit", label: "Spirit", tagline: "Faith, gratitude and stillness", earn: "Proverbs read 15 · gratitude entries 5 · morning rituals 5", color: "#a78bfa" },
  { key: "wisdom", label: "Wisdom", tagline: "Learning from life and writing it down", earn: "Journal entries 10 · lessons of life 20", color: "#38bdf8" },
  { key: "body", label: "Body", tagline: "Strength, energy and recovery", earn: "Training sessions 40 · clean recovery days 2 · daily score 2 per point", color: "#fb7185" },
  { key: "stewardship", label: "Stewardship", tagline: "Money, goals and keeping your word", earn: "Savings & debt payments 15 · milestones 25 · goals completed 100", color: "#34d399" },
];

const RANKS: [number, string][] = [
  [1, "Apprentice"],
  [5, "Builder"],
  [10, "Craftsman"],
  [15, "Steward"],
  [20, "Master"],
  [30, "Sage"],
  [40, "Legend"],
];

/** Level n needs 50·(n−1)² XP — early levels come quickly, later ones take real months. */
export const levelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
export const xpFor = (level: number) => 50 * (level - 1) ** 2;
export const rankOf = (level: number) => [...RANKS].reverse().find(([l]) => level >= l)![1];

type Gain = { stat: StatKey; xp: number; day: string };

export async function loadCharacter(userId: string, today: string) {
  const [data, ch, gratitude, lessons, tdLogs, acts, workouts] = await Promise.all([
    loadProgressData(userId),
    loadChallenge(userId).catch(() => null),
    loadGratitude(userId).catch(() => null),
    attempt(db.select({ day: lifeLessons.learnedOn }).from(lifeLessons).where(eq(lifeLessons.userId, userId)), []),
    attempt(db.select({ day: todontLogs.day, held: todontLogs.held }).from(todontLogs).where(eq(todontLogs.userId, userId)), []),
    attempt(db.select({ day: activityLogs.day, minutes: activityLogs.minutes, status: activityLogs.status }).from(activityLogs).where(and(eq(activityLogs.userId, userId), gte(activityLogs.day, "2000-01-01"))), []),
    attempt(db.select({ day: fitnessEvents.eventDate }).from(fitnessEvents).where(eq(fitnessEvents.eventType, "workout.completed")), []),
  ]);

  const g: Gain[] = [];
  const add = (stat: StatKey, xp: number, day: string | null | undefined) => day && xp > 0 && g.push({ stat, xp, day });

  for (const l of data.logRows) add("discipline", 10, l.logDate);
  for (const t of tdLogs) if (t.held) add("discipline", 5, t.day);
  for (const r of ch?.rituals ?? []) {
    add("discipline", 10, r.day);
    if (r.kind === "morning") add("spirit", 5, r.day);
  }

  for (const d of ch?.days ?? []) {
    add("focus", 30 * (d.deepBlocks ?? 0), d.day);
    add("body", 2 * d.score, d.day);
  }
  for (const t of data.todoRows) if (t.done && t.doneAt) add("focus", 5, toISODate(t.doneAt));
  for (const a of acts) if (a.status === "done" || a.status === "partly") add("focus", Math.floor(a.minutes / 10), a.day);

  for (const p of ch?.proverbs ?? []) add("spirit", 15, p.day);
  for (const x of gratitude ?? []) add("spirit", 5, x.entryDate);

  for (const j of data.journalRows) add("wisdom", 10, j.entryDate);
  for (const l of lessons) add("wisdom", 20, l.day);

  for (const w of workouts) add("body", 40, w.day);
  // Clean recovery days: 2 XP per day of each active streak (credited to today, since the streak is ongoing).
  for (const t of data.trackerRows.filter((t) => t.active)) add("body", 2 * Math.min(365, streakDayCount(t.startDate, today)), today);

  for (const c of data.contributionRows) add("stewardship", 15, c.contributedOn);
  for (const p of data.paymentRows) add("stewardship", 15, p.paidOn);
  for (const m of data.milestoneRows) if (m.done) add("stewardship", 25, m.dueDate ?? toISODate(m.createdAt));
  for (const goal of data.goalRows) if (goal.status === "completed") add("stewardship", 100, toISODate(goal.updatedAt));

  const weekStart = addDaysISO(today, -6);
  const stats = STATS.map((s) => {
    const mine = g.filter((x) => x.stat === s.key);
    const xp = mine.reduce((a, x) => a + x.xp, 0);
    const week = mine.filter((x) => x.day >= weekStart && x.day <= today).reduce((a, x) => a + x.xp, 0);
    const level = levelOf(xp);
    const into = xp - xpFor(level);
    const span = xpFor(level + 1) - xpFor(level);
    return { ...s, xp, week, level, pct: Math.round((into / span) * 100), toNext: span - into };
  });
  const total = stats.reduce((a, s) => a + s.xp, 0);
  const totalWeek = stats.reduce((a, s) => a + s.week, 0);
  // Overall level grows slower (it's the sum of six stats).
  const level = levelOf(total / 3);
  const into = total / 3 - xpFor(level);
  const span = xpFor(level + 1) - xpFor(level);

  // Last 8 weeks of XP, oldest first, for a small bar chart.
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = addDaysISO(today, -7 * (7 - i));
    const start = addDaysISO(end, -6);
    return { end, xp: g.filter((x) => x.day >= start && x.day <= end).reduce((a, x) => a + x.xp, 0) };
  });

  const strongest = [...stats].sort((a, b) => b.xp - a.xp)[0];
  const weakest = [...stats].sort((a, b) => a.week - b.week || a.xp - b.xp)[0];

  return {
    total,
    totalWeek,
    level,
    rank: rankOf(level),
    pct: Math.round((into / span) * 100),
    toNext: Math.ceil((span - into) * 3),
    stats,
    weeks,
    strongest,
    weakest,
  };
}
