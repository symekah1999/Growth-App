"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { runBackup } from "@/lib/backup";

export async function backupNow() {
  const user = await requireUser();
  let q = "backup=ok";
  try {
    await runBackup(user.id);
  } catch (e) {
    q = `backup=err&msg=${encodeURIComponent((e instanceof Error ? e.message : "Backup failed").slice(0, 160))}`;
  }
  revalidatePath("/setup");
  redirect(`/setup?${q}#backups`);
}
