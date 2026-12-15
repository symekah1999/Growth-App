"use client";

import { useEffect } from "react";

const WINDOW_MS = 2000;

/**
 * App-wide double-submit guard. The same form sent with the same button again within two
 * seconds — a double tap, a laggy phone, an impatient click — is dropped before it reaches
 * the server, so no section can save the same thing twice. A different button in the same
 * form (e.g. "Held" then "Slipped") still goes through. Opt a form out with data-allow-repeat.
 */
export function SubmitGuard() {
  useEffect(() => {
    // Keyed by what is being sent (page + fields + button), not by the form element:
    // React can swap the element during a pending action, and the same data is the same data.
    const last = new Map<string, number>();
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (!form || form.dataset.allowRepeat !== undefined) return;
      const btn = e.submitter as HTMLButtonElement | HTMLInputElement | null;
      let fields = "";
      try {
        for (const [k, v] of new FormData(form)) if (typeof v === "string" && !k.startsWith("$ACTION")) fields += `${k}=${v}&`;
      } catch { /* ignore */ }
      const key = `${location.pathname}|${form.id}|${fields}|${btn?.getAttribute("name") ?? ""}=${btn?.getAttribute("value") ?? ""}`;
      const now = Date.now();
      const prev = last.get(key);
      if (prev && now - prev < WINDOW_MS) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      last.set(key, now);
      if (last.size > 200) for (const [k, at] of last) if (now - at > WINDOW_MS) last.delete(k);
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);
  return null;
}
