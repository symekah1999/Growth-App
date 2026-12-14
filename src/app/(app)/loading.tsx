/** Shown the instant you tap to another page, while it loads. */
export default function Loading() {
  const bar = "rounded-xl bg-neutral-800/70 animate-pulse";
  return (
    <div className="mx-auto max-w-3xl space-y-4" aria-busy="true" aria-label="Loading">
      <div className="space-y-2 pt-1">
        <div className={`h-3 w-28 ${bar}`} />
        <div className={`h-7 w-56 ${bar}`} />
        <div className={`h-3.5 w-72 max-w-full ${bar}`} />
      </div>
      <div className="flex gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className={`h-9 w-24 rounded-full ${bar}`} />)}</div>
      <div className={`h-24 ${bar} rounded-2xl`} />
      <div className="overflow-hidden rounded-2xl border border-neutral-800">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-neutral-800/70 px-3 py-3.5 last:border-0">
            <div className="h-6 w-6 animate-pulse rounded-full bg-neutral-800" />
            <div className={`h-3.5 flex-1 ${bar}`} style={{ maxWidth: `${70 - i * 8}%` }} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">{[0, 1].map((i) => <div key={i} className={`h-28 rounded-2xl ${bar}`} />)}</div>
    </div>
  );
}
