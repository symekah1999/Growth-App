import type { ReactNode } from "react";

/** Obsidian, gold and ember: the SHADAYU look, layered on the app's dark theme. */
export const GOLD = "text-[#E9C46A]";

export function Panel({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`scroll-mt-24 rounded-xl border border-[#D4A548]/25 bg-[#15161C] p-4 sm:p-5 ${className}`}>{children}</section>;
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3">
      <h2 className="font-serif text-sm font-bold uppercase tracking-[0.18em] text-[#E9C46A]">{children}</h2>
      {sub && <p className="mt-1 text-xs leading-relaxed text-[#9C8F74]">{sub}</p>}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#9C8F74]">{children}</p>;
}

export function Quote({ children }: { children: ReactNode }) {
  return <blockquote className="border-l-2 border-[#E0622A]/70 pl-3 font-serif text-[15px] italic leading-relaxed text-[#EDE6D6]">{children}</blockquote>;
}

export function GoldButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <button type="submit" className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#D4A548] px-4 text-sm font-semibold text-[#0E0F13] hover:bg-[#E9C46A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E9C46A] ${className}`}>
      {children}
    </button>
  );
}

export function GhostButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <button type="submit" className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#D4A548]/40 px-3 text-xs font-medium text-[#E9C46A] hover:bg-[#D4A548]/10 ${className}`}>
      {children}
    </button>
  );
}

export const field = "mt-1 w-full rounded-lg border border-neutral-800 bg-[#0E0F13] px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-[#D4A548]/70 focus:outline-none";

export function Saved({ children = "Saved ✓" }: { children?: ReactNode }) {
  return <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300" role="status">{children}</p>;
}
