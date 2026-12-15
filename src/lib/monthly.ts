import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  debtPayments, debts, fitnessEvents, goalMilestones, goals, habitLogs, habits, journalEntries,
  recoveryCheckins, recoveryResets, recoveryTrackers, savingsContributions, savingsPlans, todos,
} from "@/db/schema";
import { challengeDays } from "@/db/schema-challenge";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { lifeLessons } from "@/db/schema-lessons";
import { goalEvents } from "@/db/schema-goals";
import { coachReviews } from "@/db/schema-coach";
import { activity, PRACTICES, loadPrefs } from "@/lib/tracker";
import { nairobiToday } from "@/lib/challenge";
import { addDaysISO, attempt, daysBetween, streakDayCount } from "@/lib/utils";

/** One month of Growth OS on one page: practices, goals, recovery, money, body and the record. */

export function monthRange(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const start = `${m}-01`;
  const end = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  return { start, end, days: Number(end.slice(8)) };
}
export const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};

export async function monthlyReport(userId: string, month: string) {
  const today = nairobiToday();
  const { start, end, days } = monthRange(month);
  const until = end < today ? end : today; // a month in progress is measured up to today
  const elapsed = Math.max(1, daysBetween(start, until) + 1);
  const inM = (d: string | null | undefined) => !!d && d >= start && d <= until;
  const dayOf = (t: Date | null) => (t ? new Date(t.getTime() + 3 * 3600_000).toISOString().slice(0, 10) : "");

  const [act, { prefs }, goalRows, events, habitRows, journal, grat, lessons, cdays, todoDone, plans, debtRows, trackers, workouts, coach] = await Promise.all([
    activity(userId, addDaysISO(start, -1)).catch(() => ({}) as Record<string, Set<string>>),
    loadPrefs(userId),
    db.select().from(goals).where(eq(goals.userId, userId)),
    attempt(db.select().from(goalEvents).where(and(eq(goalEvents.userId, userId), gte(goalEvents.createdAt, new Date(start + "T00:00:00+03:00")), lte(goalEvents.createdAt, new Date(end + "T23:59:59+03:00")))), []),
    db.select().from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false))),
    db.select({ day: journalEntries.entryDate }).from(journalEntries).where(and(eq(journalEntries.userId, userId), gte(journalEntries.entryDate, start), lte(journalEntries.entryDate, end))),
    attempt(db.select({ day: gratitudeEntries.entryDate }).from(gratitudeEntries).where(and(eq(gratitudeEntries.userId, userId), gte(gratitudeEntries.entryDate, start), lte(gratitudeEntries.entryDate, end))), []),
    attempt(db.select({ lesson: lifeLessons.lesson, day: lifeLessons.learnedOn }).from(lifeLessons).where(and(eq(lifeLessons.userId, userId), gte(lifeLessons.learnedOn, start), lte(lifeLessons.learnedOn, end))), []),
    attempt(db.select().from(challengeDays).where(and(eq(challengeDays.userId, userId), gte(challengeDays.day, start), lte(challengeDays.day, end))), []),
    db.select({ at: todos.doneAt }).from(todos).where(and(eq(todos.userId, userId), eq(todos.done, true), sql`${todos.doneAt} >= ${start}::date`, sql`${todos.doneAt} < (${end}::date + 1)`)),
    db.select().from(savingsPlans).where(eq(savingsPlans.userId, userId)),
    db.select().from(debts).where(eq(debts.userId, userId)),
    db.select().from(recoveryTrackers).where(eq(recoveryTrackers.userId, userId)),
    attempt(db.select({ day: fitnessEvents.eventDate }).from(fitnessEvents).where(and(eq(fitnessEvents.eventType, "workout.completed"), gte(fitnessEvents.eventDate, start), lte(fitnessEvents.eventDate, end))), []),
    attempt(db.select().from(coachReviews).where(and(eq(coachReviews.userId, userId), gte(coachReviews.weekStart, addDaysISO(start, -6)), lte(coachReviews.weekStart, end))), []),
  ]);

  // Practices: days done vs the target for the days elapsed.
  const practices = PRACTICES.filter((p) => !(prefs.hidden ?? []).includes(p.key)).map((p) => {
    const set = act[p.key] ?? new Set<string>();
    const target = Math.min(7, Math.max(1, prefs.targets?.[p.key] ?? p.target));
    const done = [...set].filter((d) => inM(d)).length;
    const expected = p.weekly ? Math.max(1, Math.round(elapsed / 7)) : Math.max(1, Math.round((target * elapsed) / 7));
    return { key: p.key, label: p.label, group: p.group, done, expected, rate: Math.min(100, Math.round((done / expected) * 100)), weekly: !!p.weekly };
  });
  const practiceScore = practices.length ? Math.round(practices.reduce((a, p) => a + p.rate, 0) / practices.length) : 0;

  // Goals
  const gIds = goalRows.map((g) => g.id);
  const ms = gIds.length ? await db.select().from(goalMilestones).where(inArray(goalMilestones.goalId, gIds)) : [];
  const completed = goalRows.filter((g) => g.status === "completed" && inM(dayOf(g.updatedAt)));
  const active = goalRows.filter((g) => g.status === "active");
  const msDone = ms.filter((m) => m.done && inM(dayOf(m.updatedAt)));

  // Habits
  const hIds = habitRows.map((h) => h.id);
  const logs = hIds.length ? await db.select().from(habitLogs).where(and(inArray(habitLogs.habitId, hIds), gte(habitLogs.logDate, start), lte(habitLogs.logDate, end))) : [];
  const habitStats = habitRows.map((h) => {
    const n = logs.filter((l) => l.habitId === h.id).length;
    const expected = Math.max(1, Math.round(((h.targetPerWeek || 7) * elapsed) / 7));
    return { name: h.name, n, rate: Math.min(100, Math.round((n / expected) * 100)) };
  }).sort((a, b) => b.rate - a.rate);

  // Money
  const pIds = plans.map((p) => p.id);
  const dIds = debtRows.map((d) => d.id);
  const [contribs, pays] = await Promise.all([
    pIds.length ? db.select().from(savingsContributions).where(and(inArray(savingsContributions.planId, pIds), gte(savingsContributions.contributedOn, start), lte(savingsContributions.contributedOn, end))) : [],
    dIds.length ? db.select().from(debtPayments).where(and(inArray(debtPayments.debtId, dIds), gte(debtPayments.paidOn, start), lte(debtPayments.paidOn, end))) : [],
  ]);
  const cur = (map: Map<string, string>, id: string) => map.get(id) ?? "KES";
  const pCur = new Map(plans.map((p) => [p.id, p.currency]));
  const dCur = new Map(debtRows.map((d) => [d.id, d.currency]));
  const sum = <T,>(rows: T[], key: (r: T) => string, amt: (r: T) => number) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + amt(r));
    return [...m.entries()];
  };
  const saved = sum(contribs, (c) => cur(pCur, c.planId), (c) => Number(c.amount));
  const paid = sum(pays, (p) => cur(dCur, p.debtId), (p) => Number(p.amount));

  // Recovery: clean days inside the month per tracker, resets and average craving.
  const tIds = trackers.map((t) => t.id);
  const [resets, checks] = await Promise.all([
    tIds.length ? db.select().from(recoveryResets).where(inArray(recoveryResets.trackerId, tIds)) : [],
    tIds.length ? db.select().from(recoveryCheckins).where(and(inArray(recoveryCheckins.trackerId, tIds), gte(recoveryCheckins.checkinDate, start), lte(recoveryCheckins.checkinDate, end))) : [],
  ]);
  const recovery = trackers.filter((t) => t.active || resets.some((r) => r.trackerId === t.id && inM(r.resetDate))).map((t) => {
    const rs = resets.filter((r) => r.trackerId === t.id);
    const spans = [{ s: t.startDate, e: until }, ...rs.map((r) => ({ s: addDaysISO(r.resetDate, -r.streakDaysAtReset), e: addDaysISO(r.resetDate, -1) }))];
    let clean = 0;
    for (let d = start; d <= until; d = addDaysISO(d, 1)) if (spans.some((x) => d >= x.s && d <= x.e)) clean++;
    const lv = checks.filter((c) => c.trackerId === t.id && c.cravingLevel !== null).map((c) => c.cravingLevel!);
    return { name: t.name, clean, of: elapsed, resets: rs.filter((r) => inM(r.resetDate)).length, craving: lv.length ? Math.round((lv.reduce((a, b) => a + b, 0) / lv.length) * 10) / 10 : null, current: streakDayCount(t.startDate) };
  });

  const scored = cdays.filter((d) => d.score > 0);
  return {
    month, start, end, days, elapsed, inProgress: end >= today,
    practiceScore, practices,
    goals: { completed: completed.map((g) => g.title), active: active.map((g) => ({ title: g.title, progress: g.progress, targetDate: g.targetDate })), milestonesDone: msDone.length, rescheduled: events.filter((e) => e.kind === "reschedule").length, resets: events.filter((e) => e.kind === "reset").length },
    habits: { checkins: logs.length, list: habitStats },
    record: { journal: new Set(journal.map((j) => j.day)).size, journalEntries: journal.length, gratitude: grat.length, lessons: lessons.map((l) => l.lesson), todos: todoDone.length },
    challenge: { daysScored: scored.length, avgScore: scored.length ? Math.round((scored.reduce((a, d) => a + d.score, 0) / scored.length) * 10) / 10 : null, deepBlocks: cdays.reduce((a, d) => a + (d.deepBlocks ?? 0), 0) },
    money: { saved, paid },
    recovery,
    training: new Set(workouts.map((w) => w.day)).size,
    coach: coach.map((c) => ({ week: c.weekStart, headline: c.content.headline })).sort((a, b) => a.week.localeCompare(b.week)),
  };
}
