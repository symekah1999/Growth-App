import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessEvents, habitLogs, habits, journalEntries, todos } from "@/db/schema";
import { challengeDays, challengePillars, challengeProverbs, challengeReviews, challengeRituals } from "@/db/schema-challenge";
import { ruleReflections, todontLogs } from "@/db/schema-life";
import { shadayuDays, shadayuWeeks } from "@/db/schema-shadayu";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { lifeLessons } from "@/db/schema-lessons";
import { activityLogs } from "@/db/schema-agent";
import { trackerSettings, type TrackerPrefs } from "@/db/schema-tracker";
import { nairobiToday, weekStartOf } from "@/lib/challenge";
import { addDaysISO, attempt, daysBetween } from "@/lib/utils";

/**
 * Practice tracker: the practices that make up the OS — Rules to live by, SHADAYU, rituals,
 * Proverbs, habits, deep work, training and more — measured the same way: days done this week
 * against a weekly target, a 12-week grid, the current streak and a status.
 * Every number comes from entries you already make in those sections; nothing is typed twice.
 */

export type Group = "discipline" | "spirit" | "mind" | "work" | "body" | "review";
export const GROUPS: { key: Group; label: string; color: string }[] = [
  { key: "discipline", label: "Discipline", color: "#f59e0b" },
  { key: "spirit", label: "Spirit", color: "#a78bfa" },
  { key: "mind", label: "Mind", color: "#38bdf8" },
  { key: "work", label: "Work", color: "#818cf8" },
  { key: "body", label: "Body", color: "#fb7185" },
  { key: "review", label: "Review", color: "#34d399" },
];

export type PracticeDef = {
  key: string;
  label: string;
  group: Group;
  href: string;
  /** What counts as "done" for a day (shown under the name). */
  rule: string;
  /** Default days per week (1–7). Weekly practices use "weekly": target is weeks, counted once per week. */
  target: number;
  weekly?: boolean;
};

export const PRACTICES: PracticeDef[] = [
  { key: "ritual-am", label: "Morning ritual", group: "discipline", href: "/challenge/ritual?mode=morning", rule: "Morning ritual completed", target: 7 },
  { key: "ritual-pm", label: "Evening ritual", group: "discipline", href: "/challenge/ritual?mode=evening", rule: "Evening ritual completed", target: 7 },
  { key: "habits", label: "Habits", group: "discipline", href: "/habits", rule: "Every daily habit ticked", target: 7 },
  { key: "todonts", label: "To-don'ts held", group: "discipline", href: "/todont", rule: "Logged, with no slips", target: 7 },
  { key: "score", label: "Daily challenge score", group: "discipline", href: "/challenge", rule: "Scored 5 or more of 7", target: 6 },
  { key: "rules", label: "Rules to live by", group: "spirit", href: "/year?tab=rules", rule: "Rule of the day reflected on", target: 7 },
  { key: "shadayu", label: "SHADAYU Tribunal", group: "spirit", href: "/shadayu?tab=rite", rule: "Nightly Tribunal held", target: 7 },
  { key: "proverbs", label: "Proverbs", group: "spirit", href: "/challenge?tab=proverbs", rule: "Chapter of the day read", target: 7 },
  { key: "gratitude", label: "Gratitude", group: "spirit", href: "/gratitude", rule: "At least one thanks written", target: 7 },
  { key: "pillars", label: "Ten pillars", group: "mind", href: "/challenge?tab=pillars", rule: "At least three pillars lived", target: 5 },
  { key: "journal", label: "Journal", group: "mind", href: "/journal", rule: "An entry written", target: 5 },
  { key: "lessons", label: "Lessons of life", group: "mind", href: "/lessons", rule: "A lesson recorded", target: 1 },
  { key: "deep", label: "Deep work", group: "work", href: "/focus", rule: "At least one deep-work block", target: 5 },
  { key: "calendar", label: "Calendar follow-through", group: "work", href: "/agent?v=track", rule: "A planned block marked done", target: 5 },
  { key: "todos", label: "To-dos finished", group: "work", href: "/todos", rule: "At least one to-do ticked", target: 5 },
  { key: "training", label: "Training", group: "body", href: "/agent", rule: "A workout logged in Fitness OS", target: 4 },
  { key: "review", label: "Weekly review", group: "review", href: "/review", rule: "Review written for the week", target: 1, weekly: true },
  { key: "court", label: "SHADAYU Weekly Council", group: "review", href: "/shadayu?tab=council", rule: "Seven pillars scored", target: 1, weekly: true },
];

export type Status = "done" | "ontrack" | "behind" | "dormant" | "new";
export const STATUS: Record<Status, { label: string; cls: string }> = {
  done: { label: "Target met", cls: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30" },
  ontrack: { label: "On track", cls: "bg-sky-500/15 text-sky-300 ring-sky-500/30" },
  behind: { label: "Behind", cls: "bg-amber-500/15 text-amber-300 ring-amber-500/30" },
  dormant: { label: "Dormant", cls: "bg-rose-500/15 text-rose-300 ring-rose-500/30" },
  new: { label: "Not started", cls: "bg-neutral-800 text-neutral-400 ring-neutral-700" },
};

const WEEKS = 12;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const day = (d: string | Date | null | undefined) => (d ? (d instanceof Date ? new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10) : String(d).slice(0, 10)) : "");

export async function loadPrefs(userId: string): Promise<{ prefs: TrackerPrefs; ready: boolean }> {
  const rows = await attempt(db.select().from(trackerSettings).where(eq(trackerSettings.userId, userId)), null);
  return { prefs: rows?.[0]?.settings ?? {}, ready: rows !== null };
}

/** The set of dates each practice was done, over the last ~26 weeks. */
export async function activity(userId: string, since: string): Promise<Record<string, Set<string>>> {
  const q = <T>(p: PromiseLike<T[]>) => attempt(p, [] as T[]);
  const [rituals, cdays, pillars, proverbs, rules, shDays, shWeeks, gratitude, journal, lessons, acts, done, habitRows, tdLogs, workouts] = await Promise.all([
    q(db.select({ day: challengeRituals.day, kind: challengeRituals.kind }).from(challengeRituals).where(and(eq(challengeRituals.userId, userId), gte(challengeRituals.day, since)))),
    q(db.select({ day: challengeDays.day, score: challengeDays.score, deep: challengeDays.deepBlocks }).from(challengeDays).where(and(eq(challengeDays.userId, userId), gte(challengeDays.day, since)))),
    q(db.select({ day: challengePillars.day }).from(challengePillars).where(and(eq(challengePillars.userId, userId), gte(challengePillars.day, since)))),
    q(db.select({ day: challengeProverbs.day }).from(challengeProverbs).where(and(eq(challengeProverbs.userId, userId), gte(challengeProverbs.day, since)))),
    q(db.select({ day: ruleReflections.day }).from(ruleReflections).where(and(eq(ruleReflections.userId, userId), gte(ruleReflections.day, since)))),
    q(db.select({ day: shadayuDays.day }).from(shadayuDays).where(and(eq(shadayuDays.userId, userId), gte(shadayuDays.day, since)))),
    q(db.select({ week: shadayuWeeks.weekStart, scores: shadayuWeeks.scores }).from(shadayuWeeks).where(and(eq(shadayuWeeks.userId, userId), gte(shadayuWeeks.weekStart, since)))),
    q(db.select({ day: gratitudeEntries.entryDate }).from(gratitudeEntries).where(and(eq(gratitudeEntries.userId, userId), gte(gratitudeEntries.entryDate, since)))),
    q(db.select({ day: journalEntries.entryDate, tags: journalEntries.tags }).from(journalEntries).where(and(eq(journalEntries.userId, userId), gte(journalEntries.entryDate, since)))),
    q(db.select({ day: lifeLessons.learnedOn }).from(lifeLessons).where(and(eq(lifeLessons.userId, userId), gte(lifeLessons.learnedOn, since)))),
    q(db.select({ day: activityLogs.day, status: activityLogs.status }).from(activityLogs).where(and(eq(activityLogs.userId, userId), gte(activityLogs.day, since)))),
    q(db.select({ at: todos.doneAt }).from(todos).where(and(eq(todos.userId, userId), eq(todos.done, true), sql`${todos.doneAt} >= ${since}::date`))),
    q(db.select({ id: habits.id, frequency: habits.frequency }).from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false)))),
    q(db.select({ day: todontLogs.day, held: todontLogs.held }).from(todontLogs).where(and(eq(todontLogs.userId, userId), gte(todontLogs.day, since)))),
    q(db.select({ day: fitnessEvents.eventDate }).from(fitnessEvents).where(and(eq(fitnessEvents.eventType, "workout.completed"), gte(fitnessEvents.eventDate, since)))),
  ]);

  const set = (days: (string | null | undefined)[]) => new Set(days.map(day).filter((d) => ISO.test(d)));
  const byDay = <T>(rows: T[], dayOf: (r: T) => string) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(dayOf(r), [...(m.get(dayOf(r)) ?? []), r]);
    return m;
  };

  // Habits: a day counts when every daily habit was ticked.
  const daily = habitRows.filter((h) => h.frequency === "daily").map((h) => h.id);
  const logs = daily.length ? await q(db.select({ id: habitLogs.habitId, day: habitLogs.logDate }).from(habitLogs).where(gte(habitLogs.logDate, since))) : [];
  const dailySet = new Set(daily);
  const habitDays = new Set<string>();
  for (const [d, rows] of byDay(logs.filter((l) => dailySet.has(l.id)), (l) => l.day)) if (new Set(rows.map((r) => r.id)).size >= daily.length) habitDays.add(d);

  // To-don'ts: logged that day and nothing slipped.
  const tdDays = new Set<string>();
  for (const [d, rows] of byDay(tdLogs, (l) => l.day)) if (rows.length && rows.every((r) => r.held)) tdDays.add(d);

  const pillarDays = new Set<string>();
  for (const [d, rows] of byDay(pillars, (p) => p.day)) if (rows.length >= 3) pillarDays.add(d);

  const weekReview = new Set<string>();
  for (const j of journal) if ((j.tags ?? []).includes("weekly-review")) weekReview.add(weekStartOf(day(j.day)));
  // Your own reviews only (the AI coach's write-up doesn't count as you reviewing).
  for (const r of await q(db.select({ day: challengeReviews.weekEnding }).from(challengeReviews).where(and(eq(challengeReviews.userId, userId), gte(challengeReviews.weekEnding, since))))) weekReview.add(weekStartOf(day(r.day)));

  return {
    "ritual-am": set(rituals.filter((r) => r.kind === "morning").map((r) => r.day)),
    "ritual-pm": set(rituals.filter((r) => r.kind === "evening").map((r) => r.day)),
    habits: habitDays,
    todonts: tdDays,
    score: set(cdays.filter((d) => d.score >= 5).map((d) => d.day)),
    rules: set(rules.map((r) => r.day)),
    shadayu: set(shDays.map((r) => r.day)),
    proverbs: set(proverbs.map((r) => r.day)),
    gratitude: set(gratitude.map((r) => r.day)),
    pillars: pillarDays,
    journal: set(journal.map((r) => r.day)),
    lessons: set(lessons.map((r) => r.day)),
    deep: set(cdays.filter((d) => (d.deep ?? 0) > 0).map((d) => d.day)),
    calendar: set(acts.filter((a) => a.status === "done").map((a) => a.day)),
    todos: set(done.map((t) => day(t.at))),
    training: set(workouts.map((w) => w.day)),
    review: weekReview,
    court: set(shWeeks.filter((w) => Object.keys(w.scores ?? {}).length > 0).map((w) => day(w.week))),
  };
}

export type PracticeStat = PracticeDef & {
  target: number;
  hidden: boolean;
  thisWeek: number;
  /** Mon..Sun of this week: true done, false not, null future. */
  week: (boolean | null)[];
  /** Oldest first: WEEKS columns × 7 days (null = future / before tracking). */
  grid: { day: string; done: boolean | null }[][];
  weekly12: number[];
  streak: number;
  streakUnit: "day" | "week";
  best: number;
  adherence: number; // last 4 complete weeks, %
  last: string | null;
  status: Status;
};

export async function loadTracker(userId: string) {
  const today = nairobiToday();
  const monday = weekStartOf(today);
  const start = addDaysISO(monday, -7 * (WEEKS - 1));
  const since = addDaysISO(monday, -7 * 26);
  const [{ prefs, ready }, act] = await Promise.all([loadPrefs(userId), activity(userId, since)]);
  const elapsed = daysBetween(monday, today) + 1; // 1..7

  const stats: PracticeStat[] = PRACTICES.map((p) => {
    const done = act[p.key] ?? new Set<string>();
    const target = Math.min(7, Math.max(1, prefs.targets?.[p.key] ?? p.target));
    const hidden = (prefs.hidden ?? []).includes(p.key);
    const inWeek = (ws: string) => (p.weekly ? (done.has(ws) ? 1 : 0) : Array.from({ length: 7 }, (_, i) => addDaysISO(ws, i)).filter((d) => done.has(d)).length);

    const thisWeek = inWeek(monday);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = addDaysISO(monday, i);
      return d > today ? null : p.weekly ? (i === 0 ? done.has(monday) : null) : done.has(d);
    });
    const grid = Array.from({ length: WEEKS }, (_, w) => {
      const ws = addDaysISO(start, 7 * w);
      return Array.from({ length: 7 }, (_, i) => {
        const d = addDaysISO(ws, i);
        return { day: d, done: d > today ? null : p.weekly ? done.has(ws) : done.has(d) };
      });
    });
    const weekly12 = Array.from({ length: WEEKS }, (_, w) => inWeek(addDaysISO(start, 7 * w)));

    // Streak: days in a row for daily practices (today may still be open), weeks meeting the target otherwise.
    let streak = 0;
    let best = 0;
    const daily = !p.weekly && target === 7;
    if (daily) {
      let d = done.has(today) ? today : addDaysISO(today, -1);
      while (done.has(d)) { streak++; d = addDaysISO(d, -1); }
      let run = 0;
      for (let d2 = since; d2 <= today; d2 = addDaysISO(d2, 1)) { run = done.has(d2) ? run + 1 : 0; best = Math.max(best, run); }
    } else {
      let ws = inWeek(monday) >= target ? monday : addDaysISO(monday, -7);
      while (ws >= since && inWeek(ws) >= target) { streak++; ws = addDaysISO(ws, -7); }
      let run = 0;
      for (let w = since; w <= monday; w = addDaysISO(w, 7)) { run = inWeek(w) >= target ? run + 1 : 0; best = Math.max(best, run); }
    }
    const last4 = [1, 2, 3, 4].map((k) => Math.min(target, inWeek(addDaysISO(monday, -7 * k))));
    const adherence = Math.round((last4.reduce((a, b) => a + b, 0) / (target * 4)) * 100);
    const lastDay = [...done].filter((d) => d <= today).sort().pop() ?? null;

    let status: Status;
    if (!lastDay) status = "new";
    else if (thisWeek >= target) status = "done";
    else if (daysBetween(lastDay, today) >= 14) status = "dormant";
    else {
      // Pace: what should be done by now to still reach the target this week.
      const needed = p.weekly ? 0 : Math.max(0, target - (7 - elapsed)) ;
      status = thisWeek >= needed ? "ontrack" : "behind";
    }
    return { ...p, target, hidden, thisWeek, week, grid, weekly12, streak, streakUnit: daily ? "day" : "week", best, adherence, last: lastDay, status };
  });

  const shown = stats.filter((s) => !s.hidden);
  // Pace: this week's days against what the target asks for by today (a weekly practice is on pace until Sunday).
  const pace = (s: PracticeStat) => (s.weekly ? (s.thisWeek ? 1 : elapsed < 7 ? 1 : 0) : Math.min(1, s.thisWeek / Math.max(1, (s.target * elapsed) / 7)));
  const score = shown.length ? Math.round((shown.reduce((a, s) => a + pace(s), 0) / shown.length) * 100) : 0;
  // Past weeks are complete, so they are scored against the full target; this week uses pace.
  const trend = Array.from({ length: WEEKS }, (_, w) =>
    w === WEEKS - 1 ? score : shown.length ? Math.round((shown.reduce((a, s) => a + Math.min(1, s.weekly12[w] / s.target), 0) / shown.length) * 100) : 0,
  );
  const topStreak = [...shown].sort((a, b) => b.streak - a.streak)[0];
  return {
    today,
    monday,
    elapsed,
    ready,
    stats,
    shown,
    score,
    trend,
    onTrack: shown.filter((s) => s.status === "done" || s.status === "ontrack").length,
    attention: shown.filter((s) => s.status === "behind" || s.status === "dormant"),
    topStreak: topStreak && topStreak.streak > 0 ? topStreak : null,
  };
}
