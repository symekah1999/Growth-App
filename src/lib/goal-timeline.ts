import { addDaysISO, daysBetween } from "@/lib/utils";

/**
 * Timeline maths for goals: quick deadline presets, and where open milestones go when the
 * deadline moves (keep, shift by the same amount, or spread evenly to the new deadline).
 */

export type MilestoneMode = "shift" | "spread" | "keep";

const endOfMonth = (d: string) => {
  const x = new Date(d + "T00:00:00Z");
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
};
const addMonths = (d: string, n: number) => {
  const x = new Date(d + "T00:00:00Z");
  const day = x.getUTCDate();
  const t = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
};
const endOfQuarter = (d: string) => {
  const x = new Date(d + "T00:00:00Z");
  const q = Math.floor(x.getUTCMonth() / 3);
  return new Date(Date.UTC(x.getUTCFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10);
};

/** Preset new deadlines, measured from the current deadline (or today if it has passed / is unset). */
export function deadlinePresets(current: string | null, today: string) {
  const base = current && current >= today ? current : today;
  const list = [
    { label: "+1 week", date: addDaysISO(base, 7) },
    { label: "+2 weeks", date: addDaysISO(base, 14) },
    { label: "+1 month", date: addMonths(base, 1) },
    { label: "+3 months", date: addMonths(base, 3) },
    { label: "End of month", date: endOfMonth(today) },
    { label: "End of quarter", date: endOfQuarter(today) },
    { label: "End of year", date: `${today.slice(0, 4)}-12-31` },
  ];
  const seen = new Set<string>();
  return list.filter((p) => p.date > today && !seen.has(p.date) && (seen.add(p.date), true));
}

/** New due dates for open milestones when the plan moves. */
export function moveMilestones<T extends { id: string; done: boolean; dueDate: string | null }>(
  ms: T[],
  mode: MilestoneMode,
  opts: { oldStart: string; oldEnd: string | null; newStart: string; newEnd: string; today: string },
): { id: string; dueDate: string }[] {
  const open = ms.filter((m) => !m.done);
  if (mode === "keep" || !open.length) return [];
  if (mode === "shift") {
    // Same distance from the deadline as before (or same offset as the start moved, when there was no deadline).
    const delta = opts.oldEnd ? daysBetween(opts.oldEnd, opts.newEnd) : daysBetween(opts.oldStart, opts.newStart);
    return open.filter((m) => m.dueDate).map((m) => {
      let d = addDaysISO(m.dueDate!, delta);
      if (d > opts.newEnd) d = opts.newEnd;
      if (d < opts.today) d = opts.today;
      return { id: m.id, dueDate: d };
    });
  }
  // spread: keep their order, space them evenly between today (or the new start) and the new deadline.
  const from = opts.newStart > opts.today ? opts.newStart : opts.today;
  const span = Math.max(1, daysBetween(from, opts.newEnd));
  const ordered = [...open].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return ordered.map((m, i) => ({ id: m.id, dueDate: addDaysISO(from, Math.round((span * (i + 1)) / ordered.length)) }));
}
