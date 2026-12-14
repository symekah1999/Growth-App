"use client";

import { useEffect, useState } from "react";
import { Sparkles, Waves, CircleSlash } from "lucide-react";

export const MOTION_KEY = "growth-os-motion";
type Motion = "full" | "calm" | "off";

/** Full: live backdrop and transitions. Calm: still backdrop, quick fades. Off: no animation at all. */
export function MotionToggle() {
  const [m, setM] = useState<Motion>("full");
  useEffect(() => {
    const d = document.documentElement.dataset.motion;
    setM(d === "calm" || d === "off" ? d : "full");
  }, []);
  const set = (next: Motion) => {
    setM(next);
    if (next === "full") delete document.documentElement.dataset.motion;
    else document.documentElement.dataset.motion = next;
    try {
      localStorage.setItem(MOTION_KEY, next);
    } catch {}
  };
  const btn = (v: Motion, label: string, Icon: typeof Sparkles) => (
    <button
      type="button"
      onClick={() => set(v)}
      aria-pressed={m === v}
      className={`flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-xs ${m === v ? "bg-neutral-800 text-neutral-100" : "text-neutral-500 hover:text-neutral-300"}`}
    >
      <Icon size={12} /> {label}
    </button>
  );
  return (
    <div className="flex gap-1 rounded-lg border border-neutral-800 p-0.5" role="group" aria-label="Motion">
      {btn("full", "Live", Sparkles)}
      {btn("calm", "Calm", Waves)}
      {btn("off", "Off", CircleSlash)}
    </div>
  );
}
