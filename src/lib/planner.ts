import { at, nairobiDay, type CalEvent } from "@/lib/google";
import type { AgentSettings } from "@/db/schema-agent";

/**
 * The day planner: finds free time between your calendar events (inside your working hours),
 * then fits a deep-work block for the decisive task, today's to-dos and unfinished habits into it.
 * Pure functions, so the page, the to-do "Schedule" button and the assistant all plan the same way.
 */

export type Slot = { start: number; end: number };
export type Proposal = { key: string; kind: "deep" | "todo" | "habit" | "training"; title: string; start: number; end: number; todoId?: string };
/** Training from Fitness OS: only planned when today has no session yet and the week's goal isn't met. */
export type TrainingInput = { trainedToday: boolean; sessions: number; target: number; lastTitle?: string };
export type PlanInput = { oneThing?: string; todos: { id: string; title: string; overdue: boolean }[]; habits: { id: string; name: string }[]; training?: TrainingInput | null };

/** Habit names that mean "train" — the training block replaces them so the gym isn't planned twice. */
export const TRAINING_RE = /\b(gym|workout|train(ing)?|(weight)?lift(ing)?|exercise|fitness|strength|weights)\b/i;
const TRAINING_MINUTES = 75;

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
  // One block per task: skip to-dos already on the calendar (by link or by the same title that
  // day) and plan a title only once even if the same to-do was added on several days.
  const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
  const titlesToday = new Set(events.filter((e) => e.day === day).map((e) => norm(e.title)));
  const seen = new Set<string>();
  const todos = [...input.todos]
    .sort((a, b) => Number(b.overdue) - Number(a.overdue))
    .filter((t) => {
      const k = norm(t.title);
      if (planned.has(t.id) || titlesToday.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  for (const t of todos) {
    const sl = take(slots, s.todoMinutes, s.buffer);
    if (sl) proposals.push({ key: `todo-${t.id}`, kind: "todo", title: t.title, todoId: t.id, ...sl });
    else unplaced.push(t.title);
  }
  const habitNames = new Set(events.map((e) => norm(e.title)));
  const tr = input.training;
  const trainingOnCal = events.some((e) => e.day === day && (e.mine === "training" || TRAINING_RE.test(e.title)));
  const planTraining = !!tr && !tr.trainedToday && tr.sessions < tr.target && !trainingOnCal;
  if (planTraining && tr) {
    const title = `Training (${tr.sessions + 1} of ${tr.target} this week)`;
    const sl = take(slots, TRAINING_MINUTES, s.buffer, { after: evening }) ?? take(slots, TRAINING_MINUTES, s.buffer);
    if (sl) proposals.push({ key: "training", kind: "training", title, ...sl });
    else unplaced.push(title);
  }
  for (const h of input.habits) {
    if ((planTraining || trainingOnCal || tr?.trainedToday) && TRAINING_RE.test(h.name)) continue;
    if (habitNames.has(norm(h.name)) || seen.has(norm(h.name))) continue;
    seen.add(norm(h.name));
    const sl = take(slots, s.habitMinutes, s.buffer, { after: evening }) ?? take(slots, s.habitMinutes, s.buffer);
    if (sl) proposals.push({ key: `habit-${h.id}`, kind: "habit", title: h.name, ...sl });
    else unplaced.push(h.name);
  }
  proposals.sort((a, b) => a.start - b.start);
  return { proposals, free, unplaced };
}

export const minutesFree = (slots: Slot[]) => Math.round(slots.reduce((a, s) => a + (s.end - s.start), 0) / MIN);
