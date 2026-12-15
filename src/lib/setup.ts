import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema-push";
import { SETUP_STEPS } from "@/lib/setup-sql";
import { attempt } from "@/lib/utils";
import { backupStatus } from "@/lib/backup";
import { eq } from "drizzle-orm";

/**
 * Setup health: which one-time SQL steps have been run (checked against the live database),
 * which keys are set in Vercel (names only — values are never read out), and the state of
 * Google, push reminders and backups.
 */

export const ENV_CHECKS: { key: string[]; label: string; why: string; required?: boolean }[] = [
  { key: ["DATABASE_URL"], label: "Database (Neon)", why: "Everything is stored here.", required: true },
  { key: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "OWNER_EMAIL"], label: "Sign-in (Supabase + owner email)", why: "Only you can open the app.", required: true },
  { key: ["GEMINI_API_KEY"], label: "AI assistant & weekly coach (Gemini)", why: "Chat, the Sunday coach and calendar commands." },
  { key: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY"], label: "Google Calendar & Drive", why: "Day agent planning and weekly backups." },
  { key: ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"], label: "Push reminders", why: "Morning, deep-work and evening notifications." },
  { key: ["CRON_SECRET"], label: "Scheduled jobs (Vercel Cron)", why: "Sends reminders, writes the Sunday coach and runs backups." },
  { key: ["GROWTH_OS_SECRET"], label: "Fitness OS link", why: "Receives workouts from Fitness OS." },
];

export async function setupHealth(userId: string) {
  const rowsOf = <T,>(r: unknown): T[] => (Array.isArray(r) ? r : ((r as { rows?: T[] } | null)?.rows ?? []));
  const tables = new Set(rowsOf<{ table_name: string }>(await attempt(db.execute(sql`select table_name from information_schema.tables where table_schema = 'public'`), null)).map((r) => r.table_name));
  const cols = new Set(rowsOf<{ c: string }>(await attempt(db.execute(sql`select table_name || '.' || column_name as c from information_schema.columns where table_schema = 'public'`), null)).map((r) => r.c));
  const steps = SETUP_STEPS.map((s) => {
    const missingTables = s.tables.filter((t) => !tables.has(t));
    const missingCols = s.columns.filter(([t, c]) => !cols.has(`${t}.${c}`)).map(([t, c]) => `${t}.${c}`);
    return { ...s, done: missingTables.length === 0 && missingCols.length === 0, missing: [...missingTables, ...missingCols] };
  });
  const env = ENV_CHECKS.map((e) => ({ ...e, set: e.key.every((k) => !!process.env[k]?.trim()), missing: e.key.filter((k) => !process.env[k]?.trim()) }));
  const [backup, subs] = await Promise.all([
    backupStatus(userId).catch(() => ({ state: "missing" as const })),
    attempt(db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)), null),
  ]);
  return { steps, env, backup, pushDevices: subs?.length ?? null };
}
