import { at, nairobiDay, type CalEvent } from "@/lib/google";
import type { AgentSettings } from "@/db/schema-agent";

/**
 * The day planner: finds free time between your calendar events (inside your working hours),
 * then fits a deep-work block for the decisive task, today's to-dos and unfinished habits into it.
 * Pure functions, so the page, the to-do "Schedule" button and the assistant all plan the same way.
 */

export type Slot = { start: number; end: number };
export type Proposal = { key: string; kind: "deep" | "todo" | "habit"; title: string; start: number; end: number; todoId?: string };
export type PlanInput = { oneThing?: string; todos: { id: string; title: string; overdue: boolean }[]; habits: { id: string; name: string }[] };

const MIN = 60_000;
const roundUp = (ms: number, step = 15) => Math.ceil(ms / (step * MIN)) * step * MIN;

export function freeSlots(events: CalEvent[], day: string, s: AgentSettings, now = Date.now()): Slot[] {
  let from = at(day, s.dayStart);
  const to = at(day, s.dayEnd);
  if (nairobiDay(now) === day) from = Math.max(from, roundUp(now));
  if (from >= to) return [];
  const busy = events
    .filter((e) => !e.allDay && e.end > from && e.start < to)
    .map((e) => ({ start: Math.max(e.start, from), end: Math.min(e.end + s.buffer * MIN, to) }))
    .sort((a, b) => a.start - b.start);
  const out: Slot[] = [];
  let cur = from;
  for (const b of busy) {
    if (b.start > cur) out.push({ start: cur, end: b.start });
    cur = Math.max(cur, b.end);
  }
  if (cur < to) out.push({ start: cur, end: to });
  return out.filter((x) => x.end - x.start >= 15 * MIN);
}

/** Take the first gap of `minutes` (after `after`, if given) out of the slots; returns its start or null. */
export function take(slots: Slot[], minutes: number, buffer: number, opts: { after?: number; before?: number } = {}): Slot | null {
  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const start = roundUp(Math.max(sl.start, opts.after ?? 0));
    const end = start + minutes * MIN;
    if (end > sl.end || (opts.before && start >= opts.before)) continue;
    const pieces: Slot[] = [];
    if (start - sl.start >= 15 * MIN) pieces.push({ start: sl.start, end: start });
    if (sl.end - (end + buffer * MIN) >= 15 * MIN) pieces.push({ start: end + buffer * MIN, end: sl.end });
    slots.splice(i, 1, ...pieces);
    return { start, end };
  }
  return null;
}

export function planDay(events: CalEvent[], day: string, s: AgentSettings, input: PlanInput, now = Date.now()): { proposals: Proposal[]; free: Slot[]; unplaced: string[] } {
  const free = freeSlots(events, day, s, now);
  const slots = free.map((x) => ({ ...x }));
  const proposals: Proposal[] = [];
  const unplaced: string[] = [];
  const noon = at(day, "13:00");
  const evening = at(day, "16:00");

  // Already on the calendar from Growth OS? Don't plan them twice.
  const planned = new Set(events.filter((e) => e.todoId).map((e) => e.todoId));
  const hasDeep = events.some((e) => e.mine === "deep" && e.day === day);

  if (!hasDeep) {
    const deep = take(slots, s.deepMinutes, s.buffer, { before: noon }) ?? take(slots, s.deepMinutes, s.buffer);
    const title = input.oneThing ? `Deep work: ${input.oneThing}` : "Deep work block";
    if (deep) proposals.push({ key: "deep", kind: "deep", title, ...deep });
    else unplaced.push(title);
  }
  const todos = [...input.todos].filter((t) => !planned.has(t.id)).sort((a, b) => Number(b.overdue) - Number(a.overdue));
  for (const t of todos) {
    const sl = take(slots, s.todoMinutes, s.buffer);
    if (sl) proposals.push({ key: `todo-${t.id}`, kind: "todo", title: t.title, todoId: t.id, ...sl });
    else unplaced.push(t.title);
  }
  const habitNames = new Set(events.map((e) => e.title.toLowerCase()));
  for (const h of input.habits) {
    if (habitNames.has(h.name.toLowerCase())) continue;
    const sl = take(slots, s.habitMinutes, s.buffer, { after: evening }) ?? take(slots, s.habitMinutes, s.buffer);
    if (sl) proposals.push({ key: `habit-${h.id}`, kind: "habit", title: h.name, ...sl });
    else unplaced.push(h.name);
  }
  proposals.sort((a, b) => a.start - b.start);
  return { proposals, free, unplaced };
}

export const minutesFree = (slots: Slot[]) => Math.round(slots.reduce((a, s) => a + (s.end - s.start), 0) / MIN);
