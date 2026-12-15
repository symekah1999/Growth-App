import { db } from "@/db";
import { goalMilestones, goals, habitLogs, habits, recoveryCheckins, recoveryTrackers, todos } from "@/db/schema";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { pushSubscriptions, reminderSettings } from "@/db/schema-push";
import { challengeDays, challengeRituals } from "@/db/schema-challenge";
import { todontLogs, todonts, yearPlans } from "@/db/schema-life";
import { affirmationForDay } from "@/db/seed-data/life";
import { pushConfigured, sendToUser } from "@/lib/push";
import { and, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { agentState, trainingInput } from "@/lib/agent";
import { hhmm } from "@/lib/google";
import { NextResponse } from "next/server";
import { attempt } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the Sunday weekly-coach write calls Gemini

// Nairobi is UTC+3 with no daylight saving.
const nairobiDay = (offsetDays = 0) => new Date(Date.now() + 3 * 3600 * 1000 + offsetDays * 86400000).toISOString().slice(0, 10);
const utcDay = () => new Date().toISOString().slice(0, 10);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const clip = (s: string, n = 90) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

type Slot = "morning" | "deep" | "evening";

/** Called by Vercel Cron (see vercel.json) with `Authorization: Bearer $CRON_SECRET`. ?slot=morning|deep|evening */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ error: "Push keys are not set" }, { status: 503 });

  const raw = new URL(req.url).searchParams.get("slot");
  const slot: Slot = raw === "evening" ? "evening" : raw === "deep" ? "deep" : "morning";
  const today = nairobiDay();
  const yesterday = nairobiDay(-1);
  const hDay = utcDay(); // habits and to-dos use the UTC date elsewhere in the app

  const subs = await db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions).catch(() => []);
  const userIds = [...new Set(subs.map((s) => s.userId))];
  const results: Record<string, unknown> = {};

  for (const userId of userIds) {
    // Settings: fall back to the original two columns if the deep_on column hasn't been added yet.
    const full = await attempt(db.select().from(reminderSettings).where(eq(reminderSettings.userId, userId)), null);
    const basic = full
      ? null
      : await attempt(db.select({ morningOn: reminderSettings.morningOn, eveningOn: reminderSettings.eveningOn }).from(reminderSettings).where(eq(reminderSettings.userId, userId)), []);
    const prefs = full ? (full[0] ?? null) : basic?.[0] ? { ...basic[0], deepOn: true } : null;
    // Sunday evening: the weekly AI coach writes its review, independent of reminder switches.
    if (slot === "evening" && new Date(today + "T00:00:00Z").getUTCDay() === 0) {
      try {
        const { writeCoach } = await import("@/lib/coach");
        const c = await writeCoach(userId, today);
        results[`${userId}:coach`] = await sendToUser(userId, { title: "Your weekly coaching is ready", body: clip(c.headline, 140), url: "/review#coach", tag: "growth-coach" });
      } catch (e) {
        results[`${userId}:coach`] = e instanceof Error ? e.message : "coach failed";
      }
    }

    const dow = new Date(today + "T00:00:00Z").getUTCDay(); // 0 = Sunday (Nairobi date)

    // Sunday morning: weekly backup to Google Drive (independent of reminder switches).
    if (slot === "morning" && dow === 0) {
      try {
        const { runBackup } = await import("@/lib/backup");
        results[`${userId}:backup`] = await runBackup(userId);
      } catch (e) {
        results[`${userId}:backup`] = e instanceof Error ? e.message : "backup failed";
      }
    }

    // Wednesday and Friday deep-work slot: a nudge for practices that are behind this week.
    if (slot === "deep" && (dow === 3 || dow === 5)) {
      try {
        const { loadTracker } = await import("@/lib/tracker");
        const t = await loadTracker(userId);
        const behind = t.attention.filter((s) => s.status === "behind");
        if (behind.length) {
          results[`${userId}:practices`] = await sendToUser(userId, {
            title: `${behind.length} practice${behind.length === 1 ? "" : "s"} behind this week`,
            body: behind.slice(0, 4).map((s) => `${s.label} ${s.thisWeek}/${s.target}`).join(" · "),
            url: "/tracker",
            tag: "growth-practices",
          });
        }
      } catch { /* tracker not available */ }
    }

    const on = slot === "morning" ? (prefs?.morningOn ?? true) : slot === "deep" ? (prefs?.deepOn ?? true) : (prefs?.eveningOn ?? true);
    if (!on) {
      results[userId] = "off";
      continue;
    }

    const rituals = await db
      .select({ day: challengeRituals.day, kind: challengeRituals.kind, answers: challengeRituals.answers })
      .from(challengeRituals)
      .where(and(eq(challengeRituals.userId, userId), inArray(challengeRituals.day, [today, yesterday])))
      .catch(() => []);
    const did = (day: string, kind: string) => rituals.some((r) => r.day === day && r.kind === kind);
    const task = (rituals.find((r) => r.day === today && r.kind === "morning")?.answers as Record<string, string> | undefined)?.task1 ?? "";

    const live = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false))).catch(() => []);
    const ids = live.map((h) => h.id);
    const habitDone = ids.length
      ? new Set((await db.select({ habitId: habitLogs.habitId }).from(habitLogs).where(and(inArray(habitLogs.habitId, ids), eq(habitLogs.logDate, hDay))).catch(() => [])).map((d) => d.habitId)).size
      : 0;
    const habitsLeft = Math.max(0, ids.length - habitDone);
    const openTodos = await db
      .select({ id: todos.id })
      .from(todos)
      .where(and(eq(todos.userId, userId), eq(todos.scope, "daily"), eq(todos.dueDate, hDay), eq(todos.done, false)))
      .catch(() => []);
    const tdActive = await db.select({ id: todonts.id }).from(todonts).where(and(eq(todonts.userId, userId), eq(todonts.active, true))).catch(() => []);
    const tdLogged = await db.select({ id: todontLogs.todontId }).from(todontLogs).where(and(eq(todontLogs.userId, userId), eq(todontLogs.day, today))).catch(() => []);

    let payload: { title: string; body: string; url: string } | null = null;

    if (slot === "morning") {
      const brief = await morningBrief(userId, today, hDay, openTodos.length, habitsLeft);
      const birthday = (await attempt(db.select({ age: yearPlans.age }).from(yearPlans).where(and(eq(yearPlans.userId, userId), eq(yearPlans.startDate, today))), []))[0] ?? null;
      const word = affirmationForDay(today).text;
      if (did(today, "morning")) {
        payload = { title: "Your one thing", body: `${task ? `First, before anything else: ${clip(task)}` : "Pick your decisive task and start it before anything else."}${brief ? `\n${brief}` : ""}`, url: "/today" };
      } else {
        const bits = [];
        if (tdActive.length) bits.push(plural(tdActive.length, "to-don't"));
        if (ids.length) bits.push(plural(ids.length, "habit"));
        payload = {
          title: birthday ? `Happy birthday! Year ${birthday.age} starts today` : "Good morning. Ritual first",
          body: `${clip(word, 110)}${brief ? `\n${brief}` : bits.length ? ` · Today: ${bits.join(", ")}.` : ""}`,
          url: "/challenge/ritual?mode=morning",
        };
      }
    } else if (slot === "deep") {
      payload = {
        title: "Deep-work block",
        body: task ? `Phone in another room. 90 minutes on: ${clip(task)}` : "Phone in another room. 90 minutes on the task that moves your target most.",
        url: "/today",
      };
    } else {
      if (did(today, "evening")) {
        results[userId] = "evening ritual already done";
        continue;
      }
      const yRows = await attempt(db.select({ score: challengeDays.score }).from(challengeDays).where(and(eq(challengeDays.userId, userId), eq(challengeDays.day, yesterday))), null);
      const challengeOn = yRows !== null; // null = tables not set up
      const yRow = yRows?.[0] ?? null;
      const missedYesterday = challengeOn && !did(yesterday, "evening") && !(yRow && yRow.score > 0);
      const gratitude = await db
        .select({ id: gratitudeEntries.id })
        .from(gratitudeEntries)
        .where(and(eq(gratitudeEntries.userId, userId), eq(gratitudeEntries.entryDate, hDay)))
        .limit(1)
        .catch(() => []);
      const bits = [];
      if (habitsLeft) bits.push(`${plural(habitsLeft, "habit")} left`);
      const tdOpen = Math.max(0, tdActive.length - new Set(tdLogged.map((l) => l.id)).size);
      if (tdOpen) bits.push(`${plural(tdOpen, "to-don't")} to log`);
      if (openTodos.length) bits.push(`${plural(openTodos.length, "to-do")} open`);
      if (!gratitude.length && !did(today, "evening")) bits.push("three gratitudes");
      // Recovery: only when a tracker hasn't been checked in today.
      const recDue = await recoveryDue(userId, hDay);
      if (recDue) bits.push(recDue === 1 ? "recovery check-in" : `${recDue} recovery check-ins`);
      payload = missedYesterday
        ? { title: "Never miss twice", body: `Yesterday slipped by. Close today, even with the minimum.${bits.length ? ` ${bits.join(", ")}.` : ""}`, url: "/challenge/ritual?mode=evening" }
        : { title: "Close the day well", body: bits.length ? `Evening ritual, 5 minutes: ${bits.join(", ")}.` : "Evening ritual, 5 minutes: score the day and set up tomorrow.", url: "/challenge/ritual?mode=evening" };
    }

    results[userId] = await sendToUser(userId, { ...payload, tag: `growth-${slot}` });
  }

  return NextResponse.json({ slot, today, results });
}

/**
 * One-line morning briefing: first calendar event, to-dos (and how many are stuck), habits and
 * whether today is a training day. Every part is optional, so a missing table or an unlinked
 * Google account just leaves that part out.
 */
async function morningBrief(userId: string, today: string, hDay: string, todosDue: number, habitsLeft: number) {
  const parts: string[] = [];
  const st = await agentState(userId, today).catch(() => null);
  if (st?.status === "ok") {
    const next = st.events.filter((e) => !e.allDay && e.end > Date.now()).sort((a, b) => a.start - b.start)[0];
    const count = st.events.filter((e) => !e.allDay).length;
    if (next) parts.push(`First up ${hhmm(next.start)} ${clip(next.title, 40)}${count > 1 ? ` (+${count - 1} more)` : ""}`);
    else parts.push("Calendar is clear");
  }
  const overdue = await db
    .select({ id: todos.id })
    .from(todos)
    .where(and(eq(todos.userId, userId), eq(todos.scope, "daily"), eq(todos.done, false), lt(todos.dueDate, hDay)))
    .catch(() => []);
  if (todosDue || overdue.length) parts.push(`${plural(todosDue + overdue.length, "to-do")}${overdue.length ? ` (${overdue.length} carried over)` : ""}`);
  if (habitsLeft) parts.push(plural(habitsLeft, "habit"));
  const soon = await db
    .select({ title: goalMilestones.title, due: goalMilestones.dueDate })
    .from(goalMilestones)
    .innerJoin(goals, eq(goals.id, goalMilestones.goalId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active"), eq(goalMilestones.done, false), gte(goalMilestones.dueDate, today), lte(goalMilestones.dueDate, addDays(today, 2))))
    .catch(() => []);
  if (soon.length) parts.push(soon.length === 1 ? `milestone “${clip(soon[0].title, 40)}” due ${soon[0].due === today ? "today" : `in ${daysBetweenISO(today, soon[0].due!)}d`}` : `${soon.length} milestones due within 2 days`);
  const tr = await trainingInput(today);
  if (tr && !tr.trainedToday && tr.sessions < tr.target) parts.push(`training ${tr.sessions + 1} of ${tr.target}`);
  return parts.length ? `${parts.join(" · ")}.` : "";
}

const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const daysBetweenISO = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

/** Active recovery trackers without a check-in for the day. */
async function recoveryDue(userId: string, day: string) {
  const ts = await db.select({ id: recoveryTrackers.id }).from(recoveryTrackers).where(and(eq(recoveryTrackers.userId, userId), eq(recoveryTrackers.active, true))).catch(() => []);
  if (!ts.length) return 0;
  const done = await db.select({ id: recoveryCheckins.trackerId }).from(recoveryCheckins).where(and(inArray(recoveryCheckins.trackerId, ts.map((t) => t.id)), eq(recoveryCheckins.checkinDate, day))).catch(() => []);
  return ts.length - new Set(done.map((d) => d.id)).size;
}
