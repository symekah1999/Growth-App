"use client";

import { replayIntent } from "@/app/(app)/intent-actions";

/**
 * Taps made while offline (ticking a to-do, habit, to-don't or daily point) are kept here,
 * in order, and replayed against the server when the connection comes back.
 */
export type Intent = { id: string; kind: string; fields: Record<string, string>; at: number };

const KEY = "growth-os-intents";
export const INTENTS_EVENT = "growth-os-intents-changed";

export function readIntents(): Intent[] {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function write(list: Intent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(INTENTS_EVENT));
  } catch { /* storage blocked */ }
}

export function queueIntent(kind: string, fields: Record<string, string>) {
  write([...readIntents(), { id: crypto.randomUUID(), kind, fields, at: Date.now() }]);
}

let running = false;
export async function flushIntents() {
  if (running || !navigator.onLine) return 0;
  running = true;
  let sent = 0;
  try {
    for (const it of readIntents()) {
      try {
        const r = await replayIntent(it.kind, it.fields);
        if (!r.ok) break;
      } catch {
        break;
      }
      write(readIntents().filter((x) => x.id !== it.id));
      sent++;
    }
  } finally {
    running = false;
  }
  return sent;
}
