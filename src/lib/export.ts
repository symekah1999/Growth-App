import { db } from "@/db";
import {
  chatMessages,
  coreValues,
  debtPayments,
  debts,
  goalMilestones,
  goals,
  habitLogs,
  habits,
  journalEntries,
  mantras,
  quotes,
  recoveryCheckins,
  recoveryResets,
  recoveryTrackers,
  savingsContributions,
  savingsPlans,
  todos,
} from "@/db/schema";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { lifeLessons } from "@/db/schema-lessons";
import { eq, inArray, sql } from "drizzle-orm";

export type Row = Record<string, unknown>;
export type Section = { key: string; label: string; rows: Row[]; missing?: boolean };

async function safe(fn: () => Promise<Row[]>): Promise<{ rows: Row[]; missing: boolean }> {
  try {
    return { rows: await fn(), missing: false };
  } catch {
    return { rows: [], missing: true };
  }
}

/** Every record you own, grouped by section. Tables that don't exist yet come back empty and flagged. */
export async function collectExport(userId: string): Promise<Section[]> {
  const [
    journal, goalsR, habitsR, mantraR, valueR, todoR, quoteR, planR, debtR, trackerR, chatR, gratR, lessonR,
  ] = await Promise.all([
    safe(() => db.select().from(journalEntries).where(eq(journalEntries.userId, userId))),
    safe(() => db.select().from(goals).where(eq(goals.userId, userId))),
    safe(() => db.select().from(habits).where(eq(habits.userId, userId))),
    safe(() => db.select().from(mantras).where(eq(mantras.userId, userId))),
    safe(() => db.select().from(coreValues).where(eq(coreValues.userId, userId))),
    safe(() => db.select().from(todos).where(eq(todos.userId, userId))),
    safe(() => db.select().from(quotes).where(eq(quotes.userId, userId))),
    safe(() => db.select().from(savingsPlans).where(eq(savingsPlans.userId, userId))),
    safe(() => db.select().from(debts).where(eq(debts.userId, userId))),
    safe(() => db.select().from(recoveryTrackers).where(eq(recoveryTrackers.userId, userId))),
    safe(() => db.select().from(chatMessages).where(eq(chatMessages.userId, userId))),
    safe(() => db.select().from(gratitudeEntries).where(eq(gratitudeEntries.userId, userId))),
    safe(() => db.select().from(lifeLessons).where(eq(lifeLessons.userId, userId))),
  ]);

  const ids = (r: Row[]) => r.map((x) => x.id as string);
  const gIds = ids(goalsR.rows), hIds = ids(habitsR.rows), pIds = ids(planR.rows), dIds = ids(debtR.rows), tIds = ids(trackerR.rows);

  const [ms, logs, contribs, pays, resets, checkins] = await Promise.all([
    gIds.length ? safe(() => db.select().from(goalMilestones).where(inArray(goalMilestones.goalId, gIds))) : { rows: [] as Row[], missing: false },
    hIds.length ? safe(() => db.select().from(habitLogs).where(inArray(habitLogs.habitId, hIds))) : { rows: [] as Row[], missing: false },
    pIds.length ? safe(() => db.select().from(savingsContributions).where(inArray(savingsContributions.planId, pIds))) : { rows: [] as Row[], missing: false },
    dIds.length ? safe(() => db.select().from(debtPayments).where(inArray(debtPayments.debtId, dIds))) : { rows: [] as Row[], missing: false },
    tIds.length ? safe(() => db.select().from(recoveryResets).where(inArray(recoveryResets.trackerId, tIds))) : { rows: [] as Row[], missing: false },
    tIds.length ? safe(() => db.select().from(recoveryCheckins).where(inArray(recoveryCheckins.trackerId, tIds))) : { rows: [] as Row[], missing: false },
  ]);

  const s = (key: string, label: string, r: { rows: Row[]; missing: boolean }): Section => ({ key, label, rows: r.rows, missing: r.missing });
  return [
    s("journal", "Journal entries", journal),
    s("gratitude", "Gratitude", gratR),
    s("lessons", "Lessons of life", lessonR),
    s("goals", "Goals", goalsR),
    s("goal_milestones", "Goal milestones", ms),
    s("habits", "Habits", habitsR),
    s("habit_logs", "Habit check-ins", logs),
    s("todos", "To-dos", todoR),
    s("mantras", "Mantras", mantraR),
    s("core_values", "Core values", valueR),
    s("quotes", "Saved quotes", quoteR),
    s("savings_plans", "Savings plans", planR),
    s("savings_contributions", "Savings contributions", contribs),
    s("debts", "Debts", debtR),
    s("debt_payments", "Debt payments", pays),
    s("recovery_trackers", "Recovery trackers", trackerR),
    s("recovery_resets", "Recovery resets", resets),
    s("recovery_checkins", "Recovery check-ins", checkins),
    s("chat_messages", "Assistant chat history", chatR),
    ...(await moreSections(userId)),
  ];
}

/**
 * Everything added after the first export: the challenge, rituals, to-don'ts, My year, Rules to live
 * by, SHADAYU, the Day agent, coach, tracker, recovery plans and goal history. Read with plain SQL
 * by table name so a table that hasn't been created yet is simply reported as missing.
 */
const MORE: [string, string, string?][] = [
  ["challenge_plan", "Challenge plan"], ["challenge_days", "Challenge days"], ["challenge_rule_checks", "Challenge rule checks"],
  ["challenge_reviews", "Challenge reviews"], ["challenge_setbacks", "Challenge setbacks"], ["challenge_scorecard", "Challenge scorecard"],
  ["challenge_rule_weeks", "Challenge rule weeks"], ["challenge_proverbs", "Proverbs log"], ["challenge_wild", "Apex animals log"],
  ["challenge_pillars", "Ten pillars log"], ["challenge_rituals", "Morning & evening rituals"],
  ["todonts", "To-don'ts"], ["todont_logs", "To-don't logs"], ["my_affirmations", "My affirmations"],
  ["year_plans", "My year plans"], ["year_reviews", "My year reviews"], ["rule_reflections", "Rules to live by"], ["growth_trials", "Growth challenges"],
  ["shadayu_days", "SHADAYU nightly Tribunal"], ["shadayu_weeks", "SHADAYU weekly Council"], ["shadayu_profile", "SHADAYU profile"], ["shadayu_entries", "SHADAYU decisions & entries"],
  ["todo_blocks", "Calendar blocks for to-dos"], ["activity_logs", "Day agent activity log"], ["coach_reviews", "Weekly coach reviews"],
  ["tracker_settings", "Practice tracker targets"], ["recovery_plans", "Recovery plans"], ["goal_events", "Goal timeline history"],
  ["reminder_settings", "Reminder settings"], ["fitness_events", "Fitness OS workouts", "all"],
];

async function moreSections(userId: string): Promise<Section[]> {
  return Promise.all(
    MORE.map(async ([table, label, scope]) => {
      try {
        // Table names come from the fixed list above, never from input.
        const q = scope === "all" ? sql.raw(`select * from "${table}"`) : sql`select * from ${sql.raw(`"${table}"`)} where user_id = ${userId}`;
        const res = (await db.execute(q)) as unknown as { rows?: Row[] } | Row[];
        const rows = Array.isArray(res) ? res : (res.rows ?? []);
        return { key: table, label, rows, missing: false };
      } catch {
        return { key: table, label, rows: [], missing: true };
      }
    }),
  );
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const t = v instanceof Date ? v.toISOString() : Array.isArray(v) || typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** CSV with a BOM so Excel reads UTF-8 correctly. */
export function toCsv(rows: Row[]): string {
  if (!rows.length) return "﻿";
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}
