"use client";

import { Printer } from "lucide-react";

/** Opens the print dialog ("Save as PDF" on phones and desktops). */
export function PrintButton({ label = "Save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="no-print inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-700 px-3 text-xs font-medium text-neutral-200 hover:bg-neutral-800">
      <Printer size={14} /> {label}
    </button>
  );
}
