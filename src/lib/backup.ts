import { eq } from "drizzle-orm";
import { db } from "@/db";
import { googleAccounts } from "@/db/schema-agent";
import { collectExport } from "@/lib/export";
import { DRIVE_SCOPE, getAccount, gfetch, type Account } from "@/lib/google";

/**
 * Weekly backup to your own Google Drive: one JSON file with every section of Growth OS,
 * in a "Growth OS backups" folder. Uses the drive.file permission, so the app can only see the
 * files it created. The latest 12 backups are kept; older ones this app made are removed.
 */

const FOLDER = "Growth OS backups";
const KEEP = 12;
const DRIVE = "https://www.googleapis.com/drive/v3";

export type BackupStatus =
  | { state: "unconfigured" | "missing" | "disconnected" }
  | { state: "needs-permission"; account: Account }
  | { state: "ready"; account: Account; lastAt: string | null; error: string | null };

export async function backupStatus(userId: string): Promise<BackupStatus> {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return { state: "unconfigured" };
  const a = await getAccount(userId);
  if (a === "missing") return { state: "missing" };
  if (!a) return { state: "disconnected" };
  if (!a.scope.includes(DRIVE_SCOPE)) return { state: "needs-permission", account: a };
  return { state: "ready", account: a, lastAt: a.settings?.lastBackupAt ?? null, error: a.settings?.backupError ?? null };
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: { message?: string } }).error?.message ?? `Google Drive error ${res.status}`);
  return body as T;
}

async function folderId(a: Account): Promise<string> {
  const known = a.settings?.backupFolderId;
  if (known) {
    const r = await gfetch(a, `${DRIVE}/files/${known}?fields=id,trashed`);
    if (r.ok && !((await r.json()) as { trashed?: boolean }).trashed) return known;
  }
  const q = encodeURIComponent(`name = '${FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const found = await json<{ files: { id: string }[] }>(await gfetch(a, `${DRIVE}/files?q=${q}&fields=files(id)&pageSize=1`));
  if (found.files[0]) return found.files[0].id;
  const made = await json<{ id: string }>(
    await gfetch(a, `${DRIVE}/files?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: "application/vnd.google-apps.folder" }) }),
  );
  return made.id;
}

/** Make a backup now. Returns the file name. Errors are also saved so the Setup page can show them. */
export async function runBackup(userId: string): Promise<{ name: string; bytes: number }> {
  const st = await backupStatus(userId);
  if (st.state !== "ready") throw new Error(st.state === "needs-permission" ? "Reconnect Google Calendar once to allow backups to Drive." : "Google isn't connected.");
  const a = st.account;
  try {
    const folder = await folderId(a);
    const sections = await collectExport(userId);
    const stamp = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    const name = `growth-os-backup-${stamp}.json`;
    const payload = JSON.stringify({ app: "Growth OS", exportedAt: new Date().toISOString(), sections }, null, 1);
    const boundary = `gos${Date.now()}`;
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folder], mimeType: "application/json" })}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${payload}\r\n--${boundary}--`;
    await json(await gfetch(a, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, 60_000));

    // Keep the newest KEEP backups this app made in that folder.
    const q = encodeURIComponent(`'${folder}' in parents and trashed = false and name contains 'growth-os-backup-'`);
    const list = await json<{ files: { id: string }[] }>(await gfetch(a, `${DRIVE}/files?q=${q}&orderBy=createdTime desc&fields=files(id)&pageSize=100`));
    for (const f of list.files.slice(KEEP)) await gfetch(a, `${DRIVE}/files/${f.id}`, { method: "DELETE" }).catch(() => undefined);

    await db.update(googleAccounts).set({ settings: { ...(a.settings ?? {}), backupFolderId: folder, lastBackupAt: new Date().toISOString(), backupError: undefined } }).where(eq(googleAccounts.userId, userId));
    return { name, bytes: payload.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Backup failed";
    await db.update(googleAccounts).set({ settings: { ...(a.settings ?? {}), backupError: msg.slice(0, 200) } }).where(eq(googleAccounts.userId, userId)).catch(() => undefined);
    throw e;
  }
}
