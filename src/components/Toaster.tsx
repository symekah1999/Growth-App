"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

/**
 * Turns "?saved=1" confirmations into a toast at the bottom of the screen, using the page's own
 * confirmation words when it shows any, then tidies the address so a refresh doesn't repeat it.
 */
export function Toaster() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (params.get("saved") !== "1") return;
    const status = document.querySelector<HTMLElement>("main [role='status']");
    const text = status?.textContent?.trim() || "Saved";
    setMsg(text.length > 90 ? "Saved ✓" : text.replace(/✓$/, "").trim() + " ✓");
    const next = new URLSearchParams(params.toString());
    next.delete("saved");
    const qs = next.toString();
    const t = setTimeout(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}${window.location.hash}`, { scroll: false }), 50);
    return () => clearTimeout(t);
  }, [params, pathname, router]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);

  if (!msg) return null;
  return (
    <div role="status" aria-live="polite" className="toast-in pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[70] flex justify-center px-4 md:bottom-6">
      <p className="flex max-w-sm items-center gap-2 rounded-full border border-emerald-700/50 bg-neutral-900/95 px-4 py-2.5 text-sm text-emerald-100 shadow-xl shadow-black/40 backdrop-blur">
        <CheckCircle2 size={16} className="shrink-0 text-emerald-400" /> {msg}
      </p>
    </div>
  );
}
