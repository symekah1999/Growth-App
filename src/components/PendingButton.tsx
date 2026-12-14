"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

/** Submit button that shows a spinner and a "working" label while its form's server action runs. */
export function PendingButton({ children, pending: busy, className }: { children: ReactNode; pending: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70"
      }
    >
      {pending && <Loader2 size={14} className="animate-spin" />}
      {pending ? busy : children}
    </button>
  );
}
