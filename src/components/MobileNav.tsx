"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Home, Layers, Library, Menu, Search, Sprout, X, Zap } from "lucide-react";
import { Nav } from "@/components/nav";
import { OPEN_PALETTE_EVENT } from "@/components/CommandPalette";
import { DensityToggle } from "@/components/DensityToggle";
import { MotionToggle } from "@/components/MotionToggle";
import { NAV_SECTIONS, ROOTS, locate } from "@/components/nav-data";

const BAR = [
  { key: "today", href: "/today", label: "Today", icon: Home },
  { key: "programs", href: "/programs", label: "Programs", icon: Layers },
  { key: "capture", href: "/capture", label: "Capture", icon: Zap },
  { key: "library", href: "/library", label: "Library", icon: Library },
];

export function MobileNav({ email, signOutSlot }: { email: string; signOutSlot: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { home, page } = locate(pathname);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);

  const isRoot = ROOTS.has(pathname);
  const title = isRoot ? (home?.key === "today" ? "Growth OS" : home?.label ?? "Growth OS") : page?.label ?? home?.label ?? "Growth OS";
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push(home?.href ?? "/today");
  };
  const barKey = pathname === "/capture" ? "capture" : home?.key === "today" || home?.key === "programs" || home?.key === "library" ? home.key : "more";

  return (
    <div className="contents md:hidden">
      <header className="sticky top-0 md:hidden z-30 flex h-[calc(3rem+env(safe-area-inset-top))] items-center gap-2 border-b border-neutral-800/80 bg-neutral-950/90 px-2 pt-[env(safe-area-inset-top)] backdrop-blur">
        {isRoot ? (
          <span className="ml-2 flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-fuchsia-500"><Sprout size={14} className="text-white" /></span>
        ) : (
          <button type="button" aria-label="Back" onClick={back} className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-200 active:bg-neutral-800"><ChevronLeft size={22} /></button>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-neutral-50">{title}</p>
          {!isRoot && home && <Link href={home.href ?? "/today"} className="block truncate text-[11px] leading-tight text-neutral-500">{home.label}</Link>}
        </div>
        <button type="button" aria-label="Search and jump" onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))} className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-300 active:bg-neutral-800">
          <Search size={20} />
        </button>
      </header>

      <nav aria-label="Homes" className="md:hidden fixed inset-x-0 bottom-0 z-30 flex border-t border-neutral-800/80 bg-neutral-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {BAR.map(({ key, href, label, icon: Icon }) => {
          const active = barKey === key;
          if (key === "capture") {
            return (
              <Link key={key} href={href} aria-label="Quick capture" className="flex flex-1 flex-col items-center justify-center">
                <span className={`-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-950/60 ring-4 ring-neutral-950 ${active ? "scale-105" : ""}`}><Icon size={22} /></span>
                <span className="mt-0.5 text-[10px] font-medium text-neutral-400">{label}</span>
              </Link>
            );
          }
          return (
            <Link key={key} href={href} aria-current={active ? "page" : undefined} className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${active ? "text-indigo-200" : "text-neutral-500"}`}>
              {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-indigo-400" />}
              <Icon size={20} />
              {label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${barKey === "more" ? "text-indigo-200" : "text-neutral-500"}`}>
          {barKey === "more" && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-indigo-400" />}
          <Menu size={20} />
          More
        </button>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label="All of Growth OS">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="sheet-up relative flex max-h-[88vh] w-full flex-col rounded-t-3xl border-t border-neutral-800 bg-neutral-900 pb-[env(safe-area-inset-bottom)]">
            <div className="flex justify-center pt-2"><span className="h-1 w-10 rounded-full bg-neutral-700" /></div>
            <div className="flex items-center justify-between px-5 pb-2 pt-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-neutral-50">Growth OS</p>
                <p className="truncate text-xs text-neutral-500">{email}</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-400 active:bg-neutral-800"><X size={20} /></button>
            </div>
            <div className="overflow-y-auto">
              <div className="grid grid-cols-3 gap-2 px-4 pb-2">
                {NAV_SECTIONS.filter((s) => s.href).map((s) => {
                  const S = s.icon;
                  const on = home?.key === s.key;
                  return (
                    <Link key={s.key} href={s.href!} className={`flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl border text-center text-[11px] font-medium ${on ? "border-indigo-500/60 bg-indigo-600/15 text-indigo-100" : "border-neutral-800 bg-neutral-950/50 text-neutral-300"}`}>
                      <S size={20} /> {s.label}
                    </Link>
                  );
                })}
              </div>
              <Nav onNavigate={() => setOpen(false)} />
              <div className="space-y-1.5 px-3 pb-1"><DensityToggle /><MotionToggle /></div>
              {signOutSlot}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
