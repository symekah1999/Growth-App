import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { coachReviews, type CoachReview } from "@/db/schema-coach";
import { challengeDays } from "@/db/schema-challenge";
import { todontLogs, todonts } from "@/db/schema-life";
import { loadProgressData, weeklyReview } from "@/lib/progress";
import { activityFor } from "@/lib/agent";
import { generateJSON } from "@/lib/ai/gemini";
import { nairobiToday, weekStartOf } from "@/lib/challenge";
import { addDaysISO, attempt } from "@/lib/utils";

/**
 * The weekly AI coach: gathers the last seven days into a short fact sheet, asks Gemini for an
 * honest review (what worked, what slipped, three focus points) and keeps it for that week.
 * Runs on Sunday evening from the reminders cron, or any time from the "Write it now" button.
 */

export type CoachRow = typeof coachReviews.$inferSelect;

/** Latest review, or null when there is none — or "missing" when coach.sql hasn't been run. */
export async function latestCoach(userId: string): Promise<CoachRow | null | "missing"> {
  const rows = await attempt(db.select().from(coachReviews).where(eq(coachReviews.userId, userId)).orderBy(desc(coachReviews.weekStart)).limit(1), null);
  if (rows === null) return "missing";
  return rows[0] ?? null;
}

export async function coachFacts(userId: string, today = nairobiToday()) {
  const start = addDaysISO(today, -6);
  const data = await loadProgressData(userId);
  const r = weeklyReview(data, today);
  const [days, tdLogs, tdActive, activity, training] = await Promise.all([
    attempt(db.select().from(challengeDays).where(and(eq(challengeDays.userId, userId), gte(challengeDays.day, start), lte(challengeDays.day, today))), []),
    attempt(db.select().from(todontLogs).where(and(eq(todontLogs.userId, userId), gte(todontLogs.day, start), lte(todontLogs.day, today))), []),
    attempt(db.select({ id: todonts.id, title: todonts.text }).from(todonts).where(and(eq(todonts.userId, userId), eq(todonts.active, true))), []),
    activityFor(userId, start, today),
    import("@/lib/fitness").then((m) => m.trainingSummary(today)).catch(() => null),
  ]);
  const scored = days.filter((d) => d.score > 0);
  const tdTitle = new Map(tdActive.map((t) => [t.id, t.title]));
  const slips = tdLogs.filter((l) => !l.held).map((l) => tdTitle.get(l.todontId)).filter(Boolean);
  const act = activity ?? [];
  const sum = (s: string) => act.filter((a) => a.status === s).length;

  return {
    week: `${start} to ${today}`,
    habits: r.habitWeek.map((h) => `${h.name}: ${h.done}/${h.target}`),
    journalDays: r.journalDays,
    todosDone: r.todosDone,
    todosOverdue: r.todosOverdue,
    goalsCompleted: r.goalsCompleted.map((g) => g.title),
    goalsDueSoon: r.goalsDueSoon.map((g) => `${g.title} (due ${g.targetDate})`),
    goalsOverdue: r.goalsOverdue.map((g) => g.title),
    milestonesDueSoon: r.milestonesDueSoon.slice(0, 5).map((m) => `${m.title} — ${m.goal} (due ${m.dueDate})`),
    recovery: r.recoveryDays.map((t) => `${t.name}: day ${t.days}`),
    dailyChallenge: days.length
      ? {
          daysScored: scored.length,
          averageScore: scored.length ? Math.round((scored.reduce((a, d) => a + d.score, 0) / scored.length) * 10) / 10 : 0,
          deepBlocks: days.reduce((a, d) => a + (d.deepBlocks ?? 0), 0),
          averageSleep: (() => {
            const s = days.filter((d) => d.sleepHours).map((d) => Number(d.sleepHours));
            return s.length ? Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10 : null;
          })(),
        }
      : null,
    todonts: tdActive.length ? { held: tdLogs.filter((l) => l.held).length, slipped: slips.length, slippedOn: [...new Set(slips)] } : null,
    calendar: act.length
      ? { blocksDone: sum("done"), partly: sum("partly"), skipped: sum("skipped"), minutesLogged: act.reduce((a, x) => a + x.minutes, 0), skippedTitles: act.filter((a) => a.status === "skipped").map((a) => a.title).slice(0, 6) }
      : null,
    training: training ? { sessionsThisWeek: training.week.sessions, target: training.week.target, streakWeeks: training.streakWeeks, recentPrs: training.recentPrs.slice(0, 3) } : null,
  };
}

const SYSTEM = `You are the weekly coach inside Growth OS, the private personal growth app of Shadrack, a 27-year-old in Nairobi (data scientist, property manager, man of faith).
Write like a wise, direct mentor who respects him: specific, warm, never generic or flattering. Ground every point in the numbers you are given; do not invent data.
If "lastWeekFocus" is given, judge each of those focus points honestly against this week's data and return them as "followUp".
Reply with JSON only: {"followUp": [{"focus": string, "verdict": "done" | "partly" | "missed", "note": string (one short sentence of evidence)}] (only when lastWeekFocus was given), "headline": string (one sentence verdict on the week), "worked": string[] (2-3 specific wins), "slipped": string[] (1-3 honest misses with the likely cause), "focus": string[] (exactly 3 concrete actions for next week, each starting with a verb), "verse": string (one short KJV verse with reference that fits the week)}.
Keep each item under 30 words.`;

export async function writeCoach(userId: string, today = nairobiToday()) {
  const weekStart = weekStartOf(today);
  // Memory: last week's review, so the coach follows up on what it asked for.
  const prev = await attempt(
    db.select().from(coachReviews).where(and(eq(coachReviews.userId, userId), lte(coachReviews.weekStart, addDaysISO(weekStart, -1)))).orderBy(desc(coachReviews.weekStart)).limit(1),
    [] as CoachRow[],
  );
  const facts = { ...(await coachFacts(userId, today)), ...(prev[0] ? { lastWeekFocus: prev[0].content.focus } : {}) };
  const out = await generateJSON<CoachReview>(SYSTEM, `Here is my week as data:\n${JSON.stringify(facts, null, 1)}`);
  const content: CoachReview = {
    headline: String(out.headline ?? "").slice(0, 300),
    worked: (out.worked ?? []).map(String).slice(0, 4),
    slipped: (out.slipped ?? []).map(String).slice(0, 4),
    focus: (out.focus ?? []).map(String).slice(0, 3),
    verse: out.verse ? String(out.verse).slice(0, 300) : undefined,
    followUp: prev[0] && Array.isArray(out.followUp)
      ? out.followUp.slice(0, 3).map((f) => ({ focus: String(f.focus ?? "").slice(0, 200), verdict: (["done", "partly", "missed"] as const).find((v) => v === f.verdict) ?? "partly", note: String(f.note ?? "").slice(0, 200) }))
      : undefined,
  };
  if (!content.headline || !content.focus.length) throw new Error("The coach gave an empty answer. Try again in a minute.");
  await db
    .insert(coachReviews)
    .values({ userId, weekStart, content, facts })
    .onConflictDoUpdate({ target: [coachReviews.userId, coachReviews.weekStart], set: { content, facts, createdAt: new Date() } });
  return content;
}
