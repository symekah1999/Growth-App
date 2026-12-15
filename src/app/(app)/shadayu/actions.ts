"use server";

import { and, eq } from "drizzle-orm";
import { exists, sameText } from "@/lib/dedupe";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { shadayuDays, shadayuEntries, shadayuProfile, shadayuWeeks } from "@/db/schema-shadayu";
import { CHAPTERS, COUNCIL, EMERGENCY, FLOORS, PILLARS, RITE } from "@/db/seed-data/shadayu";
import { requireUser } from "@/lib/auth";
import { daysBetween, nairobiToday, weekStartOf } from "@/lib/challenge";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? "").trim().slice(0, max);
const go = (tab: string, extra = "") => {
  revalidatePath("/shadayu");
  redirect(`/shadayu?tab=${tab}${extra}`);
};

export async function saveNight(fd: FormData) {
  const user = await requireUser();
  const day = nairobiToday();
  const answer = str(fd, "answer", 10);
  const values = {
    rite: Object.fromEntries(RITE.map((r) => [r.key, fd.get(`rite_${r.key}`) === "on"])),
    answer: ["yes", "partly", "no"].includes(answer) ? answer : "",
    win: str(fd, "win", 1000),
    lesson: str(fd, "lesson", 1000),
    correction: str(fd, "correction", 1000),
    updatedAt: new Date(),
  };
  await db.insert(shadayuDays).values({ userId: user.id, day, ...values }).onConflictDoUpdate({ target: [shadayuDays.userId, shadayuDays.day], set: values });
  go("rite", "&saved=1");
}

export async function saveWeek(fd: FormData) {
  const user = await requireUser();
  const w = str(fd, "week", 10);
  const weekStart = ISO.test(w) ? weekStartOf(w) : weekStartOf(nairobiToday());
  const scores: Record<string, number> = {};
  const actions: Record<string, string> = {};
  for (const p of PILLARS) {
    const s = Math.round(Number(fd.get(`score_${p.key}`)));
    if (s >= 1 && s <= 5) scores[p.key] = s;
    const a = str(fd, `action_${p.key}`, 500);
    if (a) actions[p.key] = a;
  }
  const values = { scores, actions, note: str(fd, "note", 2000), updatedAt: new Date() };
  await db.insert(shadayuWeeks).values({ userId: user.id, weekStart, ...values }).onConflictDoUpdate({ target: [shadayuWeeks.userId, shadayuWeeks.weekStart], set: values });
  go("council", `&w=${weekStart}&saved=1`);
}

async function upsertProfile(userId: string, set: Partial<typeof shadayuProfile.$inferInsert>) {
  await db.insert(shadayuProfile).values({ userId, ...set }).onConflictDoUpdate({ target: shadayuProfile.userId, set: { ...set, updatedAt: new Date() } });
}

export async function declareChapter(fd: FormData) {
  const user = await requireUser();
  const chapter = str(fd, "chapter", 30);
  if (!CHAPTERS.some((c) => c.key === chapter)) return;
  await upsertProfile(user.id, { chapter, chapterSince: nairobiToday() });
  go("chapters", "&saved=1");
}

export async function signOath() {
  const user = await requireUser();
  await upsertProfile(user.id, { oathSignedOn: nairobiToday() });
  go("constitution", "&signed=1#oath");
}

export async function holdConvention() {
  const user = await requireUser();
  const today = nairobiToday();
  await upsertProfile(user.id, { conventionOn: today, oathSignedOn: today });
  go("constitution", "&convened=1");
}

export async function saveDecision(fd: FormData) {
  const user = await requireUser();
  const title = str(fd, "title", 200);
  if (!title) return;
  const data: Record<string, string> = { verdict: str(fd, "verdict", 2000) };
  for (const s of COUNCIL) data[s.key] = str(fd, `q_${s.key}`, 1000);
  if (!(await exists(shadayuEntries, and(eq(shadayuEntries.userId, user.id), eq(shadayuEntries.kind, "decision"), eq(shadayuEntries.day, nairobiToday()), sameText(shadayuEntries.title, title)))))
    await db.insert(shadayuEntries).values({ userId: user.id, kind: "decision", title, data, status: data.verdict ? "decided" : "open", day: nairobiToday() });
  go("council7", "&saved=1#decisions");
}

export async function saveEmergency(fd: FormData) {
  const user = await requireUser();
  const title = str(fd, "title", 200) || "A hard day";
  const data: Record<string, string> = {};
  for (const s of EMERGENCY) data[s.key] = str(fd, `e_${s.key}`, 2000);
  data.control = str(fd, "control", 2000);
  data.notControl = str(fd, "notControl", 2000);
  data.floors = FLOORS.filter((_, i) => fd.get(`floor_${i}`) === "on").join(", ");
  data.who = str(fd, "who", 200);
  if (!(await exists(shadayuEntries, and(eq(shadayuEntries.userId, user.id), eq(shadayuEntries.kind, "emergency"), eq(shadayuEntries.day, nairobiToday()), sameText(shadayuEntries.title, title)))))
    await db.insert(shadayuEntries).values({ userId: user.id, kind: "emergency", title, data, status: "open", day: nairobiToday() });
  go("emergency", "&saved=1#log");
}

export async function proposeAmendment(fd: FormData) {
  const user = await requireUser();
  const text = str(fd, "text", 2000);
  if (!text) return;
  if (!(await exists(shadayuEntries, and(eq(shadayuEntries.userId, user.id), eq(shadayuEntries.kind, "amendment"), sameText(shadayuEntries.title, text)))))
    await db.insert(shadayuEntries).values({ userId: user.id, kind: "amendment", title: text, data: { reason: str(fd, "reason", 2000), test: str(fd, "test", 40) }, status: "proposed", day: nairobiToday() });
  go("constitution", "#amendments");
}

/** Close an entry: resolve an emergency, decide a decision, adopt or reject an amendment, or delete it. */
export async function setEntryStatus(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const status = str(fd, "status", 20);
  const back = str(fd, "back", 30) || "constitution";
  const [e] = await db.select().from(shadayuEntries).where(and(eq(shadayuEntries.id, id), eq(shadayuEntries.userId, user.id)));
  if (!e) return;
  if (status === "delete") {
    await db.delete(shadayuEntries).where(and(eq(shadayuEntries.id, id), eq(shadayuEntries.userId, user.id)));
  } else if (["resolved", "decided", "adopted", "rejected", "open"].includes(status)) {
    if (status === "adopted") {
      // Article XIV: adopted only after a 30-day cooling-off, or at the Annual Convention (held today).
      const [p] = await db.select().from(shadayuProfile).where(eq(shadayuProfile.userId, user.id));
      const today = nairobiToday();
      if (daysBetween(e.day, today) < 30 && p?.conventionOn !== today) return go(back, "&cooling=1#amendments");
    }
    await db.update(shadayuEntries).set({ status }).where(and(eq(shadayuEntries.id, id), eq(shadayuEntries.userId, user.id)));
  }
  go(back, back === "constitution" ? "#amendments" : "#log");
}
