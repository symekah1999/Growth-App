import Link from "next/link";
import { Medal, TrendingUp, ArrowUpRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { loadCharacter } from "@/lib/character";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Character sheet · Growth OS" };

/** Where to go to train each stat. */
const TRAIN: Record<string, { href: string; label: string }> = {
  discipline: { href: "/habits", label: "Habits" },
  focus: { href: "/focus", label: "Deep work" },
  spirit: { href: "/challenge?tab=proverbs", label: "Proverbs" },
  wisdom: { href: "/journal", label: "Journal" },
  body: { href: "/agent", label: "Plan training" },
  stewardship: { href: "/savings", label: "Savings" },
};

export default async function CharacterPage() {
  const user = await requireUser();
  const today = nairobiToday();
  const c = await loadCharacter(user.id, today);

  // Hexagon radar: each axis is that stat's level relative to the highest stat level (min scale 5).
  const max = Math.max(5, ...c.stats.map((s) => s.level));
  const cx = 130, cy = 130, R = 100;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / c.stats.length;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const poly = (f: (i: number) => number) => c.stats.map((_, i) => pt(i, f(i)).join(",")).join(" ");
  const weekMax = Math.max(1, ...c.weeks.map((w) => w.xp));

  const ring = 2 * Math.PI * 34;

  return (
    <div className="mx-auto max-w-3xl">
      <section className="relative overflow-hidden rounded-3xl border border-indigo-900/50 bg-gradient-to-br from-indigo-950/60 via-neutral-900 to-neutral-950 p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative flex items-center gap-5">
          <div className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle cx="40" cy="40" r="34" fill="none" stroke="rgb(38 38 38)" strokeWidth="6" />
              <circle cx="40" cy="40" r="34" fill="none" stroke="url(#lv)" strokeWidth="6" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - c.pct / 100)} />
              <defs>
                <linearGradient id="lv" x1="0" x2="1">
                  <stop offset="0" stopColor="#818cf8" />
                  <stop offset="1" stopColor="#e879f9" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] uppercase tracking-widest text-neutral-400">Level</span>
              <span className="text-3xl font-bold leading-none text-neutral-50">{c.level}</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">
              <Medal size={12} /> Character sheet
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-neutral-50">{c.rank}</h1>
            <p className="mt-0.5 text-sm text-neutral-400">
              {c.total.toLocaleString()} XP · {c.toNext.toLocaleString()} to level {c.level + 1}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">
              <TrendingUp size={12} /> +{c.totalWeek.toLocaleString()} XP this week
            </p>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-[280px_1fr]">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3">
          <svg viewBox="-34 0 328 260" className="mx-auto w-full max-w-[300px]" role="img" aria-label="Stat levels">
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <polygon key={f} points={poly(() => R * f)} fill="none" stroke="rgb(64 64 64)" strokeWidth="1" />
            ))}
            {c.stats.map((_, i) => {
              const [x, y] = pt(i, R);
              return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgb(50 50 50)" strokeWidth="1" />;
            })}
            <polygon points={poly((i) => R * Math.max(0.08, c.stats[i].level / max))} fill="rgba(129,140,248,0.25)" stroke="#818cf8" strokeWidth="2" strokeLinejoin="round" />
            {c.stats.map((s, i) => {
              const [x, y] = pt(i, R * Math.max(0.08, s.level / max));
              const [lx, ly] = pt(i, R + 18);
              return (
                <g key={s.key}>
                  <circle cx={x} cy={y} r="4" fill={s.color} />
                  <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill="rgb(212 212 212)">
                    {s.label} {s.level}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-1 text-center text-xs text-neutral-500">
            Strongest: <span className="text-neutral-300">{c.strongest.label}</span> · Train next: <span className="text-neutral-300">{c.weakest.label}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">XP per week</p>
          <div className="mt-3 flex items-end gap-1.5">
            {c.weeks.map((w, i) => (
              <div key={w.end} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[10px] tabular-nums text-neutral-500">{w.xp || "\u00a0"}</span>
                <div className="flex h-24 w-full items-end">
                  <div className={`w-full rounded-t-md ${i === c.weeks.length - 1 ? "bg-indigo-400" : "bg-neutral-700"}`} style={{ height: `${Math.max(3, (w.xp / weekMax) * 100)}%` }} />
                </div>
                <span className="truncate text-[10px] text-neutral-500">{i === c.weeks.length - 1 ? "Now" : formatDate(w.end, { day: "numeric", month: "short" })}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {c.stats.map((s) => (
          <div key={s.key} className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold" style={{ color: s.color }}>{s.label}</p>
                <p className="text-xs text-neutral-500">{s.tagline}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold leading-none text-neutral-50">{s.level}</p>
                <p className="text-[10px] uppercase tracking-wide text-neutral-500">level</p>
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-800">
              <div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: s.color }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-neutral-500">
              <span>{s.xp.toLocaleString()} XP{s.week ? <span className="text-emerald-400"> · +{s.week} this week</span> : null}</span>
              <span>{s.toNext} to next</span>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-neutral-500">{s.earn}</p>
            <Link href={TRAIN[s.key].href} className="mt-2 inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline">
              {TRAIN[s.key].label} <ArrowUpRight size={12} />
            </Link>
          </div>
        ))}
      </div>

      <p className="mt-4 text-center text-xs text-neutral-500">XP comes only from what you actually log in Growth OS. Levels never go down; weeks show whether you&apos;re still training.</p>
    </div>
  );
}
