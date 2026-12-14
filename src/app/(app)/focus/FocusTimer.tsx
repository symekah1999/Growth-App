"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CalendarPlus, Check, Pause, Play, RotateCcw } from "lucide-react";
import { haptic } from "@/components/Mobile";
import { blockFocus, finishFocus } from "./actions";

const KEY = "growthos.focus";
type Saved = { endsAt: number | null; left: number; total: number; task: string };

const read = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};
const write = (s: Saved | null) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {}
};
const fmt = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(sec).padStart(2, "0")}`;
};

/** 90-minute (or your Day agent length) deep-work timer. Survives reloads; keeps the screen awake while running. */
export function FocusTimer({ task: initialTask, minutes, linked }: { task: string; minutes: number; linked: boolean }) {
  const [task, setTask] = useState(initialTask);
  const [len, setLen] = useState(minutes);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(minutes * 60_000);
  const [total, setTotal] = useState(minutes * 60_000);
  const [now, setNow] = useState(Date.now());
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [busy, start] = useTransition();
  const lock = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    const s = read();
    if (s) {
      setTask(s.task || initialTask);
      setTotal(s.total);
      setLen(Math.round(s.total / 60_000));
      if (s.endsAt && s.endsAt > Date.now()) setEndsAt(s.endsAt);
      else if (s.endsAt) { setLeft(0); setDone(true); }
      else setLeft(s.left);
    }
  }, [initialTask]);

  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    const wl = (navigator as unknown as { wakeLock?: { request: (k: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wl?.request("screen").then((l) => (lock.current = l)).catch(() => {});
    return () => {
      clearInterval(t);
      lock.current?.release().catch(() => {});
      lock.current = null;
    };
  }, [endsAt]);

  const remaining = endsAt ? endsAt - now : left;
  useEffect(() => {
    if (endsAt && remaining <= 0) {
      setEndsAt(null);
      setLeft(0);
      setDone(true);
      write({ endsAt: null, left: 0, total, task });
      haptic([40, 60, 40]);
    }
  }, [remaining, endsAt, total, task]);

  const go = () => {
    haptic(15);
    const fresh = !endsAt && left === total;
    const e = Date.now() + (fresh ? len * 60_000 : left);
    if (fresh) setTotal(len * 60_000);
    setEndsAt(e);
    setDone(false);
    write({ endsAt: e, left: 0, total: fresh ? len * 60_000 : total, task });
  };
  const pause = () => {
    haptic(10);
    const l = Math.max(0, (endsAt ?? 0) - Date.now());
    setEndsAt(null);
    setLeft(l);
    write({ endsAt: null, left: l, total, task });
  };
  const reset = () => {
    setEndsAt(null);
    setLeft(len * 60_000);
    setTotal(len * 60_000);
    setDone(false);
    setNote("");
    write(null);
  };

  const pct = total ? Math.min(1, 1 - remaining / total) : 0;
  const R = 110, C = 2 * Math.PI * R;
  const running = !!endsAt;
  const idle = !running && left === total && !done;

  return (
    <div className="flex flex-col items-center pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">Deep work</p>
      {idle ? (
        <input
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="What is the one thing?"
          maxLength={160}
          className="mt-3 w-full rounded-xl border border-neutral-800 bg-neutral-900/60 px-3 py-2.5 text-center text-[16px] text-neutral-100 placeholder:text-neutral-500 focus:border-indigo-500 focus:outline-none"
        />
      ) : (
        <p className="mt-3 text-center text-lg font-medium leading-snug text-neutral-50">{task || "Your one thing"}</p>
      )}

      <div className="relative mt-6 h-64 w-64">
        <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90">
          <circle cx="120" cy="120" r={R} fill="none" stroke="rgb(38 38 38)" strokeWidth="10" />
          <circle cx="120" cy="120" r={R} fill="none" stroke={done ? "rgb(52 211 153)" : "rgb(129 140 248)"} strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} className="transition-[stroke-dashoffset] duration-500" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl font-semibold tabular-nums text-neutral-50">{done ? "Done" : fmt(remaining)}</span>
          <span className="mt-1 text-xs text-neutral-500">{done ? "Well done. Take a real break." : running ? "Stay with it" : idle ? `${len} minutes` : "Paused"}</span>
        </div>
      </div>

      {idle && (
        <div className="mt-4 flex gap-1.5">
          {[25, 50, 90].map((m) => (
            <button key={m} type="button" onClick={() => { setLen(m); setLeft(m * 60_000); setTotal(m * 60_000); }} className={`min-h-9 rounded-lg border px-3 text-xs ${len === m ? "border-indigo-500 bg-indigo-500/15 text-indigo-200" : "border-neutral-700 text-neutral-400"}`}>
              {m} min
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 flex w-full flex-wrap justify-center gap-2">
        {done ? (
          <>
            <button type="button" disabled={busy} onClick={() => start(async () => { setNote(await finishFocus()); })} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-medium text-white disabled:opacity-60">
              <Check size={16} /> Log this block
            </button>
            <button type="button" onClick={reset} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-neutral-700 px-4 text-sm text-neutral-200">
              <RotateCcw size={15} /> New block
            </button>
          </>
        ) : running ? (
          <button type="button" onClick={pause} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-neutral-700 px-6 text-sm text-neutral-100">
            <Pause size={16} /> Pause
          </button>
        ) : (
          <button type="button" onClick={go} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white">
            <Play size={16} /> {idle ? "Start" : "Resume"}
          </button>
        )}
        {!idle && !done && (
          <button type="button" onClick={reset} className="inline-flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm text-neutral-500">
            <RotateCcw size={15} /> Reset
          </button>
        )}
        {linked && !done && (
          <button
            type="button"
            disabled={busy}
            onClick={() => start(async () => { setNote(await blockFocus(task || "Focus", Math.round((running ? remaining : idle ? len * 60_000 : left) / 60_000))); })}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-indigo-800/60 px-4 text-sm text-indigo-200 disabled:opacity-60"
          >
            <CalendarPlus size={15} /> Block on calendar
          </button>
        )}
      </div>
      {note && <p className="mt-3 text-sm text-neutral-400">{note}</p>}
    </div>
  );
}
