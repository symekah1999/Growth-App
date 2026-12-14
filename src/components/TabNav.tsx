"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, BarChart3, BookOpen, CalendarCheck, CalendarDays, ClipboardCheck, Compass, Crown,
  Eye, Flag, Gem, Plus, History, Settings2, CheckCheck, CalendarRange, LineChart, Lightbulb, Shield, Flame, Users, LifeBuoy, Scale, Mountain, Gauge, LayoutGrid, ListChecks, Map as MapIcon, PawPrint, ScrollText, Sparkles, Sun, Target, X,
} from "lucide-react";

const ICONS = {
  today: Sun, rules: ListChecks, keepup: CalendarCheck, plan: ScrollText, review: ClipboardCheck,
  scorecard: Gauge, proverbs: BookOpen, pillars: Crown, wild: PawPrint, guide: Compass, recap: BarChart3,
  vision: Eye, goals: Target, quarters: MapIcon, bucket: Sparkles, checkins: CalendarDays, flag: Flag, live: Gem, shield: Shield, flame: Flame, users: Users, lifebuoy: LifeBuoy, scale: Scale, mountain: Mountain, hub: LayoutGrid, add: Plus, history: History, manage: Settings2, done: CheckCheck, month: CalendarRange, insights: LineChart, ideas: Lightbulb,
} as const;

export type TabIcon = keyof typeof ICONS;
export type TabItem = { key: string; label: string; href: string; icon: TabIcon; hint?: string; group?: string; accent?: boolean };

/**
 * Sticky section bar: icon chips that scroll sideways on phones (the active one is
 * kept in view), an "All" sheet listing every section with a one-line hint, and a
 * line under the bar saying where you are.
 */
const SWIPE_KEY = "tabswipe";
const NO_SWIPE = "[data-noswipe], input, textarea, select, [contenteditable='true'], .overflow-x-auto, table, [role='dialog']";

export function TabNav({ tabs, active }: { tabs: TabItem[]; active: string }) {
  const router = useRouter();
  const barRef = useRef<HTMLDivElement>(null);
  const [showHint, setShowHint] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: false });
  const current = tabs.find((t) => t.key === active) ?? tabs[0];
  const [glider, setGlider] = useState<{ x: number; w: number; moving: boolean } | null>(null);
  const sig = tabs.map((t) => t.key).join("|");

  // Glowing glider: slides from the tab you were on to the one you picked (remembered across
  // page loads, so it moves even when the new tab is a new page).
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const el = row.querySelector<HTMLElement>("[data-active='true']");
      return el ? { x: el.offsetLeft, w: el.offsetWidth } : null;
    };
    const next = measure();
    if (!next) return;
    let prev: { x: number; w: number } | null = null;
    try { prev = JSON.parse(sessionStorage.getItem(`glider:${sig}`) ?? "null"); } catch { /* ignore */ }
    try { sessionStorage.setItem(`glider:${sig}`, JSON.stringify(next)); } catch { /* ignore */ }
    let raf = 0;
    if (prev && (prev.x !== next.x || prev.w !== next.w)) {
      setGlider({ ...prev, moving: false });
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => setGlider({ ...next, moving: true })); });
    } else setGlider({ ...next, moving: false });
    const onResize = () => { const m = measure(); if (m) setGlider({ ...m, moving: false }); };
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); };
  }, [active, sig]);

  // A beam runs along the bar each time the tab changes.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    bar.classList.remove("tab-beam");
    void bar.offsetWidth;
    bar.classList.add("tab-beam");
    const t = setTimeout(() => bar.classList.remove("tab-beam"), 900);
    return () => clearTimeout(t);
  }, [active]);

  const markDirection = (key: string) => {
    const from = tabs.filter((t) => !t.accent).findIndex((t) => t.key === active);
    const to = tabs.filter((t) => !t.accent).findIndex((t) => t.key === key);
    if (from < 0 || to < 0 || from === to) return;
    try { sessionStorage.setItem(SWIPE_KEY, to > from ? "next" : "prev"); } catch { /* ignore */ }
  };

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const el = row.querySelector<HTMLElement>("[data-active='true']");
    if (el) row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    const update = () => setEdges({ left: row.scrollLeft > 4, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4 });
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { row.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Swipe left / right anywhere on the page (phones) to move to the next / previous tab.
  const list = tabs.filter((t) => !t.accent);
  const idx = list.findIndex((t) => t.key === current.key);
  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const el = e.target as Element | null;
      if (e.touches.length !== 1 || open || document.documentElement.dataset.overlay || el?.closest?.(NO_SWIPE)) { start = null; return; }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const quick = Date.now() - start.t < 700;
      start = null;
      if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      const target = dx < 0 ? list[idx + 1] : list[idx - 1];
      if (!target) return;
      try { sessionStorage.setItem(SWIPE_KEY, dx < 0 ? "next" : "prev"); } catch { /* ignore */ }
      router.push(target.href, { scroll: false });
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => { window.removeEventListener("touchstart", onStart); window.removeEventListener("touchend", onEnd); };
  }, [list, idx, open, router]);

  // Slide the new tab's content in from the side it came from.
  useEffect(() => {
    let dir: string | null = null;
    try { dir = sessionStorage.getItem(SWIPE_KEY); sessionStorage.removeItem(SWIPE_KEY); } catch { /* ignore */ }
    const bar = barRef.current;
    if (!dir || !bar?.parentElement) return;
    const cls = dir === "next" ? "slide-in-right" : "slide-in-left";
    const kids = Array.from(bar.parentElement.children).slice(Array.from(bar.parentElement.children).indexOf(bar) + 1) as HTMLElement[];
    kids.forEach((k) => k.classList.add(cls));
    const top = bar.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top - 8) });
    const t = setTimeout(() => kids.forEach((k) => k.classList.remove(cls)), 400);
    return () => clearTimeout(t);
  }, [active]);

  // Show "swipe between tabs" the first few times on a touch screen.
  useEffect(() => {
    try {
      if (!window.matchMedia("(pointer: coarse)").matches || list.length < 2) return;
      const n = Number(localStorage.getItem("tabswipe-hint") ?? 0);
      if (n < 3) { setShowHint(true); localStorage.setItem("tabswipe-hint", String(n + 1)); }
    } catch { /* ignore */ }
  }, [list.length]);

  const groups = Array.from(new Set(tabs.map((t) => t.group ?? "")));

  return (
    <>
      <div ref={barRef} className="tabbar-sticky -mx-4 mb-4 border-b border-neutral-800/70 bg-neutral-950/85 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <nav ref={rowRef} aria-label="Sections" className="relative flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {glider && <span aria-hidden="true" className={`tab-glider ${glider.moving ? "moving" : ""}`} style={{ width: glider.w, transform: `translateX(${glider.x}px)` }} />}
              {tabs.map((t) => {
                const Icon = ICONS[t.icon];
                const on = t.key === current.key;
                return (
                  <Link
                    key={t.key}
                    href={t.href}
                    data-active={on}
                    aria-current={on ? "page" : undefined}
                    onClick={() => markDirection(t.key)}
                    className={`relative z-[1] flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                      on
                        ? glider ? "text-white" : "bg-indigo-600 text-white shadow-sm shadow-indigo-950/50"
                        : t.accent
                          ? "text-amber-300 hover:bg-neutral-800"
                          : "text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                    }`}
                  >
                    <Icon size={14} className="shrink-0" />
                    {t.label}
                  </Link>
                );
              })}
            </nav>
            {edges.left && <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-neutral-950 to-transparent" />}
            {edges.right && <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-neutral-950 to-transparent" />}
          </div>
          {tabs.length > 5 && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="All sections"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-neutral-800 px-3 text-xs font-medium text-neutral-300 hover:bg-neutral-800"
            >
              <LayoutGrid size={14} /> All
            </button>
          )}
        </div>
      </div>

      {showHint && (
        <p className="-mt-2 mb-3 flex items-center justify-center gap-2 text-[11px] text-neutral-500" aria-hidden="true">
          <ArrowLeft size={12} /> Swipe to move between tabs <ArrowRight size={12} />
        </p>
      )}
      {current.hint && (
        <p className="-mt-1 mb-4 flex items-baseline gap-2 text-xs text-neutral-500">
          <span className="shrink-0 whitespace-nowrap font-semibold uppercase tracking-wide text-indigo-300">{current.label}</span>
          <span className="text-neutral-700">·</span>
          <span className="min-w-0">{current.hint}</span>
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="All sections">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-neutral-100">Jump to a section</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800"><X size={18} /></button>
            </div>
            {groups.map((g) => (
              <div key={g || "all"} className="mb-3 last:mb-0">
                {g && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{g}</p>}
                <div className="grid gap-1.5">
                  {tabs.filter((t) => (t.group ?? "") === g).map((t) => {
                    const Icon = ICONS[t.icon];
                    const on = t.key === current.key;
                    return (
                      <Link
                        key={t.key}
                        href={t.href}
                        onClick={() => { markDirection(t.key); setOpen(false); }}
                        className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${on ? "border-indigo-500/60 bg-indigo-600/15" : "border-neutral-800 hover:bg-neutral-800/60"}`}
                      >
                        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${on ? "bg-indigo-600 text-white" : "bg-neutral-800 text-neutral-300"}`}><Icon size={15} /></span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-neutral-100">{t.label}</span>
                          {t.hint && <span className="block text-xs leading-snug text-neutral-500">{t.hint}</span>}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** Previous / next section links shown at the bottom of a tab. */
export function TabFooter({ tabs, active }: { tabs: TabItem[]; active: string }) {
  const list = tabs.filter((t) => !t.accent);
  const i = list.findIndex((t) => t.key === active);
  if (i < 0) return null;
  const prev = list[i - 1];
  const next = list[i + 1];
  return (
    <div className="mb-12 mt-6 grid grid-cols-2 gap-2 border-t md:mb-0 border-neutral-800/70 pt-4">
      {prev ? (
        <Link href={prev.href} onClick={() => { try { sessionStorage.setItem(SWIPE_KEY, "prev"); } catch { /* ignore */ } }} className="flex min-h-12 items-center gap-2 rounded-xl border border-neutral-800 px-3 py-2 hover:bg-neutral-800/60">
          <ArrowLeft size={16} className="shrink-0 text-neutral-500" />
          <span className="min-w-0"><span className="block text-[11px] text-neutral-500">Previous</span><span className="block truncate text-sm font-medium text-neutral-200">{prev.label}</span></span>
        </Link>
      ) : <span />}
      {next ? (
        <Link href={next.href} onClick={() => { try { sessionStorage.setItem(SWIPE_KEY, "next"); } catch { /* ignore */ } }} className="flex min-h-12 items-center justify-end gap-2 rounded-xl border border-neutral-800 px-3 py-2 text-right hover:bg-neutral-800/60">
          <span className="min-w-0"><span className="block text-[11px] text-neutral-500">Next</span><span className="block truncate text-sm font-medium text-neutral-200">{next.label}</span></span>
          <ArrowRight size={16} className="shrink-0 text-neutral-500" />
        </Link>
      ) : <span />}
    </div>
  );
}

export type HubTile = TabItem & { status?: string; tone?: "done" | "todo" | "alert" | "idle"; wide?: boolean };

const TONE = {
  done: "bg-emerald-400",
  todo: "bg-indigo-400 animate-pulse",
  alert: "bg-amber-400 animate-pulse",
  idle: "bg-neutral-600",
} as const;

/** Section overview: one tile per tab, with a live status line, instead of a long first page. */
export function TabHub({ tiles, intro }: { tiles: HubTile[]; intro?: React.ReactNode }) {
  return (
    <div className="space-y-3">
      {intro}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {[...tiles.filter((t) => t.wide), ...tiles.filter((t) => !t.wide)].map((t) => {
          const Icon = ICONS[t.icon];
          return (
            <Link
              key={t.key}
              href={t.href}
              className={`sci-card group relative flex min-h-[7.5rem] flex-col justify-between overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3.5 transition hover:border-indigo-500/50 hover:bg-neutral-900 active:scale-[0.99] ${t.wide ? "col-span-2" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-200 group-hover:bg-indigo-500/25"><Icon size={18} /></span>
                {t.tone && <span className={`mt-1 h-2 w-2 rounded-full ${TONE[t.tone]}`} aria-hidden="true" />}
              </div>
              <div className="mt-3 min-w-0">
                <p className="text-sm font-semibold text-neutral-50">{t.label}</p>
                {t.status ? <p className="mt-0.5 line-clamp-2 text-xs text-neutral-400">{t.status}</p> : t.hint && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{t.hint}</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
