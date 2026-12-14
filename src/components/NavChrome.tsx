"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { locate } from "@/components/nav-data";
import { RECENT_KEY } from "@/components/CommandPalette";

/** Remembers the last pages you opened, for "Recent" in Ctrl+K. */
export function RouteTracker() {
  const pathname = usePathname();
  useEffect(() => {
    const { page } = locate(pathname);
    if (!page) return;
    try {
      const prev: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
      localStorage.setItem(RECENT_KEY, JSON.stringify([page.href, ...prev.filter((h) => h !== page.href)].slice(0, 8)));
    } catch { /* storage off */ }
  }, [pathname]);
  return null;
}

/** Growth OS › Programs › SHADAYU, shown above the page on larger screens. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const { home, page } = locate(pathname);
  if (!home) return null;
  const crumbs: { href?: string; label: string }[] = [{ href: "/today", label: "Growth OS" }];
  if (home.key !== "today" || !page || page.href !== "/today") crumbs.push({ href: home.href, label: home.label });
  if (page && page.href !== home.href) crumbs.push({ label: page.label });
  return (
    <nav aria-label="Breadcrumb" className="mb-3 hidden items-center gap-1 text-xs text-neutral-500 md:flex">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={12} className="text-neutral-700" />}
          {c.href && i < crumbs.length - 1 ? <Link href={c.href} className="hover:text-neutral-200">{c.label}</Link> : <span className="text-neutral-300">{c.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** Each new page rises out of a slight blur while a scan line sweeps down the screen once. */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <span key={`scan-${pathname}`} className="route-scan" aria-hidden="true" />
      <div key={pathname} className="page-enter">{children}</div>
    </>
  );
}
