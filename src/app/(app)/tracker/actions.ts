"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { trackerSettings } from "@/db/schema-tracker";
import { requireUser } from "@/lib/auth";
import { PRACTICES } from "@/lib/tracker";

/** Save weekly targets and which practices are shown. */
export async function saveTrackerSettings(fd: FormData) {
  const user = await requireUser();
  const targets: Record<string, number> = {};
  const hidden: string[] = [];
  for (const p of PRACTICES) {
    if (!p.weekly) {
      const n = Math.round(Number(fd.get(`t_${p.key}`)));
      if (n >= 1 && n <= 7 && n !== p.target) targets[p.key] = n;
    }
    if (fd.get(`show_${p.key}`) !== "on") hidden.push(p.key);
  }
  const settings = { targets, hidden };
  await db
    .insert(trackerSettings)
    .values({ userId: user.id, settings })
    .onConflictDoUpdate({ target: trackerSettings.userId, set: { settings, updatedAt: new Date() } });
  revalidatePath("/tracker");
  redirect("/tracker?v=settings&saved=1");
}
