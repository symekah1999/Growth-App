"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { locate } from "@/components/nav-data";

/** One colour per home, so each part of the OS has its own light. */
const HUE: Record<string, number> = { today: 188, programs: 252, faith: 38, library: 152, life: 330, app: 215 };
const CODE: Record<string, string> = { today: "NODE.01 TODAY", programs: "NODE.02 PROGRAMS", faith: "NODE.03 MIND+FAITH", library: "NODE.04 LIBRARY", life: "NODE.05 LIFE", app: "NODE.00 SYSTEM" };

type Motion = "full" | "calm" | "off";
const motionNow = (): Motion => {
  const m = document.documentElement.dataset.motion;
  if (m === "calm" || m === "off") return m;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "calm" : "full";
};

/**
 * The room behind every page: blueprint grid, circuit traces, drifting light, a scanner line
 * and a slow neural-network constellation (canvas) with data pulses running along its links.
 * Light on the battery: ~30 fps, fewer nodes on phones, paused when the tab is hidden,
 * and still (no canvas) when Motion is set to Calm or Off, or the phone asks for reduced motion.
 */
export function SciBackdrop({ readout = true }: { readout?: boolean }) {
  const pathname = usePathname();
  const { home } = locate(pathname);
  const key = home?.key ?? (pathname.startsWith("/login") ? "today" : "app");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [motion, setMotion] = useState<Motion>("full");
  const [clock, setClock] = useState("");

  useEffect(() => {
    document.documentElement.style.setProperty("--sci-h", String(HUE[key] ?? 188));
  }, [key]);

  useEffect(() => {
    setMotion(motionNow());
    const obs = new MutationObserver(() => setMotion(motionNow()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!readout) return;
    const tick = () => setClock(new Date(Date.now() + 3 * 3600_000).toISOString().slice(11, 16));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, [readout]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || motion !== "full") return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let w = 0, h = 0;
    type Node = { x: number; y: number; vx: number; vy: number; r: number };
    let nodes: Node[] = [];
    type Pulse = { a: number; b: number; t: number; speed: number };
    let pulses: Pulse[] = [];
    const LINK = () => Math.min(170, Math.max(110, w / 9));

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(56, Math.max(18, (w * h) / 36000)));
      nodes = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        r: Math.random() < 0.15 ? 2.2 : 1.2,
      }));
      pulses = [];
    };
    resize();

    let hue = Number(getComputedStyle(document.documentElement).getPropertyValue("--sci-h")) || 188;
    let raf = 0, last = 0, lastHue = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 33) return; // ~30 fps
      last = now;
      if (now - lastHue > 400) {
        hue = Number(getComputedStyle(document.documentElement).getPropertyValue("--sci-h")) || hue;
        lastHue = now;
      }
      ctx.clearRect(0, 0, w, h);
      const link = LINK();
      for (const p of nodes) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20; else if (p.y > h + 20) p.y = -20;
      }
      // Links.
      ctx.lineWidth = 0.7;
      const edges: [number, number][] = [];
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y;
          const d = Math.hypot(dx, dy);
          if (d < link) {
            edges.push([i, j]);
            ctx.strokeStyle = `hsla(${hue}, 90%, 65%, ${0.3 * (1 - d / link)})`;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }
      // Nodes.
      for (const p of nodes) {
        ctx.fillStyle = `hsla(${hue}, 95%, 72%, ${p.r > 2 ? 0.75 : 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Data pulses travelling along links.
      if (pulses.length < 4 && edges.length && Math.random() < 0.05) {
        const [a, b] = edges[Math.floor(Math.random() * edges.length)];
        pulses.push({ a, b, t: 0, speed: 0.012 + Math.random() * 0.012 });
      }
      pulses = pulses.filter((q) => {
        q.t += q.speed;
        const A = nodes[q.a], B = nodes[q.b];
        if (!A || !B || q.t >= 1) return false;
        const x = A.x + (B.x - A.x) * q.t, y = A.y + (B.y - A.y) * q.t;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
        g.addColorStop(0, `hsla(${hue + 40}, 100%, 85%, 0.9)`);
        g.addColorStop(1, `hsla(${hue}, 100%, 70%, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });
    };

    const start = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    const vis = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [motion]);

  return (
    <>
      <div className="sci-backdrop" aria-hidden="true">
        <div className="sci-glow" />
        <div className="sci-grid" />
        <div className="sci-circuit" />
        {motion === "full" && <canvas ref={canvas} />}
        <div className="sci-scan" />
        <div className="sci-vignette" />
      </div>
      {readout && (
        <div aria-hidden="true" className="sci-readout pointer-events-none fixed right-4 top-2 z-0 hidden select-none font-mono text-[10px] uppercase tracking-[0.18em] lg:block">
          SYS NOMINAL · {CODE[key] ?? CODE.app} · {clock} EAT<span className="sci-caret" />
        </div>
      )}
    </>
  );
}
