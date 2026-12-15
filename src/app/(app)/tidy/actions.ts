"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { mergeAll, SECTIONS, type SectionKey } from "@/lib/tidy";

const PAGES = ["/tidy", "/today", "/todos", "/habits", "/todont", "/goals", "/journal", "/gratitude", "/lessons", "/quotes", "/mantras", "/affirmations", "/savings", "/debts", "/recovery", "/shadayu", "/dashboard", "/agent"];

/** Merge duplicates in the sections named in the form (`s`, repeatable), or everywhere. */
export async function mergeDuplicates(fd: FormData) {
  const user = await requireUser();
  const asked = fd.getAll("s").map(String).filter((k): k is SectionKey => SECTIONS.some((s) => s.key === k));
  const removed = await mergeAll(user.id, asked.length ? asked : undefined);
  for (const p of PAGES) revalidatePath(p);
  const back = String(fd.get("back") ?? "/tidy");
  const safe = PAGES.includes(back.split("?")[0]) ? back : "/tidy";
  // The Tidy page shows the count; a section page gets the usual "Saved" toast.
  redirect(safe === "/tidy" ? `/tidy?merged=${removed}` : `${safe}?saved=1`);
}
