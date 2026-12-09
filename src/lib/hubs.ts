import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { debts, goals, habitLogs, habits, journalEntries, mantras, quotes, recoveryTrackers, savingsContributions, savingsPlans } from "@/db/schema";
import { gratitudeEntries } from "@/db/schema-gratitude";
import { lifeLessons } from "@/db/schema-lessons";
import { todontLogs, todonts } from "@/db/schema-life";
import { shadayuDays } from "@/db/schema-shadayu";
import { DAILY_CHECKS } from "@/db/seed-data/challenge";
import { affirmationForDay } from "@/db/seed-data/life";
import { dailyProverb } from "@/db/seed-data/proverbs-daily";
import { DEFAULT_END, DEFAULT_START, daysBetween, loadChallenge, phaseInfo } from "@/lib/challenge";
import { currentPlan, loadYear, yearInfo } from "@/lib/year";
import { attempt, todayISO } from "@/lib/utils";
import type { HubStatus } from "@/components/HomeHub";

const KES = (n: number) => `KES ${Math.round(n).toLocaleString("en-US")}`;
const ago = (d: string, today: string) => {
  const n = daysBetween(d, today);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
};

export async function programsStatus(userId: string, today: string): Promise<HubStatus> {
  const utc = todayISO();
  const [ch, yr, nights, hb, td, tdl, gl] = await Promise.all([
    loadChallenge(userId).catch(() => null),
    loadYear(userId).catch(() => null),
    attempt(db.select().from(shadayuDays).where(and(eq(shadayuDays.userId, userId), eq(shadayuDays.day, today))), []),
    attempt(db.select().from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false))), []),
    attempt(db.select().from(todonts).where(and(eq(todonts.userId, userId), eq(todonts.active, true))), []),
    attempt(db.select().from(todontLogs).where(and(eq(todontLogs.userId, userId), eq(todontLogs.day, today))), []),
    attempt(db.select().from(goals).where(eq(goals.userId, userId)), []),
  ]);
  const ids = hb.map((h) => h.id);
  const logged = ids.length ? (await attempt(db.select({ id: habitLogs.habitId }).from(habitLogs).where(and(inArray(habitLogs.habitId, ids), eq(habitLogs.logDate, utc))), [])).length : 0;
  const s: HubStatus = {};
  if (ch) {
    const plan = ch.plan ?? { startDate: DEFAULT_START, endDate: DEFAULT_END };
    const ph = phaseInfo(plan, today);
    const checks = (ch.days.find((d) => d.day === today)?.checks ?? {}) as Record<string, boolean>;
    const pts = DAILY_CHECKS.filter((c) => checks[c.key]).length;
    s["/challenge"] = ph.started && !ph.finished ? { status: `Day ${ph.dayNo} of ${ph.total} · ${pts}/7 today`, tone: pts >= 7 ? "done" : "todo" } : { status: ph.finished ? "Complete" : "Starts soon", tone: "idle" };
  }
  const yp = yr ? currentPlan(yr.plans, today) : null;
  if (yp) { const yi = yearInfo(yp.startDate, today); s["/year"] = { status: `Year ${yp.age} · day ${Math.max(yi.day, 0)} of ${yi.total}`, tone: "idle" }; }
  s["/shadayu"] = nights[0]?.answer ? { status: "Tonight's Tribunal held ✓", tone: "done" } : { status: "Tonight's Tribunal waiting", tone: "todo" };
  if (hb.length) s["/habits"] = { status: `${logged}/${hb.length} done today`, tone: logged >= hb.length ? "done" : "todo" };
  if (td.length) { const held = tdl.filter((l) => l.held).length; s["/todont"] = { status: `${held}/${td.length} held today`, tone: tdl.some((l) => !l.held) ? "alert" : held >= td.length ? "done" : "todo" }; }
  const active = gl.filter((g) => g.status === "active");
  if (gl.length) s["/goals"] = { status: `${active.length} active · ${active.length ? Math.round(active.reduce((a, g) => a + g.progress, 0) / active.length) : 0}% average`, tone: "idle" };
  if (new Date(today + "T00:00:00Z").getUTCDay() === 0) s["/review"] = { status: "It's Sunday: review the week", tone: "alert" };
  return s;
}

export async function libraryStatus(userId: string, today: string): Promise<HubStatus> {
  const [jr, gr, ls, qs] = await Promise.all([
    attempt(db.select({ d: journalEntries.entryDate }).from(journalEntries).where(eq(journalEntries.userId, userId)).orderBy(desc(journalEntries.entryDate)), []),
    attempt(db.select({ d: gratitudeEntries.entryDate }).from(gratitudeEntries).where(eq(gratitudeEntries.userId, userId)), []),
    attempt(db.select({ id: lifeLessons.id }).from(lifeLessons).where(eq(lifeLessons.userId, userId)), []),
    attempt(db.select({ id: quotes.id }).from(quotes).where(eq(quotes.userId, userId)), []),
  ]);
  const s: HubStatus = {};
  s["/journal"] = jr.length ? { status: `${jr.length} entries · last ${ago(jr[0].d, today)}`, tone: jr[0].d === today ? "done" : "todo" } : { status: "Write your first entry", tone: "todo" };
  const gToday = gr.filter((g) => g.d === today).length;
  s["/gratitude"] = { status: gToday ? `${gToday} today · ${gr.length} in all` : `${gr.length} in all · none yet today`, tone: gToday ? "done" : "todo" };
  s["/lessons"] = { status: `${ls.length} lessons kept`, tone: "idle" };
  s["/quotes"] = { status: `${qs.length} quotes saved`, tone: "idle" };
  return s;
}

export async function faithStatus(userId: string, today: string): Promise<HubStatus> {
  const ms = await attempt(db.select({ id: mantras.id }).from(mantras).where(and(eq(mantras.userId, userId), eq(mantras.isActive, true))), []);
  const v = dailyProverb(today);
  return {
    "/bible": { status: `Today: Proverbs ${v.chapter}:${v.verse}`, tone: "todo" },
    "/affirmations": { status: affirmationForDay(today).text, tone: "todo" },
    "/mantras": { status: `${ms.length} active mantras`, tone: "idle" },
  };
}

export async function lifeStatus(userId: string, today: string): Promise<HubStatus> {
  const [plans, dts, rec] = await Promise.all([
    attempt(db.select().from(savingsPlans).where(and(eq(savingsPlans.userId, userId), eq(savingsPlans.archived, false))), []),
    attempt(db.select().from(debts).where(and(eq(debts.userId, userId), eq(debts.archived, false))), []),
    attempt(db.select().from(recoveryTrackers).where(and(eq(recoveryTrackers.userId, userId), eq(recoveryTrackers.active, true))), []),
  ]);
  const pids = plans.map((p) => p.id);
  const contrib = pids.length ? await attempt(db.select({ a: savingsContributions.amount }).from(savingsContributions).where(inArray(savingsContributions.planId, pids)), []) : [];
  const saved = contrib.reduce((a, c) => a + Number(c.a), 0);
  const target = plans.reduce((a, p) => a + Number(p.targetAmount), 0);
  const owed = dts.reduce((a, d) => a + Number(d.balance), 0);
  const best = rec.reduce((m, r) => Math.max(m, daysBetween(r.startDate, today)), 0);
  const s: HubStatus = {};
  if (plans.length) s["/savings"] = { status: `${KES(saved)} of ${KES(target)} (${target ? Math.round((saved / target) * 100) : 0}%)`, tone: "idle" };
  if (dts.length) s["/debts"] = { status: `${KES(owed)} left across ${dts.length}`, tone: owed > 0 ? "todo" : "done" };
  if (rec.length) s["/recovery"] = { status: `${best} days clean (longest active)`, tone: "done" };
  return s;
}
