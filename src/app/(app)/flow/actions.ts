"use server";

import { revalidatePath } from "next/cache";
import { addGratitude } from "@/app/(app)/gratitude/actions";
import { quickCheckin } from "@/app/(app)/recovery/actions";

/** Wrappers so steps done inside a guided flow refresh the flow itself. */
export async function flowGratitude(fd: FormData) {
  const lines = ["g1", "g2", "g3"].map((k) => String(fd.get(k) ?? "").trim()).filter(Boolean);
  if (!lines.length) return;
  const f = new FormData();
  f.set("items", lines.join("\n"));
  await addGratitude(f);
  revalidatePath("/flow/evening");
  revalidatePath("/today");
}

export async function flowCheckin(fd: FormData) {
  await quickCheckin(fd);
  revalidatePath("/flow/evening");
  revalidatePath("/flow/morning");
}
