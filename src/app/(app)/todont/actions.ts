"use server";

import { and, eq } from "drizzle-orm";
import { exists, sameText } from "@/lib/dedupe";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/db";
import { todontLogs, todonts } from "@/db/schema-life";
import { TODONT_CATEGORIES, TODONT_SUGGESTIONS } from "@/db/seed-data/life";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
/** Back to the page and tab the form was sent from. */
const done = async (hash = "") => {
  revalidatePath("/todont");
  let back = "/todont";
  try {
    const ref = new URL((await headers()).get("referer") ?? "");
    if (ref.pathname === "/todont") back = `/todont${ref.search}`;
  } catch { /* no referer */ }
  redirect(`${back}${hash}`);
};

export async function addTodont(fd: FormData) {
  const user = await requireUser();
  const text = str(fd, "text", 200);
  if (!text) return;
  const category = TODONT_CATEGORIES.some((c) => c.key === str(fd, "category")) ? str(fd, "category") : "life";
  if (!(await exists(todonts, and(eq(todonts.userId, user.id), eq(todonts.active, true), sameText(todonts.text, text)))))
    await db.insert(todonts).values({ userId: user.id, text, why: str(fd, "why"), instead: str(fd, "instead"), category });
  revalidatePath("/todont");
  redirect("/todont?v=today&saved=1");
}

export async function addSuggestedTodont(fd: FormData) {
  const user = await requireUser();
  const s = TODONT_SUGGESTIONS.find((x) => x.key === str(fd, "key"));
  if (!s) return;
  if (!(await exists(todonts, and(eq(todonts.userId, user.id), eq(todonts.active, true), sameText(todonts.text, s.text)))))
    await db.insert(todonts).values({ userId: user.id, text: s.text, why: s.why, instead: s.instead, category: s.category });
  await done("#suggestions");
}

/** Held or slipped for a day. Tapping the same status again clears it. */
export async function logTodont(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const status = str(fd, "status");
  const today = nairobiToday();
  const day = ISO.test(str(fd, "day")) && str(fd, "day") <= today ? str(fd, "day") : today;
  if (!id || !["held", "slipped"].includes(status)) return;
  const held = status === "held";
  const where = and(eq(todontLogs.userId, user.id), eq(todontLogs.todontId, id), eq(todontLogs.day, day));
  const [cur] = await db.select().from(todontLogs).where(where);
  if (cur && cur.held === held && str(fd, "toggle") === "1") {
    await db.delete(todontLogs).where(where);
  } else {
    const note = str(fd, "note");
    await db
      .insert(todontLogs)
      .values({ userId: user.id, todontId: id, day, held, note })
      .onConflictDoUpdate({ target: [todontLogs.userId, todontLogs.todontId, todontLogs.day], set: { held, note, updatedAt: new Date() } });
  }
  await done(`#t-${id}`);
}

export async function toggleTodontActive(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  const [row] = await db.select().from(todonts).where(and(eq(todonts.userId, user.id), eq(todonts.id, id)));
  if (!row) return;
  await db.update(todonts).set({ active: !row.active }).where(and(eq(todonts.userId, user.id), eq(todonts.id, id)));
  await done("#manage");
}

export async function deleteTodont(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "id", 64);
  await db.delete(todontLogs).where(and(eq(todontLogs.userId, user.id), eq(todontLogs.todontId, id)));
  await db.delete(todonts).where(and(eq(todonts.userId, user.id), eq(todonts.id, id)));
  await done("#manage");
}

/** One tap: turn an item from the challenge vice list into a to-don't. */
export async function addViceTodont(fd: FormData) {
  const user = await requireUser();
  const vice = str(fd, "vice", 180);
  if (!vice) return;
  if (!(await exists(todonts, and(eq(todonts.userId, user.id), eq(todonts.active, true), sameText(todonts.text, `Don't: ${vice}`)))))
    await db.insert(todonts).values({ userId: user.id, text: `Don't: ${vice}`, why: "On my 6-Month Challenge vice list.", instead: "", category: "life" });
  await done("#today");
}
