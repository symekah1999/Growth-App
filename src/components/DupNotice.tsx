import Link from "next/link";
import { Copy } from "lucide-react";
import { scan, type SectionKey } from "@/lib/tidy";
import { mergeDuplicates } from "@/app/(app)/tidy/actions";
import { PendingButton } from "@/components/PendingButton";

/**
 * Shown at the top of a section when something in it is stored more than once.
 * One tap merges them (history is kept on the remaining copy).
 */
export async function DupNotice({ userId, sections, back, merged }: { userId: string; sections: SectionKey[]; back: string; merged?: string }) {
  const res = await scan(userId, sections).catch(() => []);
  const extra = res.reduce((n, r) => n + r.extra, 0);
  if (merged && !extra) {
    return <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">{merged === "0" ? "Nothing was duplicated." : `Merged ${merged} duplicate ${merged === "1" ? "copy" : "copies"}. Everything is listed once now.`}</p>;
  }
  if (!extra) return null;
  const examples = res.flatMap((r) => r.groups.map((g) => g.keep.label)).slice(0, 2);
  return (
    <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-amber-800/50 bg-amber-950/20 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
      <p className="flex min-w-0 flex-1 gap-2 text-sm text-amber-100">
        <Copy size={16} className="mt-0.5 shrink-0 text-amber-300" />
        <span>
        {extra} {extra === 1 ? "item is" : "items are"} stored twice here
        {examples.length ? <> ({examples.map((e) => `“${e.slice(0, 40)}${e.length > 40 ? "…" : ""}”`).join(", ")})</> : null}. Merge keeps one of each and keeps its history.</span>
      </p>
      <form action={mergeDuplicates} className="flex items-center gap-2">
        {sections.map((s) => <input key={s} type="hidden" name="s" value={s} />)}
        <input type="hidden" name="back" value={back} />
        <PendingButton pending="Merging…" className="inline-flex h-10 items-center rounded-lg bg-amber-500 px-3 text-sm font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-60">Merge duplicates</PendingButton>
        <Link href="/tidy" className="text-xs text-amber-200/80 underline">Details</Link>
      </form>
    </div>
  );
}
