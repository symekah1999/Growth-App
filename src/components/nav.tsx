"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_SECTIONS, isActive, locate } from "@/components/nav-data";

const KEY = "growth-os-nav-closed";

/** Sidebar / drawer navigation: the five homes (each links to its hub) with their pages folded underneath. */
export function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const here = locate(pathname);
  const [closed, setClosed] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setClosed(JSON.parse(raw));
    } catch {}
  }, []);

  const toggle = (key: string) =>
    setClosed((prev) => {
      const next = prev.includes(key) ? prev.filter((l) => l !== key) : [...prev, key];
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
      return next;
    });

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-3">
      {NAV_SECTIONS.map((section) => {
        const inHere = here.home?.key === section.key;
        const open = inHere || !closed.includes(section.key);
        const HIcon = section.icon;
        const hubActive = !!section.href && pathname === section.href;
        return (
          <div key={section.key} className="mb-0.5">
            <div className="flex items-center">
              {section.href ? (
                <Link
                  href={section.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex min-h-9 flex-1 items-center gap-2 rounded-lg px-3 text-[11px] font-semibold uppercase tracking-wider transition",
                    hubActive ? "text-indigo-300" : inHere ? "text-neutral-200" : "text-neutral-500 hover:text-neutral-200",
                  )}
                >
                  <HIcon size={14} /> {section.label}
                </Link>
              ) : (
                <span className="flex min-h-9 flex-1 items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-500"><HIcon size={14} /> {section.label}</span>
              )}
              <button
                type="button"
                onClick={() => toggle(section.key)}
                aria-expanded={open}
                aria-label={`${open ? "Fold" : "Unfold"} ${section.label}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-800/60 hover:text-neutral-300"
              >
                <ChevronDown size={13} className={cn("transition-transform", !open && "-rotate-90")} />
              </button>
            </div>
            {open && (
              <div className="mb-1 ml-2 flex flex-col gap-px border-l border-neutral-800/80 pl-1.5">
                {section.links.map(({ href, label, icon: Icon }) => {
                  const active = here.page?.href === href || (isActive(pathname, href) && !here.page);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition",
                        active ? "bg-indigo-600/15 text-indigo-200" : "text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-100",
                      )}
                    >
                      <Icon size={16} strokeWidth={2} className={active ? "text-indigo-300" : "text-neutral-500 group-hover:text-neutral-300"} />
                      {label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
