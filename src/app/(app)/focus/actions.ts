"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { challengeDays } from "@/db/schema-challenge";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { createEvent, getAccount } from "@/lib/google";

/** Put the focus block on Google Calendar, from now for `minutes`. Returns a short status line. */
export async function blockFocus(title: string, minutes: number): Promise<string> {
  const user = await requireUser();
  const a = await getAccount(user.id).catch(() => null);
  if (!a || a === "missing") return "Google Calendar isn't connected — the timer still works.";
  const m = Math.min(240, Math.max(15, Math.round(minutes)));
  const start = Math.ceil(Date.now() / 60_000) * 60_000;
  try {
    await createEvent(a, { title: `Deep work: ${title}`.slice(0, 200), start, end: start + m * 60_000, kind: "deep", description: "Focus block started from Growth OS" });
    revalidatePath("/agent");
    revalidatePath("/today");
    return "On your calendar.";
  } catch {
    return "Couldn't reach Google Calendar — the timer still works.";
  }
}

/** A finished block counts as one deep-work block on today's challenge day. */
export async function finishFocus(): Promise<string> {
  const user = await requireUser();
  const day = nairobiToday();
  try {
    await db
      .insert(challengeDays)
      .values({ userId: user.id, day, deepBlocks: 1 })
      .onConflictDoUpdate({ target: [challengeDays.userId, challengeDays.day], set: { deepBlocks: sql`coalesce(${challengeDays.deepBlocks}, 0) + 1`, updatedAt: new Date() } });
    revalidatePath("/today");
    revalidatePath("/challenge");
    return "Logged as a deep-work block for today.";
  } catch {
    return "Done. (Couldn't log it to the daily challenge.)";
  }
}
