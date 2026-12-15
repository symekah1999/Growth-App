import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries, recoveryCheckins, recoveryTrackers } from "@/db/schema";
import { challengeDays, challengeRituals } from "@/db/schema-challenge";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { activityLogs } from "@/db/schema-agent";
import { MOOD_SCORE } from "@/lib/mood";
import { nairobiToday } from "@/lib/challenge";
import { activity, PRACTICES } from "@/lib/tracker";
import { addDaysISO, attempt } from "@/lib/utils";
import { inArray } from "drizzle-orm";

/**
 * Patterns: plain comparisons across your own data over the last 90 days ("on days when X, Y was
 * different"). Each one only shows when both sides have enough days to mean something, and it is
 * a correlation in your history — a clue to test, not a proven cause.
 */

export type Pattern = { key: string; area: string; title: string; detail: string; a: { label: string; value: string; n: number }; b: { label: string; value: string; n: number }; strength: number; tip: string };

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const r1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const MIN = 4;

export async function findPatterns(userId: string): Promise<{ patterns: Pattern[]; days: number }> {
  const today = nairobiToday();
  const since = addDaysISO(today, -90);
  const [rituals, cdays, journal, grat, acts, trackers, practice] = await Promise.all([
    attempt(db.select({ day: challengeRituals.day, kind: challengeRituals.kind }).from(challengeRituals).where(and(eq(challengeRituals.userId, userId), gte(challengeRituals.day, since))), []),
    attempt(db.select({ day: challengeDays.day, score: challengeDays.score, sleep: challengeDays.sleepHours, deep: challengeDays.deepBlocks, social: challengeDays.socialMinutes }).from(challengeDays).where(and(eq(challengeDays.userId, userId), gte(challengeDays.day, since))), []),
    attempt(db.select({ day: journalEntries.entryDate, mood: journalEntries.mood }).from(journalEntries).where(and(eq(journalEntries.userId, userId), gte(journalEntries.entryDate, since))), []),
    attempt(db.select({ day: gratitudeEntries.entryDate }).from(gratitudeEntries).where(and(eq(gratitudeEntries.userId, userId), gte(gratitudeEntries.entryDate, since))), []),
    attempt(db.select({ title: activityLogs.title, start: activityLogs.startAt, status: activityLogs.status }).from(activityLogs).where(and(eq(activityLogs.userId, userId), gte(activityLogs.day, since))), []),
    attempt(db.select({ id: recoveryTrackers.id, name: recoveryTrackers.name }).from(recoveryTrackers).where(and(eq(recoveryTrackers.userId, userId), eq(recoveryTrackers.active, true))), []),
    activity(userId, since).catch(() => ({}) as Record<string, Set<string>>),
  ]);
  const checkins = trackers.length
    ? await attempt(db.select({ day: recoveryCheckins.checkinDate, level: recoveryCheckins.cravingLevel }).from(recoveryCheckins).where(and(inArray(recoveryCheckins.trackerId, trackers.map((t) => t.id)), gte(recoveryCheckins.checkinDate, since))), [])
    : [];

  const out: Pattern[] = [];
  const evening = new Set(rituals.filter((r) => r.kind === "evening").map((r) => r.day));
  const morning = new Set(rituals.filter((r) => r.kind === "morning").map((r) => r.day));
  const gratDays = new Set(grat.map((g) => g.day));

  // 1. Cravings the day after an evening ritual vs. after skipping it.
  const crav = checkins.filter((c) => c.level !== null && !!c.day);
  if (crav.length) {
    const after = crav.filter((c) => evening.has(addDaysISO(c.day, -1))).map((c) => c.level!);
    const skipped = crav.filter((c) => !evening.has(addDaysISO(c.day, -1))).map((c) => c.level!);
    if (after.length >= MIN && skipped.length >= MIN && Math.abs(avg(after) - avg(skipped)) >= 0.5) {
      const better = avg(after) < avg(skipped);
      out.push({
        key: "craving-evening", area: "Recovery",
        title: better ? "Cravings run lower after an evening ritual" : "Cravings run higher after an evening ritual",
        detail: `Average craving the next day: ${r1(avg(after))}/5 after closing the day with the ritual, ${r1(avg(skipped))}/5 after skipping it.`,
        a: { label: "After the ritual", value: `${r1(avg(after))}/5`, n: after.length }, b: { label: "After skipping", value: `${r1(avg(skipped))}/5`, n: skipped.length },
        strength: Math.abs(avg(after) - avg(skipped)) / 4,
        tip: better ? "Protect the evening ritual, especially on hard days." : "Look at what the evening ritual brings up — the reflection may need a gentler ending.",
      });
    }
  }

  // 2. Deep-work blocks booked before 10:00 vs later: how often they actually happen.
  const deep = acts.filter((a) => /^deep work/i.test(a.title) && a.start);
  const hour = (d: Date) => (new Date(d).getUTCHours() + 3) % 24;
  const early = deep.filter((a) => hour(a.start!) < 10).map((a) => (a.status === "done" ? 1 : a.status === "partly" ? 0.5 : 0));
  const late = deep.filter((a) => hour(a.start!) >= 10).map((a) => (a.status === "done" ? 1 : a.status === "partly" ? 0.5 : 0));
  if (early.length >= 3 && late.length >= 3 && Math.abs(avg(early) - avg(late)) >= 0.2) {
    const e = avg(early) > avg(late);
    out.push({
      key: "deep-early", area: "Work",
      title: e ? "Deep work happens more when it's booked before 10:00" : "Your later deep-work blocks happen more often",
      detail: `Blocks before 10:00 were done ${pct(avg(early))} of the time; blocks at 10:00 or later, ${pct(avg(late))}.`,
      a: { label: "Before 10:00", value: pct(avg(early)), n: early.length }, b: { label: "10:00 or later", value: pct(avg(late)), n: late.length },
      strength: Math.abs(avg(early) - avg(late)),
      tip: e ? "Set the Day agent's day start earlier so the deep block lands in the morning." : "Let the Day agent place deep work later in the day.",
    });
  }

  // 3. Sleep and the day's challenge score.
  const slept = cdays.filter((d) => d.sleep !== null && d.score > 0);
  const good = slept.filter((d) => Number(d.sleep) >= 7).map((d) => d.score);
  const short = slept.filter((d) => Number(d.sleep) < 7).map((d) => d.score);
  if (good.length >= MIN && short.length >= MIN && Math.abs(avg(good) - avg(short)) >= 0.7) {
    out.push({
      key: "sleep-score", area: "Body",
      title: avg(good) > avg(short) ? "Seven hours of sleep lifts the whole day" : "Short nights haven't hurt your score (yet)",
      detail: `Daily score after 7+ hours: ${r1(avg(good))}/7. After less than 7: ${r1(avg(short))}/7.`,
      a: { label: "7+ hours", value: `${r1(avg(good))}/7`, n: good.length }, b: { label: "Under 7", value: `${r1(avg(short))}/7`, n: short.length },
      strength: Math.abs(avg(good) - avg(short)) / 7,
      tip: "Treat bedtime as the first step of tomorrow's ritual.",
    });
  }

  // 4. Morning ritual and deep work the same day.
  const scored = cdays.filter((d) => d.deep !== null || morning.has(d.day));
  const withAm = scored.filter((d) => morning.has(d.day)).map((d) => ((d.deep ?? 0) > 0 ? 1 : 0));
  const noAm = scored.filter((d) => !morning.has(d.day)).map((d) => ((d.deep ?? 0) > 0 ? 1 : 0));
  if (withAm.length >= MIN && noAm.length >= MIN && Math.abs(avg(withAm) - avg(noAm)) >= 0.2) {
    out.push({
      key: "am-deep", area: "Discipline",
      title: avg(withAm) > avg(noAm) ? "Days that start with the ritual get deep work done" : "Deep work isn't tied to the morning ritual",
      detail: `Deep work happened on ${pct(avg(withAm))} of ritual mornings and ${pct(avg(noAm))} of the rest.`,
      a: { label: "With morning ritual", value: pct(avg(withAm)), n: withAm.length }, b: { label: "Without", value: pct(avg(noAm)), n: noAm.length },
      strength: Math.abs(avg(withAm) - avg(noAm)),
      tip: "Use Start my morning on Today — the ritual leads straight into the deep-work timer.",
    });
  }

  // 5. Mood on gratitude days.
  const moods = journal.filter((j) => j.mood && MOOD_SCORE[j.mood] !== undefined);
  const mg = moods.filter((j) => gratDays.has(j.day)).map((j) => MOOD_SCORE[j.mood!]);
  const mn = moods.filter((j) => !gratDays.has(j.day)).map((j) => MOOD_SCORE[j.mood!]);
  if (mg.length >= MIN && mn.length >= MIN && Math.abs(avg(mg) - avg(mn)) >= 0.5) {
    out.push({
      key: "gratitude-mood", area: "Spirit",
      title: avg(mg) > avg(mn) ? "Your mood is better on days you write gratitude" : "Gratitude days haven't lifted your mood",
      detail: `Average journal mood: ${r1(avg(mg))} on gratitude days, ${r1(avg(mn))} on others.`,
      a: { label: "Gratitude days", value: r1(avg(mg)), n: mg.length }, b: { label: "Other days", value: r1(avg(mn)), n: mn.length },
      strength: Math.abs(avg(mg) - avg(mn)) / 4,
      tip: "Three gratitudes is the shortest step in Close my day.",
    });
  }

  // 6. Weekday vs weekend for daily practices.
  const days = Array.from({ length: 84 }, (_, i) => addDaysISO(today, -i - 1));
  const isWeekend = (d: string) => [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay());
  const gaps = PRACTICES.filter((p) => !p.weekly && p.target >= 5)
    .map((p) => {
      const set = practice[p.key] ?? new Set<string>();
      if (set.size < 8) return null;
      const wd = days.filter((d) => !isWeekend(d));
      const we = days.filter(isWeekend);
      const a = wd.filter((d) => set.has(d)).length / wd.length;
      const b = we.filter((d) => set.has(d)).length / we.length;
      return { p, a, b, n: [wd.length, we.length] };
    })
    .filter((x): x is NonNullable<typeof x> => !!x && Math.abs(x.a - x.b) >= 0.25)
    .sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b))
    .slice(0, 2);
  for (const g of gaps) {
    const weekendWorse = g.b < g.a;
    out.push({
      key: `weekend-${g.p.key}`, area: "Rhythm",
      title: weekendWorse ? `${g.p.label} drops at weekends` : `${g.p.label} is stronger at weekends`,
      detail: `Done on ${pct(g.a)} of weekdays and ${pct(g.b)} of weekend days over the last 12 weeks.`,
      a: { label: "Weekdays", value: pct(g.a), n: g.n[0] }, b: { label: "Weekends", value: pct(g.b), n: g.n[1] },
      strength: Math.abs(g.a - g.b),
      tip: weekendWorse ? "Give the weekend a fixed time for it — the same hour on Saturday and Sunday." : "Borrow what makes weekends work and bring it into the week.",
    });
  }

  return { patterns: out.sort((x, y) => y.strength - x.strength), days: 90 };
}
