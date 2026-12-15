import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  coreValues, debtPayments, debts, goalMilestones, goals, habits, journalEntries, mantras, quoteOfTheDay, quotes,
  recoveryCheckins, recoveryResets, recoveryTrackers, savingsContributions, savingsPlans, todos,
} from "@/db/schema";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { lifeLessons } from "@/db/schema-lessons";
import { myAffirmations, todontLogs, todonts } from "@/db/schema-life";
import { shadayuEntries } from "@/db/schema-shadayu";
import { blocksFor } from "@/lib/agent";
import { norm } from "@/lib/dedupe";
import { attempt } from "@/lib/utils";

/**
 * Tidy up: finds things stored more than once in every section of the OS and merges them.
 * One copy is kept (normally the oldest); anything hanging off the copies — habit check-ins,
 * to-don't logs, milestones, contributions, payments, check-ins — is moved onto the kept one
 * first, so merging never loses history.
 */

type Row = { id: string; key: string; label: string; at: number; prefer?: boolean };
export type Group = { keep: { id: string; label: string }; drop: string[] };
export type SectionKey =
  | "todos" | "habits" | "todonts" | "goals" | "milestones" | "journal" | "gratitude" | "lessons" | "quotes"
  | "mantras" | "values" | "affirmations" | "savings" | "contributions" | "debts" | "payments" | "trackers" | "shadayu";

export const SECTIONS: { key: SectionKey; label: string; href: string; what: string }[] = [
  { key: "todos", label: "To-dos", href: "/todos", what: "open tasks with the same words in the same list" },
  { key: "habits", label: "Habits", href: "/habits", what: "habits with the same name (check-ins are combined)" },
  { key: "todonts", label: "To-don'ts", href: "/todont", what: "active to-don'ts with the same words (logs are combined)" },
  { key: "goals", label: "Goals", href: "/goals", what: "active goals with the same title (milestones move across)" },
  { key: "milestones", label: "Goal milestones", href: "/goals", what: "the same milestone twice on one goal" },
  { key: "journal", label: "Journal", href: "/journal", what: "the same entry twice on the same day" },
  { key: "gratitude", label: "Gratitude", href: "/gratitude", what: "the same thanks twice on the same day" },
  { key: "lessons", label: "Lessons of Life", href: "/lessons", what: "the same lesson saved twice" },
  { key: "quotes", label: "Quotes", href: "/quotes", what: "the same quote saved twice" },
  { key: "mantras", label: "Mantras", href: "/mantras", what: "the same mantra twice" },
  { key: "values", label: "Core values", href: "/mantras", what: "the same value twice" },
  { key: "affirmations", label: "Affirmations", href: "/affirmations", what: "the same affirmation twice" },
  { key: "savings", label: "Savings plans", href: "/savings", what: "plans with the same name (contributions move across)" },
  { key: "contributions", label: "Savings contributions", href: "/savings", what: "the same amount saved twice within two minutes" },
  { key: "debts", label: "Debts", href: "/debts", what: "debts with the same name (payments move across)" },
  { key: "payments", label: "Debt payments", href: "/debts", what: "the same payment saved twice within two minutes (balance restored)" },
  { key: "trackers", label: "Recovery trackers", href: "/recovery", what: "trackers with the same name (resets and check-ins move across)" },
  { key: "shadayu", label: "SHADAYU entries", href: "/shadayu", what: "the same decision, emergency or amendment twice on one day" },
];

const t = (d: Date | null | undefined) => (d ? new Date(d).getTime() : 0);

/** Group rows by key; keep the preferred row, else the oldest. */
function groupRows(rows: Row[]): Group[] {
  const map = new Map<string, Row[]>();
  for (const r of rows) map.set(r.key, [...(map.get(r.key) ?? []), r]);
  const out: Group[] = [];
  for (const g of map.values()) {
    if (g.length < 2) continue;
    const sorted = [...g].sort((a, b) => Number(!!b.prefer) - Number(!!a.prefer) || a.at - b.at);
    out.push({ keep: { id: sorted[0].id, label: sorted[0].label }, drop: sorted.slice(1).map((r) => r.id) });
  }
  return out;
}

/** Money entries: the same amount on the same plan/debt and day, saved within two minutes of each other. */
function burstGroups(rows: (Row & { at: number })[]): Group[] {
  const map = new Map<string, Row[]>();
  for (const r of rows) map.set(r.key, [...(map.get(r.key) ?? []), r]);
  const out: Group[] = [];
  for (const g of map.values()) {
    const s = [...g].sort((a, b) => a.at - b.at);
    let head = s[0];
    let drop: string[] = [];
    for (let i = 1; i < s.length; i++) {
      if (s[i].at - s[i - 1].at <= 120_000) drop.push(s[i].id);
      else {
        if (drop.length) out.push({ keep: { id: head.id, label: head.label }, drop });
        head = s[i];
        drop = [];
      }
    }
    if (drop.length) out.push({ keep: { id: head.id, label: head.label }, drop });
  }
  return out;
}

async function load(key: SectionKey, userId: string): Promise<Group[]> {
  switch (key) {
    case "todos": {
      const rows = await db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.done, false)));
      const blocked = new Set((await blocksFor(userId)).map((b) => b.todoId));
      // Keep the one on the calendar, else the one due latest.
      return groupRows(rows.map((r) => ({ id: r.id, key: `${r.scope}|${norm(r.title)}`, label: r.title, at: -new Date(r.dueDate ?? "1970-01-01").getTime(), prefer: blocked.has(r.id) })));
    }
    case "habits": {
      const rows = await db.select().from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false)));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.name), label: r.name, at: t(r.createdAt) })));
    }
    case "todonts": {
      const rows = await attempt(db.select().from(todonts).where(and(eq(todonts.userId, userId), eq(todonts.active, true))), []);
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.text), label: r.text, at: t(r.createdAt) })));
    }
    case "goals": {
      const rows = await db.select().from(goals).where(and(eq(goals.userId, userId), eq(goals.status, "active")));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.title), label: r.title, at: t(r.createdAt) })));
    }
    case "milestones": {
      const gs = await db.select({ id: goals.id }).from(goals).where(eq(goals.userId, userId));
      if (!gs.length) return [];
      const rows = await db.select().from(goalMilestones).where(inArray(goalMilestones.goalId, gs.map((g) => g.id)));
      return groupRows(rows.map((r) => ({ id: r.id, key: `${r.goalId}|${norm(r.title)}`, label: r.title, at: t(r.createdAt), prefer: r.done })));
    }
    case "journal": {
      const rows = await db.select({ id: journalEntries.id, body: journalEntries.body, title: journalEntries.title, day: journalEntries.entryDate, createdAt: journalEntries.createdAt }).from(journalEntries).where(eq(journalEntries.userId, userId));
      return groupRows(rows.map((r) => ({ id: r.id, key: `${r.day}|${norm(r.body)}`, label: r.title || r.body.slice(0, 60), at: t(r.createdAt) })));
    }
    case "gratitude": {
      const rows = await attempt(db.select().from(gratitudeEntries).where(eq(gratitudeEntries.userId, userId)), []);
      return groupRows(rows.map((r) => ({ id: r.id, key: `${r.entryDate}|${norm(r.text)}`, label: r.text, at: t(r.createdAt) })));
    }
    case "lessons": {
      const rows = await attempt(db.select().from(lifeLessons).where(eq(lifeLessons.userId, userId)), []);
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.lesson), label: r.lesson, at: t(r.createdAt) })));
    }
    case "quotes": {
      const rows = await db.select().from(quotes).where(eq(quotes.userId, userId));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.text), label: r.text, at: t(r.createdAt) })));
    }
    case "mantras": {
      const rows = await db.select().from(mantras).where(eq(mantras.userId, userId));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.text), label: r.text, at: t(r.createdAt) })));
    }
    case "values": {
      const rows = await db.select().from(coreValues).where(eq(coreValues.userId, userId));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.title), label: r.title, at: t(r.createdAt) })));
    }
    case "affirmations": {
      const rows = await attempt(db.select().from(myAffirmations).where(eq(myAffirmations.userId, userId)), []);
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.text), label: r.text, at: t(r.createdAt) })));
    }
    case "savings": {
      const rows = await db.select().from(savingsPlans).where(and(eq(savingsPlans.userId, userId), eq(savingsPlans.archived, false)));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.name), label: r.name, at: t(r.createdAt) })));
    }
    case "contributions": {
      const ps = await db.select({ id: savingsPlans.id, name: savingsPlans.name }).from(savingsPlans).where(eq(savingsPlans.userId, userId));
      if (!ps.length) return [];
      const name = new Map(ps.map((p) => [p.id, p.name]));
      const rows = await db.select().from(savingsContributions).where(inArray(savingsContributions.planId, ps.map((p) => p.id)));
      return burstGroups(rows.map((r) => ({ id: r.id, key: `${r.planId}|${Number(r.amount)}|${r.contributedOn}`, label: `${name.get(r.planId)}: ${Number(r.amount).toLocaleString()} on ${r.contributedOn}`, at: t(r.createdAt) })));
    }
    case "debts": {
      const rows = await db.select().from(debts).where(and(eq(debts.userId, userId), eq(debts.archived, false)));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.name), label: r.name, at: t(r.createdAt) })));
    }
    case "payments": {
      const ds = await db.select({ id: debts.id, name: debts.name }).from(debts).where(eq(debts.userId, userId));
      if (!ds.length) return [];
      const name = new Map(ds.map((d) => [d.id, d.name]));
      const rows = await db.select().from(debtPayments).where(inArray(debtPayments.debtId, ds.map((d) => d.id)));
      return burstGroups(rows.map((r) => ({ id: r.id, key: `${r.debtId}|${Number(r.amount)}|${r.paidOn}`, label: `${name.get(r.debtId)}: ${Number(r.amount).toLocaleString()} on ${r.paidOn}`, at: t(r.createdAt) })));
    }
    case "trackers": {
      const rows = await db.select().from(recoveryTrackers).where(and(eq(recoveryTrackers.userId, userId), eq(recoveryTrackers.active, true)));
      return groupRows(rows.map((r) => ({ id: r.id, key: norm(r.name), label: r.name, at: t(r.createdAt) })));
    }
    case "shadayu": {
      const rows = await attempt(db.select().from(shadayuEntries).where(eq(shadayuEntries.userId, userId)), []);
      return groupRows(rows.map((r) => ({ id: r.id, key: `${r.kind}|${r.kind === "amendment" ? "" : r.day}|${norm(r.title)}`, label: r.title, at: t(r.createdAt) })));
    }
  }
}

/** Scan every section (or the ones named). Missing tables just count as clean. */
export async function scan(userId: string, only?: SectionKey[]) {
  const keys = only ?? SECTIONS.map((s) => s.key);
  const results = await Promise.all(keys.map(async (k) => ({ key: k, groups: await load(k, userId).catch(() => [] as Group[]) })));
  return results.map((r) => ({ ...SECTIONS.find((s) => s.key === r.key)!, groups: r.groups, extra: r.groups.reduce((n, g) => n + g.drop.length, 0) }));
}

async function mergeGroup(key: SectionKey, userId: string, g: Group) {
  const keep = g.keep.id;
  const drop = g.drop;
  if (!drop.length) return;
  switch (key) {
    case "todos":
      await db.delete(todos).where(and(eq(todos.userId, userId), inArray(todos.id, drop)));
      return;
    case "habits":
      for (const d of drop) {
        await db.execute(sql`insert into habit_logs (habit_id, log_date) select ${keep}, log_date from habit_logs where habit_id = ${d} on conflict do nothing`);
      }
      await db.delete(habits).where(and(eq(habits.userId, userId), inArray(habits.id, drop)));
      return;
    case "todonts":
      for (const d of drop) {
        await db.execute(sql`insert into todont_logs (user_id, todont_id, day, held, note, updated_at) select user_id, ${keep}, day, held, note, updated_at from todont_logs where todont_id = ${d} and user_id = ${userId} on conflict do nothing`);
      }
      await db.delete(todontLogs).where(and(eq(todontLogs.userId, userId), inArray(todontLogs.todontId, drop)));
      await db.delete(todonts).where(and(eq(todonts.userId, userId), inArray(todonts.id, drop)));
      return;
    case "goals":
      await db.update(goalMilestones).set({ goalId: keep }).where(inArray(goalMilestones.goalId, drop));
      await db.update(todos).set({ goalId: keep }).where(and(eq(todos.userId, userId), inArray(todos.goalId, drop)));
      await db.delete(goals).where(and(eq(goals.userId, userId), inArray(goals.id, drop)));
      return;
    case "milestones":
      await db.delete(goalMilestones).where(inArray(goalMilestones.id, drop));
      return;
    case "journal":
      await db.delete(journalEntries).where(and(eq(journalEntries.userId, userId), inArray(journalEntries.id, drop)));
      return;
    case "gratitude":
      await db.delete(gratitudeEntries).where(and(eq(gratitudeEntries.userId, userId), inArray(gratitudeEntries.id, drop)));
      return;
    case "lessons":
      await db.delete(lifeLessons).where(and(eq(lifeLessons.userId, userId), inArray(lifeLessons.id, drop)));
      return;
    case "quotes":
      await db.update(quoteOfTheDay).set({ quoteId: keep }).where(inArray(quoteOfTheDay.quoteId, drop));
      await db.delete(quotes).where(and(eq(quotes.userId, userId), inArray(quotes.id, drop)));
      return;
    case "mantras":
      await db.delete(mantras).where(and(eq(mantras.userId, userId), inArray(mantras.id, drop)));
      return;
    case "values":
      await db.delete(coreValues).where(and(eq(coreValues.userId, userId), inArray(coreValues.id, drop)));
      return;
    case "affirmations":
      await db.delete(myAffirmations).where(and(eq(myAffirmations.userId, userId), inArray(myAffirmations.id, drop)));
      return;
    case "savings":
      await db.update(savingsContributions).set({ planId: keep }).where(inArray(savingsContributions.planId, drop));
      await db.delete(savingsPlans).where(and(eq(savingsPlans.userId, userId), inArray(savingsPlans.id, drop)));
      return;
    case "contributions":
      await db.delete(savingsContributions).where(inArray(savingsContributions.id, drop));
      return;
    case "debts":
      await db.update(debtPayments).set({ debtId: keep }).where(inArray(debtPayments.debtId, drop));
      await db.delete(debts).where(and(eq(debts.userId, userId), inArray(debts.id, drop)));
      return;
    case "payments": {
      // Each extra copy took money off the balance a second time: give it back.
      const rows = await db.select().from(debtPayments).where(inArray(debtPayments.id, drop));
      for (const p of rows) {
        await db.update(debts).set({ balance: sql`least(${debts.principal}, ${debts.balance} + ${p.amount})`, updatedAt: new Date() }).where(and(eq(debts.id, p.debtId), eq(debts.userId, userId)));
      }
      await db.delete(debtPayments).where(inArray(debtPayments.id, drop));
      return;
    }
    case "trackers":
      await db.update(recoveryResets).set({ trackerId: keep }).where(inArray(recoveryResets.trackerId, drop));
      for (const d of drop) {
        await db.execute(sql`insert into recovery_checkins (tracker_id, checkin_date, craving_level, note) select ${keep}, checkin_date, craving_level, note from recovery_checkins where tracker_id = ${d} on conflict do nothing`);
      }
      await db.delete(recoveryCheckins).where(inArray(recoveryCheckins.trackerId, drop));
      await db.delete(recoveryTrackers).where(and(eq(recoveryTrackers.userId, userId), inArray(recoveryTrackers.id, drop)));
      return;
    case "shadayu":
      await db.delete(shadayuEntries).where(and(eq(shadayuEntries.userId, userId), inArray(shadayuEntries.id, drop)));
      return;
  }
}

/** Merge every duplicate in the named sections (all, if none named). Returns how many copies were removed. */
export async function mergeAll(userId: string, only?: SectionKey[]) {
  // Parents before children: goals before milestones, debts before payments, plans before contributions.
  const order = SECTIONS.map((s) => s.key).filter((k) => !only || only.includes(k));
  let removed = 0;
  for (const k of order) {
    const groups = await load(k, userId).catch(() => [] as Group[]);
    for (const g of groups) {
      try {
        await mergeGroup(k, userId, g);
        removed += g.drop.length;
      } catch (e) {
        console.error("tidy", k, e);
      }
    }
  }
  return removed;
}

