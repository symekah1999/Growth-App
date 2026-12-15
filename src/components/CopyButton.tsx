"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies text to the clipboard (used for the SQL on the Setup page). */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }).catch(() => {})}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-700 px-2.5 text-xs text-neutral-200 hover:bg-neutral-800"
    >
      {ok ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />} {ok ? "Copied" : label}
    </button>
  );
}
