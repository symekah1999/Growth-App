import { and, eq } from "drizzle-orm";
import type Anthropic from "@anthropic-ai/sdk";
import { db } from "@/db";
import { todos } from "@/db/schema";
import { nairobiToday } from "@/lib/challenge";
import { addDaysISO } from "@/lib/utils";
import { at, createEvent, deleteEvent, getAccount, hhmm, listEvents, moveEvent, settingsOf, type Account, type CalEvent } from "@/lib/google";
import { freeSlots, planDay } from "@/lib/planner";
import { logActivityFor, planInput, scheduleTodoBlock } from "@/lib/agent";

/**
 * Calendar tools for the assistant (the Day agent in chat). Times are Nairobi wall-clock.
 * Kept apart from tools.ts and merged in by the Gemini backend.
 */

type ToolDef = Anthropic.Tool;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** "today", "tomorrow", a weekday name or YYYY-MM-DD → YYYY-MM-DD (Nairobi). */
function resolveDay(v: unknown): string {
  const today = nairobiToday();
  const s = String(v ?? "").trim().toLowerCase();
  if (!s || s === "today") return today;
  if (s === "tomorrow") return addDaysISO(today, 1);
  if (s === "yesterday") return addDaysISO(today, -1);
  if (ISO.test(s)) return s;
  const names = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const i = names.findIndex((n) => n.startsWith(s.slice(0, 3)));
  if (i >= 0) {
    const dow = new Date(today + "T00:00:00Z").getUTCDay();
    return addDaysISO(today, ((i - dow + 7) % 7) || 7);
  }
  return today;
}
const pad = (t: string) => (t.length === 4 ? `0${t}` : t);
const show = (e: CalEvent) => ({ id: e.id, title: e.title, day: e.day, time: e.allDay ? "all day" : `${hhmm(e.start)}-${hhmm(e.end)}`, from_growth_os: !!e.mine });

async function acct(userId: string): Promise<Account> {
  const a = await getAccount(userId);
  if (!a || a === "missing") throw new Error("Google Calendar is not connected. Ask the user to open Day agent (/agent) and press Connect.");
  return a;
}

async function findEvent(a: Account, query: string, day?: string) {
  const from = day ?? addDaysISO(nairobiToday(), -1);
  const evs = await listEvents(a, at(from, "00:00"), at(addDaysISO(from, day ? 1 : 15), "00:00"));
  const q = query.trim().toLowerCase();
  const hits = evs.filter((e) => e.id === query || e.title.toLowerCase().includes(q));
  if (hits.length === 1) return { event: hits[0] };
  if (!hits.length) return { error: `No event matching "${query}"${day ? ` on ${day}` : " in the next two weeks"}.` };
  return { error: `Several events match "${query}": ${hits.slice(0, 8).map((e) => `${e.title} (${e.day} ${hhmm(e.start)})`).join("; ")}. Ask which one.` };
}

const DEFS: { tool: ToolDef; run: (userId: string, input: Record<string, unknown>) => Promise<unknown> }[] = [
  {
    tool: {
      name: "get_calendar",
      description: "Read the user's Google Calendar for a day (or several days): events with times and the free gaps inside their working hours. Use for 'what's on today', 'am I free at 3', 'what's my afternoon/week'.",
      input_schema: { type: "object", properties: { day: { type: "string", description: "today, tomorrow, a weekday name, or YYYY-MM-DD" }, days: { type: "number", description: "How many days from that day, 1 to 7. Default 1." } } },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const day = resolveDay(input.day);
      const n = Math.min(7, Math.max(1, Math.round(Number(input.days) || 1)));
      const evs = await listEvents(a, at(day, "00:00"), at(addDaysISO(day, n), "00:00"));
      const s = settingsOf(a);
      return Array.from({ length: n }, (_, i) => {
        const d = addDaysISO(day, i);
        const de = evs.filter((e) => e.day === d);
        return { day: d, events: de.map(show), free: freeSlots(de, d, s).map((x) => `${hhmm(x.start)}-${hhmm(x.end)}`) };
      });
    },
  },
  {
    tool: {
      name: "create_calendar_event",
      description: "Add an event to the user's Google Calendar. Use for 'add call Mum tomorrow 7pm', 'block 2 hours for ACCA on Saturday at 9'.",
      input_schema: { type: "object", properties: { title: { type: "string" }, day: { type: "string", description: "today, tomorrow, weekday or YYYY-MM-DD" }, start: { type: "string", description: "24-hour HH:MM, Nairobi time" }, minutes: { type: "number", description: "Length in minutes, default 30" } }, required: ["title", "start"] },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const start = pad(String(input.start ?? ""));
      if (!HM.test(start)) return { error: "start must be HH:MM (24-hour)." };
      const day = resolveDay(input.day);
      const minutes = Math.min(600, Math.max(5, Math.round(Number(input.minutes) || 30)));
      const s0 = at(day, start);
      const ev = await createEvent(a, { title: String(input.title).slice(0, 200), start: s0, end: s0 + minutes * 60_000, kind: "event" });
      return { created: show(ev) };
    },
  },
  {
    tool: {
      name: "move_calendar_event",
      description: "Move (reschedule) an event on the user's calendar to a new day/time, optionally changing its length. Find it by part of its title.",
      input_schema: { type: "object", properties: { query: { type: "string", description: "Part of the event title, or its id" }, from_day: { type: "string", description: "Day it is on now, if known" }, day: { type: "string", description: "New day; default same day" }, start: { type: "string", description: "New start HH:MM" }, minutes: { type: "number", description: "New length; default keep" } }, required: ["query", "start"] },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const f = await findEvent(a, String(input.query ?? ""), input.from_day ? resolveDay(input.from_day) : undefined);
      if ("error" in f) return f;
      const start = pad(String(input.start ?? ""));
      if (!HM.test(start)) return { error: "start must be HH:MM (24-hour)." };
      const day = input.day ? resolveDay(input.day) : f.event.day;
      const len = input.minutes ? Math.round(Number(input.minutes)) * 60_000 : f.event.end - f.event.start;
      const s0 = at(day, start);
      const ev = await moveEvent(a, f.event.id, s0, s0 + len);
      return { moved: show(ev) };
    },
  },
  {
    tool: {
      name: "delete_calendar_event",
      description: "Delete an event from the user's calendar. Confirm with the user first unless they clearly asked to delete it.",
      input_schema: { type: "object", properties: { query: { type: "string" }, day: { type: "string" } }, required: ["query"] },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const f = await findEvent(a, String(input.query ?? ""), input.day ? resolveDay(input.day) : undefined);
      if ("error" in f) return f;
      await deleteEvent(a, f.event.id);
      return { deleted: show(f.event) };
    },
  },
  {
    tool: {
      name: "schedule_todo",
      description: "Put one of the user's to-dos on the calendar: at a given day/time, or in the first free slot if no time is given.",
      input_schema: { type: "object", properties: { todo: { type: "string", description: "Part of the to-do title" }, day: { type: "string" }, start: { type: "string", description: "HH:MM; omit for the first free slot" }, minutes: { type: "number" } }, required: ["todo"] },
    },
    run: async (userId, input) => {
      const rows = await db.select().from(todos).where(and(eq(todos.userId, userId), eq(todos.done, false)));
      const q = String(input.todo ?? "").toLowerCase();
      const hits = rows.filter((t) => t.title.toLowerCase().includes(q));
      if (hits.length !== 1) return { error: hits.length ? `Several to-dos match: ${hits.map((t) => t.title).join("; ")}` : `No open to-do matches "${input.todo}". Open to-dos: ${rows.slice(0, 15).map((t) => t.title).join("; ") || "none"}` };
      const day = input.day ? resolveDay(input.day) : undefined;
      const start = input.start ? pad(String(input.start)) : "";
      if (start && !HM.test(start)) return { error: "start must be HH:MM." };
      const ev = await scheduleTodoBlock(userId, hits[0].id, { day, start: start ? at(day ?? nairobiToday(), start) : undefined, minutes: input.minutes ? Math.round(Number(input.minutes)) : undefined });
      return { scheduled: show(ev) };
    },
  },
  {
    tool: {
      name: "plan_day",
      description: "Suggest a plan for a day: free time filled with a deep-work block for the decisive task, open to-dos and unfinished habits. Returns suggestions only; to put them on the calendar, call create_calendar_event / schedule_todo for the ones the user agrees to, or point them to the Day agent page (/agent) to tick and apply them.",
      input_schema: { type: "object", properties: { day: { type: "string" } } },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const day = resolveDay(input.day);
      const evs = await listEvents(a, at(day, "00:00"), at(addDaysISO(day, 1), "00:00"));
      const { proposals, unplaced } = planDay(evs, day, settingsOf(a), await planInput(userId, day));
      return { day, existing: evs.map(show), suggestions: proposals.map((p) => ({ kind: p.kind, title: p.title, time: `${hhmm(p.start)}-${hhmm(p.end)}` })), did_not_fit: unplaced };
    },
  },
  {
    tool: {
      name: "log_activity",
      description: "Record whether a calendar event actually happened: done, partly or skipped, with an optional note. A done to-do block also ticks the to-do.",
      input_schema: { type: "object", properties: { query: { type: "string" }, day: { type: "string", description: "Default today" }, status: { type: "string", enum: ["done", "partly", "skipped"] }, note: { type: "string" } }, required: ["query", "status"] },
    },
    run: async (userId, input) => {
      const a = await acct(userId);
      const day = resolveDay(input.day);
      const f = await findEvent(a, String(input.query ?? ""), day);
      if ("error" in f) return f;
      const status = String(input.status);
      if (!["done", "partly", "skipped"].includes(status)) return { error: "status must be done, partly or skipped" };
      await logActivityFor(userId, { ...f.event, day }, status, String(input.note ?? "").slice(0, 500));
      return { logged: { ...show(f.event), status } };
    },
  },
];

export const CAL_TOOLS: ToolDef[] = DEFS.map((d) => d.tool);
export const CAL_TOOL_NAMES = new Set(CAL_TOOLS.map((t) => t.name));

export async function executeCalendarTool(name: string, input: Record<string, unknown>, userId: string): Promise<unknown> {
  const d = DEFS.find((x) => x.tool.name === name);
  if (!d) return { error: `Unknown tool: ${name}` };
  if (!process.env.GOOGLE_CLIENT_ID) return { error: "Google Calendar isn't set up in this app yet (the owner needs to add Google keys in Vercel and connect on the Day agent page)." };
  try {
    return await d.run(userId, input);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Calendar request failed." };
  }
}

export const CALENDAR_PROMPT = `

Calendar (Day agent): you can read and change the user's Google Calendar with get_calendar, create_calendar_event, move_calendar_event, delete_calendar_event, schedule_todo, plan_day and log_activity. All times are Nairobi time (UTC+3), 24-hour HH:MM. For "plan my day", call plan_day, present the suggestions briefly, and add only the ones the user agrees to (or point them to the Day agent page at /agent to tick and apply). Confirm before deleting events. To-dos: add with create_todo (dueDate as YYYY-MM-DD, Nairobi), put on the calendar with schedule_todo, and cross out with complete_todo (this also marks its calendar block done; pass done=false to undo). After changing the calendar, say exactly what changed (title, day, time).`;
