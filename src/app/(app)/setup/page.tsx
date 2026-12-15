import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDashed, CloudUpload, Database, Download, KeyRound, Lock, ListChecks, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { setupHealth } from "@/lib/setup";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui";
import { PendingButton } from "@/components/PendingButton";
import { CopyButton } from "@/components/CopyButton";
import { LockSettings } from "@/components/AppLock";
import { backupNow } from "./actions";

export const metadata = { title: "Setup & safety · Growth OS" };

const MANUAL = [
  { t: "Rotate the Neon database password", d: "Neon → Roles → reset password, paste the new connection string into DATABASE_URL in Vercel, then redeploy." },
  { t: "Publish the Google consent screen", d: "Google Cloud → Google Auth Platform → Audience → Publish app, so the calendar link doesn't expire every 7 days." },
  { t: "Fix the Android app's address bar", d: "public/.well-known/assetlinks.json must match the package name and SHA-256 fingerprint of the APK you installed." },
  { t: "Reinstall the home-screen app after big updates", d: "New shortcuts and share targets only appear after re-adding the app (or rebuilding the APK with the same signing key)." },
];

const pill = (ok: boolean, label: [string, string] = ["Done", "To do"]) => (
  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${ok ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : "bg-amber-500/10 text-amber-300 ring-amber-500/30"}`}>
    {ok ? <CheckCircle2 size={11} /> : <CircleDashed size={11} />} {ok ? label[0] : label[1]}
  </span>
);

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ backup?: string; msg?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const h = await setupHealth(user.id);
  const sqlTodo = h.steps.filter((s) => !s.done);
  const envTodo = h.env.filter((e) => !e.set);
  const total = h.steps.length + h.env.length;
  const ok = total - sqlTodo.length - envTodo.length;
  const allSql = sqlTodo.map((s) => `-- ${s.title}\n${s.sql}`).join("\n\n");
  const b = h.backup;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Setup & safety" subtitle="Everything Growth OS needs, checked live: database steps, keys, backups and the app lock." />

      <section className="sci-card mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
        {sqlTodo.length + envTodo.length === 0 ? <ShieldCheck size={30} className="text-emerald-400" /> : <AlertTriangle size={30} className="text-amber-300" />}
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-neutral-50">{sqlTodo.length + envTodo.length === 0 ? "Everything is set up" : `${sqlTodo.length + envTodo.length} thing${sqlTodo.length + envTodo.length === 1 ? "" : "s"} to finish`}</p>
          <p className="text-xs text-neutral-500">{ok} of {total} checks pass · database checked live against Neon</p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800 sm:w-48"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400" style={{ width: `${Math.round((ok / total) * 100)}%` }} /></div>
      </section>

      {/* Database */}
      <section className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><Database size={13} /> Database steps</h2>
          {sqlTodo.length > 1 && <CopyButton text={allSql} label={`Copy all ${sqlTodo.length}`} />}
        </div>
        {sqlTodo.length > 0 && <p className="mb-2 text-xs text-neutral-500">Paste into the Neon SQL Editor and press Run. Each step is safe to run again.</p>}
        <ul className="space-y-1.5">
          {h.steps.map((s) => (
            <li key={s.file} className="rounded-xl border border-neutral-800 bg-neutral-900/50">
              {s.done ? (
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-sm text-neutral-300">{s.title}</span>
                  {pill(true)}
                </div>
              ) : (
                <details open={sqlTodo.length <= 3}>
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-100">{s.title}</span>
                      <span className="block truncate text-[11px] text-neutral-500">Missing: {s.missing.join(", ")}</span>
                    </span>
                    {pill(false)}
                  </summary>
                  <div className="border-t border-neutral-800 p-3">
                    <div className="mb-2 flex justify-end"><CopyButton text={s.sql} label="Copy SQL" /></div>
                    <pre className="max-h-64 overflow-auto rounded-lg bg-neutral-950 p-3 text-[11px] leading-relaxed text-neutral-300" data-noswipe>{s.sql}</pre>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Keys */}
      <section className="mb-5">
        <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><KeyRound size={13} /> Keys in Vercel</h2>
        <ul className="divide-y divide-neutral-800/70 rounded-xl border border-neutral-800 bg-neutral-900/50">
          {h.env.map((e) => (
            <li key={e.label} className="flex items-start gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-neutral-100">{e.label}{e.required ? "" : <span className="ml-2 text-[10px] uppercase tracking-wide text-neutral-500">optional</span>}</span>
                <span className="block text-[11px] text-neutral-500">{e.set ? e.why : `Add ${e.missing.join(", ")} in Vercel → Settings → Environment Variables, then redeploy.`}</span>
              </span>
              {pill(e.set, ["Set", e.required ? "Missing" : "Not set"])}
            </li>
          ))}
          <li className="flex items-start gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-neutral-100">Devices receiving reminders</span>
              <span className="block text-[11px] text-neutral-500">{h.pushDevices === null ? "Push tables not set up yet." : h.pushDevices ? `${h.pushDevices} device${h.pushDevices === 1 ? "" : "s"}.` : "None yet."} <Link href="/reminders" className="underline">Reminders</Link></span>
            </span>
            {pill(!!h.pushDevices, ["On", "Off"])}
          </li>
        </ul>
        <p className="mt-1.5 text-[11px] text-neutral-600">Only whether each key exists is checked; values are never read out or shown.</p>
      </section>

      {/* Backups */}
      <section id="backups" className="mb-5 scroll-mt-24">
        <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><CloudUpload size={13} /> Backups</h2>
        <div className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5">
          {sp.backup === "ok" && <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">Backup saved to your Google Drive.</p>}
          {sp.backup === "err" && <p className="mb-3 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{sp.msg ?? "Backup failed."}</p>}
          <p className="text-sm text-neutral-300">
            Every Sunday morning a full copy of everything goes to a <b>Growth OS backups</b> folder in your Google Drive. The latest 12 are kept. The app can only see the files it creates there.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {b.state === "ready" ? (
              <>
                <span className="text-xs text-neutral-400">{b.lastAt ? `Last backup ${formatDate(b.lastAt.slice(0, 10), { day: "numeric", month: "short", year: "numeric" })}` : "No backup yet"}{b.error ? ` · last try failed: ${b.error}` : ""}</span>
                <form action={backupNow} className="ml-auto"><PendingButton pending="Backing up…" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"><CloudUpload size={15} /> Back up now</PendingButton></form>
              </>
            ) : b.state === "needs-permission" ? (
              <>
                <span className="text-xs text-amber-200">One step: reconnect Google once to allow saving backups to Drive.</span>
                <a href="/api/google/connect" className="ml-auto inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white">Reconnect Google</a>
              </>
            ) : (
              <span className="text-xs text-neutral-400">Connect Google on the <Link href="/agent?v=settings" className="underline">Day agent</Link> page to turn on weekly Drive backups.</span>
            )}
            <a href="/api/export?format=json" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-700 px-4 text-sm text-neutral-200 hover:bg-neutral-800"><Download size={15} /> Download a copy now</a>
          </div>
        </div>
      </section>

      {/* Lock */}
      <section id="lock" className="mb-5 scroll-mt-24">
        <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><Lock size={13} /> App lock</h2>
        <div className="sci-card rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5"><LockSettings /></div>
      </section>

      {/* Manual */}
      <section className="mb-5">
        <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400"><ListChecks size={13} /> Outside the app</h2>
        <ul className="space-y-1.5">
          {MANUAL.map((m) => (
            <li key={m.t} className="rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2.5">
              <p className="text-sm text-neutral-100">{m.t}</p>
              <p className="text-[11px] text-neutral-500">{m.d}</p>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-neutral-600">These can&apos;t be checked from here — tick them off in your head.</p>
      </section>
    </div>
  );
}
