"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, GalleryHorizontalEnd, X } from "lucide-react";

export type Slide = { key: string; eyebrow?: string; title: string; body: ReactNode };

const store = {
  get(k: string) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/**
 * "Read as slides": a button that opens a full-screen deck, one card at a time.
 * Swipe, arrow keys or the big buttons move through it; it remembers where you stopped.
 */
export function SlideDeck({ id, title, slides, label, start, className = "" }: { id: string; title: string; slides: Slide[]; label?: string; start?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;

  const go = useCallback((to: number) => {
    setI((cur) => {
      const next = Math.max(0, Math.min(n - 1, to));
      setDir(next >= cur ? 1 : -1);
      store.set(`deck:${id}`, String(next));
      return next;
    });
  }, [id, n]);

  const openAt = (at?: number) => {
    const saved = Number(store.get(`deck:${id}`));
    setI(at ?? (start !== undefined ? start : Number.isFinite(saved) && saved > 0 && saved < n ? saved : 0));
    setDir(1);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.overlay = "1";
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "ArrowRight" || e.key === "PageDown") go(i + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.overlay;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, i, go]);

  if (!n) return null;
  const s = slides[i];
  const last = i === n - 1;

  return (
    <>
      <button
        type="button"
        onClick={() => openAt()}
        className={`inline-flex min-h-10 items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/10 px-3.5 text-sm font-medium text-indigo-100 hover:bg-indigo-500/20 ${className}`}
      >
        <GalleryHorizontalEnd size={15} /> {label ?? "Read as slides"} <span className="text-xs text-indigo-300/80">{n}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-neutral-950"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const t = touch.current;
            touch.current = null;
            if (!t) return;
            const dx = e.changedTouches[0].clientX - t.x;
            const dy = e.changedTouches[0].clientY - t.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? i + 1 : i - 1);
          }}
        >
          <div className="flex items-center gap-3 border-b border-neutral-800/80 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-neutral-100">{title}</p>
              <p className="text-xs tabular-nums text-neutral-500">{i + 1} of {n}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close slides" className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-800"><X size={20} /></button>
          </div>
          <div className="h-1 bg-neutral-900"><div className="h-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 transition-[width] duration-300" style={{ width: `${((i + 1) / n) * 100}%` }} /></div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div key={s.key} className={`mx-auto flex min-h-full w-full max-w-xl flex-col justify-center px-5 py-8 ${dir === 1 ? "slide-in-right" : "slide-in-left"}`}>
              {s.eyebrow && <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">{s.eyebrow}</p>}
              <h2 className="mt-2 text-2xl font-semibold leading-tight text-neutral-50 sm:text-3xl">{s.title}</h2>
              <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-neutral-300">{s.body}</div>
            </div>
          </div>

          {n <= 30 && (
            <div className="flex flex-wrap justify-center gap-1.5 px-4 pb-2" aria-hidden="true">
              {slides.map((x, j) => <span key={x.key} className={`h-1.5 rounded-full transition-all ${j === i ? "w-5 bg-indigo-400" : "w-1.5 bg-neutral-700"}`} />)}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 border-t border-neutral-800/80 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-neutral-800 text-sm text-neutral-300 disabled:opacity-30"><ArrowLeft size={16} /> Back</button>
            {last ? (
              <button type="button" onClick={() => { store.set(`deck:${id}`, "0"); setOpen(false); }} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white">Done</button>
            ) : (
              <button type="button" onClick={() => go(i + 1)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white">Next <ArrowRight size={16} /></button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * A row of cards you swipe sideways (scroll-snap), with dots and, on larger screens, arrows.
 * `size` sets the card width: "lg" one card at a time on phones, "md" about one and a half.
 */
export function Carousel({ children, size = "md", label }: { children: ReactNode; size?: "md" | "lg"; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const items = Children.toArray(children);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      let best = 0;
      let dist = Infinity;
      kids.forEach((k, j) => { const d = Math.abs(k.offsetLeft - el.offsetLeft - el.scrollLeft); if (d < dist) { dist = d; best = j; } });
      setAt(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = (j: number) => {
    const el = ref.current;
    const kid = el?.children[Math.max(0, Math.min(items.length - 1, j))] as HTMLElement | undefined;
    if (el && kid) el.scrollTo({ left: kid.offsetLeft - el.offsetLeft, behavior: "smooth" });
  };

  const w = size === "lg" ? "w-[88%] sm:w-[48%]" : "w-[78%] sm:w-[44%] lg:w-[31%]";
  return (
    <div className="relative" data-noswipe>
      <div ref={ref} role="region" aria-label={label} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {items.map((c, j) => <div key={j} className={`${w} shrink-0 snap-start [&>*]:h-full`}>{c}</div>)}
      </div>
      {items.length > 1 && (
        <div className="mt-2 flex items-center justify-center gap-3">
          <button type="button" onClick={() => scrollTo(at - 1)} aria-label="Previous" className="hidden h-8 w-8 items-center justify-center rounded-full border border-neutral-800 text-neutral-400 hover:bg-neutral-800 disabled:opacity-30 sm:flex" disabled={at === 0}><ChevronLeft size={16} /></button>
          <div className="flex gap-1.5">
            {items.map((_, j) => <button key={j} type="button" onClick={() => scrollTo(j)} aria-label={`Card ${j + 1}`} className={`h-1.5 rounded-full transition-all ${j === at ? "w-4 bg-indigo-400" : "w-1.5 bg-neutral-700"}`} />)}
          </div>
          <button type="button" onClick={() => scrollTo(at + 1)} aria-label="Next" className="hidden h-8 w-8 items-center justify-center rounded-full border border-neutral-800 text-neutral-400 hover:bg-neutral-800 disabled:opacity-30 sm:flex" disabled={at >= items.length - 1}><ChevronRight size={16} /></button>
        </div>
      )}
    </div>
  );
}

/** A one-line section title used instead of the big photo header once you are inside a tab. */
export function SectionTitle({ title, meta, href }: { title: string; meta?: string; href: string }) {
  return (
    <div className="mb-1 hidden items-baseline justify-between gap-3 pt-1 md:flex">
      <a href={href} className="truncate text-lg font-semibold text-neutral-50 hover:text-indigo-200">{title}</a>
      {meta && <span className="shrink-0 text-xs tabular-nums text-neutral-500">{meta}</span>}
    </div>
  );
}

export type Segment = { key: string; label: string; badge?: string; done?: boolean; content: ReactNode };

/**
 * One card, several lists: a segmented switcher shows one list at a time instead of stacking
 * them. Opens on the first list that still has something to do, and remembers your choice.
 */
export function Segments({ id, items, title, link }: { id: string; items: Segment[]; title?: string; link?: ReactNode }) {
  const firstOpen = items.find((s) => !s.done)?.key ?? items[0]?.key;
  const [cur, setCur] = useState(firstOpen);
  useEffect(() => {
    const saved = store.get(`seg:${id}`);
    if (saved && items.some((s) => s.key === saved)) setCur(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const pick = (k: string) => { setCur(k); store.set(`seg:${id}`, k); };
  const active = items.find((s) => s.key === cur) ?? items[0];
  if (!active) return null;
  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50">
      {(title || link) && (
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          {title && <h2 className="text-sm font-semibold text-neutral-100">{title}</h2>}
          {link}
        </div>
      )}
      <div role="tablist" aria-label={title ?? "Lists"} className="m-2 grid gap-1 rounded-xl bg-neutral-950/70 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((s) => {
          const on = s.key === active.key;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => pick(s.key)}
              className={`flex min-h-10 min-w-0 flex-col items-center justify-center rounded-lg px-1 text-[11px] font-medium leading-tight transition sm:flex-row sm:gap-1.5 sm:text-xs ${on ? "bg-neutral-800 text-neutral-50 shadow-sm" : "text-neutral-500 hover:text-neutral-200"}`}
            >
              <span className="truncate">{s.label}</span>
              {s.badge && <span className={`tabular-nums ${s.done ? "text-emerald-400" : on ? "text-indigo-300" : "text-neutral-600"}`}>{s.done ? "✓" : s.badge}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" key={active.key} className="slide-in-right px-2 pb-2">{active.content}</div>
    </section>
  );
}
