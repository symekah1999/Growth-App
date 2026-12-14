"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Mic, MicOff, RefreshCw, Sparkles } from "lucide-react";
import { flushIntents, INTENTS_EVENT, queueIntent, readIntents } from "@/lib/intents";

type ServerAction = (fd: FormData) => Promise<unknown> | void;

/** A short buzz on phones that support it. */
export function haptic(ms: number | number[] = 10) {
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

const isRedirect = (e: unknown) => String((e as { digest?: string })?.digest ?? "").startsWith("NEXT_REDIRECT");

/** Runs a server action now, or queues it for later when there is no signal. */
async function run(action: ServerAction, fields: Record<string, string>, intent?: string) {
  if (intent && typeof navigator !== "undefined" && !navigator.onLine) {
    queueIntent(intent, fields);
    return "queued" as const;
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  try {
    await action(fd);
  } catch (e) {
    if (isRedirect(e)) throw e; // let Next follow it
    if (intent) { queueIntent(intent, fields); return "queued" as const; }
    throw e;
  }
  return "sent" as const;
}

/**
 * A tap target that flips at once (optimistic), buzzes, and saves in the background.
 * Offline, the tap is queued and sent when the connection returns.
 */
export function Toggle({ action, fields, pressed, on, off, intent, label, className = "" }: {
  action: ServerAction;
  fields: Record<string, string>;
  pressed: boolean;
  on: ReactNode;
  off: ReactNode;
  intent?: string;
  label?: string;
  className?: string;
}) {
  const [local, setLocal] = useState<boolean | null>(null);
  const [, start] = useTransition();
  useEffect(() => setLocal(null), [pressed]);
  const shown = local ?? pressed;
  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-label={label}
      className={className}
      onClick={() => {
        setLocal(!shown);
        haptic(12);
        start(async () => {
          try {
            await run(action, fields, intent);
          } catch (e) {
            if (isRedirect(e)) throw e;
            setLocal(null);
          }
        });
      }}
    >
      {shown ? on : off}
    </button>
  );
}

type SwipeAct = { label: string; tone: "good" | "bad" | "accent"; action: ServerAction; fields: Record<string, string>; intent?: string; confirm?: string };
const TONE = { good: "bg-emerald-600", bad: "bg-red-600", accent: "bg-indigo-600" };

/**
 * Swipe a row right (main action) or left (second action); long-press for a menu with both.
 * Vertical scrolling is left alone.
 */
export function SwipeRow({ children, right, left }: { children: ReactNode; right?: SwipeAct; left?: SwipeAct }) {
  const [dx, setDx] = useState(0);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState<"right" | "left" | null>(null);
  const [, start] = useTransition();
  const g = useRef<{ x: number; y: number; lock: "h" | "v" | null; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const longPressed = useRef(false);
  const [dragging, setDragging] = useState(false);
  const LIMIT = 84;

  const fire = useCallback((side: "right" | "left") => {
    const act = side === "right" ? right : left;
    if (!act) return;
    if (act.confirm && !window.confirm(act.confirm)) return;
    haptic(18);
    setBusy(side);
    start(async () => {
      try { await run(act.action, act.fields, act.intent); } catch (e) { if (isRedirect(e)) throw e; }
      setBusy(null);
    });
  }, [right, left]);

  return (
    <div className="relative overflow-hidden" data-noswipe>
      {right && dx > 0 && <div className={`absolute inset-y-0 left-0 flex items-center px-4 text-xs font-semibold text-white ${TONE[right.tone]}`} style={{ width: Math.max(dx, 0) }}>{dx > LIMIT ? right.label : ""}</div>}
      {left && dx < 0 && <div className={`absolute inset-y-0 right-0 flex items-center justify-end px-4 text-xs font-semibold text-white ${TONE[left.tone]}`} style={{ width: Math.max(-dx, 0) }}>{-dx > LIMIT ? left.label : ""}</div>}
      <div
        className={`relative bg-neutral-900 ${busy ? "opacity-60" : ""}`}
        style={{ transform: `translateX(${dx}px)`, transition: dragging ? "none" : "transform 0.2s ease-out", touchAction: "pan-y" }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          longPressed.current = false;
          g.current = { x: t.clientX, y: t.clientY, lock: null, timer: setTimeout(() => { if (g.current && !g.current.lock && (right || left)) { longPressed.current = true; haptic(20); setMenu(true); } }, 520) };
        }}
        onTouchMove={(e) => {
          const s = g.current;
          if (!s) return;
          const t = e.touches[0];
          const mx = t.clientX - s.x, my = t.clientY - s.y;
          if (!s.lock && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
            s.lock = Math.abs(mx) > Math.abs(my) * 1.3 ? "h" : "v";
            if (s.timer) clearTimeout(s.timer);
          }
          if (s.lock === "h") {
            if (!dragging) setDragging(true);
            const v = mx > 0 ? (right ? mx : mx / 6) : (left ? mx : mx / 6);
            setDx(Math.max(-160, Math.min(160, v)));
          }
        }}
        onTouchEnd={() => {
          const s = g.current;
          if (s?.timer) clearTimeout(s.timer);
          g.current = null;
          setDragging(false);
          if (s?.lock === "h") {
            if (dx > LIMIT && right) fire("right");
            else if (dx < -LIMIT && left) fire("left");
          }
          setDx(0);
        }}
        onContextMenu={(e) => { if (right || left) { e.preventDefault(); } }}
        onClickCapture={(e) => { if (longPressed.current) { longPressed.current = false; e.preventDefault(); e.stopPropagation(); } }}
      >
        {children}
      </div>
      {menu && (
        <div className="fixed inset-0 z-[65] flex items-end" role="dialog" aria-modal="true" aria-label="Quick actions" onClick={() => setMenu(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <div className="sheet-up relative w-full space-y-2 rounded-t-3xl border-t border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            {[right && { side: "right" as const, a: right }, left && { side: "left" as const, a: left }].filter(Boolean).map((x) => x && (
              <button key={x.side} type="button" onClick={() => { setMenu(false); fire(x.side); }} className={`h-12 w-full rounded-xl text-sm font-semibold text-white ${TONE[x.a.tone]}`}>{x.a.label}</button>
            ))}
            <button type="button" onClick={() => setMenu(false)} className="h-12 w-full rounded-xl border border-neutral-700 text-sm text-neutral-300">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Pull down at the top of a page to refresh it. */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const s = useRef<{ y: number; active: boolean } | null>(null);
  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      const el = e.target as Element | null;
      if (window.scrollY > 0 || document.documentElement.dataset.overlay || el?.closest?.("[role='dialog'], textarea, input, select, [data-noswipe]")) { s.current = null; return; }
      s.current = { y: e.touches[0].clientY, active: false };
    };
    const onMove = (e: TouchEvent) => {
      if (!s.current) return;
      const d = e.touches[0].clientY - s.current.y;
      if (d > 0 && window.scrollY <= 0) { s.current.active = true; setPull(Math.min(110, d * 0.5)); }
    };
    const onEnd = () => {
      const st = s.current;
      s.current = null;
      setPull((p) => {
        if (st?.active && p > 64) {
          haptic(15);
          setSpinning(true);
          router.refresh();
          setTimeout(() => setSpinning(false), 900);
        }
        return 0;
      });
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => { window.removeEventListener("touchstart", onStart); window.removeEventListener("touchmove", onMove); window.removeEventListener("touchend", onEnd); };
  }, [router]);
  if (!pull && !spinning) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(3.25rem+env(safe-area-inset-top))] z-40 flex justify-center md:hidden" aria-hidden="true">
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-indigo-300 shadow-lg" style={{ transform: `translateY(${spinning ? 12 : pull / 2}px) rotate(${pull * 3}deg)`, opacity: spinning ? 1 : Math.min(1, pull / 64) }}>
        <RefreshCw size={16} className={spinning ? "animate-spin" : ""} />
      </span>
    </div>
  );
}

/** Offline notice, queued-tap sync, and "new version ready". */
export function AppStatus() {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [update, setUpdate] = useState(false);
  const version = useRef<string | null>(null);

  useEffect(() => {
    const sync = async () => {
      setOnline(navigator.onLine);
      setQueued(readIntents().length);
      if (navigator.onLine && readIntents().length) {
        const n = await flushIntents();
        setQueued(readIntents().length);
        if (n) router.refresh();
      }
    };
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const onQ = () => setQueued(readIntents().length);
    window.addEventListener(INTENTS_EVENT, onQ);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); window.removeEventListener(INTENTS_EVENT, onQ); };
  }, [router]);

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { v } = (await r.json()) as { v: string };
        if (version.current === null) version.current = v;
        else if (v && v !== version.current) setUpdate(true);
      } catch { /* offline */ }
    };
    void check();
    const t = setInterval(check, 5 * 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, []);

  if (online && !queued && !update) return null;
  return (
    <div className="fixed inset-x-0 top-[calc(3rem+env(safe-area-inset-top))] z-[45] flex justify-center px-3 pt-2 md:top-3">
      {update ? (
        <button type="button" onClick={() => window.location.reload()} className="toast-in flex items-center gap-2 rounded-full border border-indigo-500/50 bg-neutral-900/95 px-4 py-2 text-sm text-indigo-100 shadow-xl backdrop-blur">
          <Sparkles size={15} className="text-indigo-300" /> New version ready · tap to refresh
        </button>
      ) : (
        <p className="toast-in flex items-center gap-2 rounded-full border border-amber-700/60 bg-neutral-900/95 px-4 py-2 text-xs text-amber-100 shadow-xl backdrop-blur" role="status">
          <CloudOff size={14} className="text-amber-300" /> {online ? `Syncing ${queued} offline tap${queued === 1 ? "" : "s"}…` : `Offline${queued ? ` · ${queued} tap${queued === 1 ? "" : "s"} waiting to sync` : " · ticks are saved and sent later"}`}
        </p>
      )}
    </div>
  );
}

type Rec = { start(): void; stop(): void; abort(): void; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Speak instead of type. Calls onText with the final words; hidden where the browser can't listen. */
export function VoiceButton({ onText, className = "", autoStart = false }: { onText: (t: string) => void; className?: string; autoStart?: boolean }) {
  const [ok, setOk] = useState(false);
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  const started = useRef(false);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    setOk(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => rec.current?.abort();
  }, []);
  // Opened from the "Voice capture" home-screen shortcut: start listening straight away
  // (some browsers refuse without a tap — then the button just waits, pulsing).
  useEffect(() => {
    if (!ok || !autoStart || started.current) return;
    started.current = true;
    try { toggle(); } catch { setOn(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, autoStart]);
  if (!ok) return null;
  function toggle() {
    if (on) { rec.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = (w.SpeechRecognition || w.webkitSpeechRecognition)!;
    const r = new R();
    r.lang = navigator.language || "en-GB";
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript;
      if (text.trim()) onText(text.trim());
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    haptic(15);
    setOn(true);
    r.start();
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label={on ? "Stop listening" : "Speak instead of typing"} className={`flex shrink-0 items-center justify-center rounded-xl border transition ${on ? "animate-pulse border-red-500 bg-red-500/20 text-red-200" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"} ${className}`}>
      {on ? <MicOff size={17} /> : <Mic size={17} />}
    </button>
  );
}

/** A text box with a microphone: speak and the words are added to it. */
export function VoiceField({ name, placeholder, required, maxLength, className = "", inputClassName = "", autoFocus }: { name: string; placeholder?: string; required?: boolean; maxLength?: number; className?: string; inputClassName?: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1.5 ${className}`}>
      <input ref={ref} name={name} placeholder={placeholder} required={required} maxLength={maxLength} aria-label={placeholder} autoFocus={autoFocus} className={`min-w-0 flex-1 ${inputClassName}`} />
      <VoiceButton className="h-10 w-10" onText={(t) => { if (ref.current) { ref.current.value = ref.current.value ? `${ref.current.value} ${t}` : t; ref.current.focus(); } }} />
    </div>
  );
}
